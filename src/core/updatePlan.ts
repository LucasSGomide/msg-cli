import { isUtf8 } from 'node:buffer';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { replaceSection } from './blocks';
import { normalise } from './classify';
import { describeScaffold, describeSkills, markersFor, type ScaffoldEntry } from './description';
import { getHarness, type Harness } from './harness';
import {
  isNewerVersion,
  MANIFEST,
  manifestAreas,
  readRecordedHarnesses,
  readRecordedVersion,
  setRecordedVersion,
  versionNumbers,
} from './manifest';
import { detectSkillsOnlyHarnesses } from './plan';
import { isReleased, releasedVersions } from './released';
import { healManifestText } from './scaffold';
import { PORTABLE_SKILLS } from './templates';

export type UpdateChange =
  | {
      readonly path: string;
      readonly action: 'created' | 'updated';
      readonly content: string;
      readonly executable: boolean;
    }
  | { readonly path: string; readonly action: 'kept'; readonly reason: string };

export type UpdatePlanResult =
  | {
      readonly ok: true;
      readonly changes: readonly UpdateChange[];
      /** The version the manifest recorded, or `unknown`; `null` with no manifest. */
      readonly previousVersion: string | null;
    }
  | { readonly ok: false; readonly error: string };

const EDITED = "you changed it — to take msg's version, delete it and run msg update again";
const UNREADABLE = 'msg cannot read it — correct it and run msg update again';
const EDITED_SECTION =
  "you changed the msg section — to take msg's version, delete it, markers included, and run msg init";
const NO_SECTION = 'no msg section here — run msg init to add it';
const UNMARKED_TARGETS =
  "its roadmap-sync target has no msg markers — to take msg's version, delete the roadmap-sync and roadmap-check targets and run msg init";
const NOT_UTF8 = 'msg cannot read it as UTF-8 text';

/** Every change an update makes. Reads the project and writes nothing. */
export function buildUpdatePlan(root: string, version: string): UpdatePlanResult {
  const manifestPath = join(root, MANIFEST);
  if (!existsSync(manifestPath)) return buildSkillsOnlyUpdatePlan(root);

  const manifest = readFileSync(manifestPath, 'utf8');
  let harnesses: Harness[];
  try {
    harnesses = readRecordedHarnesses(manifest);
  } catch (error) {
    return { ok: false, error: `error: ${(error as Error).message}` };
  }

  const { recorded } = readRecordedVersion(manifest, version);
  if (recorded !== null && isNewerVersion(recorded, version)) {
    return {
      ok: false,
      error: `error: this project is on msg ${recorded}, newer than the ${version} that is running — update msg first`,
    };
  }

  const entries = describeScaffold({
    areas: manifestAreas(manifest),
    seed: false,
    version,
    harnesses,
  });
  const changes = entries
    .map((entry) => planEntry(root, entry))
    .filter((change) => change !== null);

  // Last, so that a write which fails before it leaves the old version on record.
  const content = setRecordedVersion(healManifestText(manifest), version);
  if (content !== manifest) {
    changes.push({ path: MANIFEST, action: 'updated', content, executable: false });
  }

  const previousVersion = recorded !== null && versionNumbers(recorded) ? recorded : 'unknown';
  return { ok: true, changes, previousVersion };
}

/** With no manifest, the skills on disk are the only record of what was installed. */
function buildSkillsOnlyUpdatePlan(root: string): UpdatePlanResult {
  const harnesses = detectSkillsOnlyHarnesses(root);
  if (harnesses.length === 0) {
    return { ok: false, error: 'error: nothing here was installed by msg — run msg init' };
  }

  const changes = harnesses
    .flatMap((harness) => {
      const { skillDirectory } = getHarness(harness);
      const present = PORTABLE_SKILLS.filter((skill) =>
        existsSync(join(root, skillDirectory, skill, 'SKILL.md')),
      );
      return describeSkills(present, harness);
    })
    .map((entry) => planEntry(root, entry))
    .filter((change) => change !== null);

  return { ok: true, changes, previousVersion: null };
}

/** `null` when the file is already current, or is not one that an update handles. */
function planEntry(root: string, entry: ScaffoldEntry): UpdateChange | null {
  if (entry.kind === 'appended') return planSection(root, entry);
  if (entry.kind !== 'copied' && entry.kind !== 'settings-hook') return null;

  const { path } = entry;
  const target = join(root, path);
  const existing = existsSync(target) ? readFileSync(target, 'utf8') : null;
  const action = existing === null ? 'created' : 'updated';

  if (entry.kind === 'settings-hook') {
    const { text, changed, skipped } = entry.adapter.mergeHookConfig(existing);
    if (skipped) return { path, action: 'kept', reason: UNREADABLE };
    return changed ? { path, action, content: text, executable: false } : null;
  }

  const content = entry.candidates[0];
  if (existing !== null) {
    if (normalise(existing) === normalise(content)) return null;
    if (!entry.owned && !isReleased(path, existing)) {
      return { path, action: 'kept', reason: EDITED };
    }
  }
  return { path, action, content, executable: entry.executable === true };
}

/** `null` when msg's section of a file that the project owns is already current. */
function planSection(
  root: string,
  entry: Extract<ScaffoldEntry, { kind: 'appended' }>,
): UpdateChange | null {
  const { path } = entry;
  const target = join(root, path);
  if (!existsSync(target)) return { path, action: 'kept', reason: NO_SECTION };

  const bytes = readFileSync(target);
  const markers = markersFor(path);
  const content = bytes.toString('utf8');
  const result = replaceSection(content, markers, entry.candidates[0], releasedVersions(path));
  if (result.state === 'current') return null;
  if (!isUtf8(bytes)) return { path, action: 'kept', reason: NOT_UTF8 };
  if (result.state === 'updated') {
    return { path, action: 'updated', content: result.content, executable: false };
  }
  if (result.state === 'edited') return { path, action: 'kept', reason: EDITED_SECTION };
  // `msg init` adds nothing to a file that holds `marker`. Only the Makefile's
  // differs from the start marker, so only there can it be found without a section.
  const reason = content.includes(entry.marker) ? UNMARKED_TARGETS : NO_SECTION;
  return { path, action: 'kept', reason };
}
