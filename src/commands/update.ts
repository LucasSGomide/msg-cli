import { chmodSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

import { buildUpdatePlan, type UpdateChange } from '../core/updatePlan';

export interface UpdateFlags {
  readonly root?: string | undefined;
  readonly dryRun?: boolean | undefined;
}

export interface UpdateResult {
  readonly code: 0 | 1;
  readonly out: string[];
  readonly err: string[];
}

/**
 * Bring the files msg installed to the running version. It never asks, because
 * a file the user may have edited is kept and named rather than replaced.
 */
export function update(flags: UpdateFlags, version: string): UpdateResult {
  const root = resolve(flags.root ?? '.');
  const plan = buildUpdatePlan(root, version);
  if (!plan.ok) return { code: 1, out: [], err: [plan.error] };

  const out = plan.changes.map(describeChange);
  if (plan.changes.every((change) => change.action === 'kept')) {
    out.push('  nothing to do — the project is already up to date');
  } else if (plan.previousVersion !== null) {
    out.push(`  ${plan.previousVersion} → ${version}`);
  }

  if (flags.dryRun) out.push('  dry run — nothing was written');
  else for (const change of plan.changes) apply(root, change);

  return { code: 0, out, err: [] };
}

function describeChange(change: UpdateChange): string {
  if (change.action === 'kept') return `  kept    ${change.path} — ${change.reason}`;
  return `  ${change.action} ${change.path}`;
}

function apply(root: string, change: UpdateChange): void {
  if (change.action === 'kept') return;
  const target = join(root, change.path);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, change.content, 'utf8');
  if (change.executable) chmodSync(target, 0o755);
}
