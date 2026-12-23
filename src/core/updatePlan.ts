import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { normalise } from './classify';
import { describeScaffold, type ScaffoldEntry } from './description';
import type { Harness } from './harness';
import { MANIFEST, manifestAreas, readRecordedHarnesses } from './manifest';
import { isReleased } from './released';

export type UpdateChange =
  | {
      readonly path: string;
      readonly action: 'created' | 'updated';
      readonly content: string;
      readonly executable: boolean;
    }
  | { readonly path: string; readonly action: 'kept'; readonly reason: string };

export type UpdatePlanResult =
  | { readonly ok: true; readonly changes: readonly UpdateChange[] }
  | { readonly ok: false; readonly error: string };

const EDITED = "you changed it — to take msg's version, delete it and run msg update again";
const UNREADABLE = 'msg cannot read it — correct it and run msg update again';

/** Every change an update makes. Reads the project and writes nothing. */
export function buildUpdatePlan(root: string, version: string): UpdatePlanResult {
  const manifestPath = join(root, MANIFEST);
  if (!existsSync(manifestPath)) return { ok: false, error: `error: no ${MANIFEST} in ${root}` };

  const manifest = readFileSync(manifestPath, 'utf8');
  let harnesses: Harness[];
  try {
    harnesses = readRecordedHarnesses(manifest);
  } catch (error) {
    return { ok: false, error: `error: ${(error as Error).message}` };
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
  return { ok: true, changes };
}

/** `null` when the file is already current, or is not one that an update handles. */
function planEntry(root: string, entry: ScaffoldEntry): UpdateChange | null {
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
