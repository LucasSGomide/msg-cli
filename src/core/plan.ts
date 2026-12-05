import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { classifyBlock } from './blocks';
import { classifyFile, type Outcome } from './classify';
import {
  FOLDER_READMES,
  describeScaffold,
  describeSkills,
  type ScaffoldEntry,
} from './description';
import {
  GITIGNORE_GROUPS_FULL,
  GITIGNORE_GROUPS_SKILLS_ONLY,
  GITIGNORE_PATH,
  classifyGitignore,
  type GitignoreGroup,
} from './gitignore';
import { getHarness, HARNESSES, type Harness } from './harness';
import {
  MANIFEST,
  manifestAreas,
  readRecordedHarnesses,
  replaceRecordedHarnesses,
  readRecordedVersion,
  versionMismatchMessage,
} from './manifest';
import { PORTABLE_SKILLS } from './templates';

export interface PlanEntry {
  readonly path: string;
  readonly outcome: Outcome;
  /** Set only for `strip`: what the file holds once our block is cut out. */
  readonly content?: string;
  /** Why this entry is not the ordinary case, printed after the path. */
  readonly note?: string;
}

export interface Plan {
  readonly entries: readonly PlanEntry[];
  /** Directories to remove after the files, deepest first, and only if empty. */
  readonly folders: readonly string[];
  readonly warnings: readonly string[];
}

export type PlanResult =
  { readonly ok: true; readonly plan: Plan } | { readonly ok: false; readonly error: string };

/** Planning folders that hold authored work beside our README. */
const PLANNING_FOLDERS = FOLDER_READMES.map(([folder]) => folder);

/**
 * Every path a scaffolded workspace holds, and what removal will do with each.
 *
 * Pure: it reads the workspace and writes nothing, which is what makes
 * `--dry-run` the same code path as the real run.
 */
export function buildPlan(
  root: string,
  running: string,
  requestedHarnesses?: readonly Harness[],
): PlanResult {
  const manifestPath = join(root, MANIFEST);
  // `--shape skills-only` writes no project.yml by design — there is nothing
  // to version-gate against, so a workspace missing one is a skills-only
  // scaffold (or nothing msg wrote at all) rather than an error on its own.
  if (!existsSync(manifestPath)) {
    const detected = detectSkillsOnlyHarnesses(root);
    if (requestedHarnesses === undefined && detected.length !== 1) {
      const detail =
        detected.length === 0 ? 'neither harness was found' : 'both harnesses are present';
      return {
        ok: false,
        error: `error: no ${MANIFEST} and ${detail} — pass --harness <claude|codex> to select a skills-only install safely`,
      };
    }
    return buildSkillsOnlyPlan(root, requestedHarnesses ?? [detected[0]!]);
  }

  const manifest = readFileSync(manifestPath, 'utf8');
  let installed: Harness[];
  try {
    installed = readRecordedHarnesses(manifest);
  } catch (error) {
    return { ok: false, error: `error: ${(error as Error).message}` };
  }
  const selected = requestedHarnesses ?? installed;
  if (selected.length === 0 || selected.some((harness) => !installed.includes(harness))) {
    return {
      ok: false,
      error: `error: --harness ${selected.join(',')} conflicts with ${MANIFEST}, which records ${installed.join(', ')}. Uninstall without the flag, or select only installed harnesses`,
    };
  }
  const { recorded, matches } = readRecordedVersion(manifest, running);
  if (!matches) return { ok: false, error: versionMismatchMessage(recorded) };

  const entries: PlanEntry[] = [];

  // An area the workspace never installed must not appear in the plan, so the
  // description is instantiated from what the manifest actually records. `seed`
  // is not recorded — the description carries both bodies for that reason.
  const areas = manifestAreas(manifest);

  const removingAllHarnesses = selected.length === installed.length;
  for (const entry of describeScaffold({
    areas,
    seed: false,
    version: running,
    harnesses: selected,
  })) {
    if (entry.path === MANIFEST) {
      if (removingAllHarnesses) entries.push(plan(root, entry));
      else {
        const remaining = installed.filter((harness) => !selected.includes(harness));
        entries.push({
          path: MANIFEST,
          outcome: 'strip',
          content: replaceRecordedHarnesses(manifest, remaining),
          note: `keeps ${remaining.join(', ')}`,
        });
      }
      continue;
    }
    if (removingAllHarnesses || isHarnessArtifact(entry, selected)) entries.push(plan(root, entry));
  }
  if (removingAllHarnesses) entries.push(gitignoreEntry(root, GITIGNORE_GROUPS_FULL, installed));

  // Directories `init` created. `scripts/` is deliberately absent: projects keep
  // their own scripts there, so it stays even when it ends up empty.
  const candidates = new Set<string>(
    removingAllHarnesses
      ? [
          'docs',
          ...selected.flatMap((harness) => getHarness(harness).pruneDirectories),
          ...PLANNING_FOLDERS,
        ]
      : selected.flatMap((harness) => getHarness(harness).pruneDirectories),
  );
  const { folders, warnings } = pruneFolders(root, entries, candidates, selected);

  return { ok: true, plan: { entries, folders, warnings } };
}

/**
 * The `--shape skills-only` path: no manifest, so no version to gate on and no
 * `areas` to read. That is not a gap here the way it would be for the full
 * scaffold: each portable skill's SKILL.md is a single deterministic
 * candidate straight from the running templates, so `classifyFile`'s byte
 * comparison is exactly as safe without a recorded version — a skill written
 * by a different msg-cli version just reports `kept-modified` instead of
 * `remove`, the same conservative outcome a version mismatch produces
 * elsewhere.
 *
 * Every portable skill is checked, not just ones a caller might guess were
 * installed — nothing records which subset `--skills` picked, and an absent
 * file is a no-op here the same way it is for the full scaffold.
 */
function buildSkillsOnlyPlan(root: string, harnesses: readonly Harness[]): PlanResult {
  const entries = describeSkills(PORTABLE_SKILLS, harnesses).map((entry): PlanEntry => ({
    path: entry.path,
    outcome: classifyFile(root, entry),
  }));

  if (entries.every((entry) => entry.outcome === 'absent')) {
    return { ok: false, error: `error: no ${MANIFEST} — nothing here was scaffolded by msg` };
  }

  // Added after the all-absent check above: a stray gitignore block with no
  // skill left to justify it must not make an otherwise-untouched workspace
  // look scaffolded.
  entries.push(gitignoreEntry(root, GITIGNORE_GROUPS_SKILLS_ONLY, harnesses));

  const { folders, warnings } = pruneFolders(
    root,
    entries,
    new Set(harnesses.flatMap((harness) => getHarness(harness).skillPruneDirectories)),
    harnesses,
  );
  return { ok: true, plan: { entries, folders, warnings } };
}

/** Harnesses with at least one msg-owned skill installed and no manifest to identify them. */
export function detectSkillsOnlyHarnesses(root: string): Harness[] {
  return HARNESSES.filter((harness) => {
    const directory = join(root, getHarness(harness).skillDirectory);
    if (!existsSync(directory) || !isDirectory(directory)) return false;
    return readdirSync(directory).some(
      (name) => name.startsWith('msg-') && existsSync(join(directory, name, 'SKILL.md')),
    );
  });
}

/**
 * Directories to remove once their files are gone, deepest first — shared
 * between the full scaffold and the skills-only one so both prune the same
 * way. `candidates` is mutated with whichever skill folders this plan is
 * actually removing.
 */
function pruneFolders(
  root: string,
  entries: readonly PlanEntry[],
  candidates: Set<string>,
  harnesses: readonly Harness[],
): { folders: string[]; warnings: string[] } {
  const removed = new Set(entries.filter((e) => e.outcome === 'remove').map((e) => e.path));
  const folders: string[] = [];
  const warnings: string[] = [];

  for (const entry of entries) {
    for (const harness of harnesses) {
      if (
        entry.outcome === 'remove' &&
        entry.path.startsWith(`${getHarness(harness).skillDirectory}/`)
      ) {
        candidates.add(dirOf(entry.path));
      }
    }
  }

  const goes = (dir: string): boolean =>
    contents(join(root, dir)).every((name) => {
      const child = `${dir}/${name}`;
      if (isDirectory(join(root, child))) return candidates.has(child) && goes(child);
      return removed.has(child);
    });

  for (const dir of candidates) {
    if (!existsSync(join(root, dir))) continue;
    if (goes(dir)) folders.push(dir);
    else if (PLANNING_FOLDERS.includes(dir)) {
      warnings.push(`  warning ${dir}/ stays — it still holds work you wrote`);
    }
  }

  // Deepest first, so a parent is only tried once its children are gone.
  folders.sort((a, b) => b.split('/').length - a.split('/').length);

  return { folders, warnings };
}

/**
 * `.gitignore` isn't part of `describeScaffold` — the block it holds depends
 * on a checklist answer nothing records, not on `areas`/`seed`/`version` — so
 * it is classified on its own against every group `allowed` could offer.
 */
function gitignoreEntry(
  root: string,
  allowed: readonly GitignoreGroup[],
  harnesses: Harness | readonly Harness[],
): PlanEntry {
  const { outcome, content } = classifyGitignore(join(root, GITIGNORE_PATH), allowed, harnesses);
  return outcome === 'strip'
    ? { path: GITIGNORE_PATH, outcome, content }
    : { path: GITIGNORE_PATH, outcome };
}

function isHarnessArtifact(entry: ScaffoldEntry, harnesses: readonly Harness[]): boolean {
  return harnesses.some((harness) => {
    const adapter = getHarness(harness);
    return (
      entry.path === adapter.instructionsPath ||
      entry.path === adapter.hookConfigPath ||
      entry.path.startsWith(`${adapter.skillDirectory}/`) ||
      entry.path.startsWith(`${adapter.hookDirectory}/`) ||
      entry.path.startsWith(`${adapter.agentDirectory}/`)
    );
  });
}

function plan(root: string, entry: ScaffoldEntry): PlanEntry {
  // `project.yml` is the one exemption from the content check. It is hand-edited
  // by design, so comparing it would always report `kept-modified` — and a
  // workspace that keeps it still claims to be msg-scaffolded.
  if (entry.path === MANIFEST) {
    return existsSync(join(root, MANIFEST))
      ? { path: MANIFEST, outcome: 'remove', note: 'hand-edited by design, removed regardless' }
      : { path: MANIFEST, outcome: 'absent' };
  }

  if (entry.kind === 'appended') {
    const { outcome, content } = classifyBlock(root, entry);
    return outcome === 'strip'
      ? { path: entry.path, outcome, content }
      : { path: entry.path, outcome };
  }

  if (entry.kind === 'settings-hook') {
    const full = join(root, entry.path);
    if (!existsSync(full)) return { path: entry.path, outcome: 'absent' };
    const { outcome, content } = entry.adapter.stripHookConfig(readFileSync(full, 'utf8'));
    return outcome === 'strip'
      ? { path: entry.path, outcome, content }
      : { path: entry.path, outcome };
  }

  // A path msg owns skips the content check entirely: it was never the
  // project's to edit, so there is no "yours" for that check to protect, and a
  // drifted copy is exactly the one removal most needs to reach. Skills and
  // role agents are the only entries in this branch.
  if (entry.kind === 'copied' && entry.owned) {
    return existsSync(join(root, entry.path))
      ? { path: entry.path, outcome: 'remove', note: "msg's own, removed regardless" }
      : { path: entry.path, outcome: 'absent' };
  }

  return { path: entry.path, outcome: classifyFile(root, entry) };
}

function contents(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir);
}

function isDirectory(path: string): boolean {
  return statSync(path).isDirectory();
}

function dirOf(path: string): string {
  return path.slice(0, path.lastIndexOf('/'));
}
