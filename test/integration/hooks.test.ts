import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';

import { afterEach, describe, expect, it } from 'vitest';

import { BRANCH_GUARD_PRE_SRC } from '../../src/core/templates';

// The flag lives in the machine's /tmp, which concurrent runs share.
const SESSION = `hooks-test-${randomUUID()}`;
const FLAG = `/tmp/claude-branch-guard/${SESSION}.created`;

/** Run a hook script with a stdin payload; return its exit code and stderr
 *  (stderr is captured on a clean exit too). */
function runHook(
  script: string,
  payload: unknown,
  env: NodeJS.ProcessEnv = {},
): { code: number; stderr: string } {
  const r = spawnSync('bash', [script], {
    input: JSON.stringify(payload),
    env: { ...process.env, ...env },
    encoding: 'utf8',
  });
  return { code: r.status ?? -1, stderr: r.stderr ?? '' };
}

afterEach(() => {
  rmSync(FLAG, { force: true });
});

describe('branch-guard-pre.sh', () => {
  const edit = (file: string) => ({ session_id: SESSION, tool_input: { file_path: file } });

  it('blocks a code edit when the session has no branch', () => {
    const result = runHook(BRANCH_GUARD_PRE_SRC, edit('/repo/src/core/foo.ts'));

    expect(result.code).toBe(2);
    expect(result.stderr).toContain('Branch-first for implementation work');
  });

  it.each([
    '/repo/src/index.ts',
    '/repo/lib/util.js',
    '/repo/app/main.py',
    '/repo/test/foo.test.ts',
    '/repo/tests/bar_spec.rb',
    '/repo/package.json',
    '/repo/pnpm-lock.yaml',
    '/repo/Makefile',
    '/repo/vitest.config.ts',
  ])('treats %s as code', (file) => {
    expect(runHook(BRANCH_GUARD_PRE_SRC, edit(file)).code).toBe(2);
  });

  it.each([
    '/repo/docs/prompts/01-thing.md',
    '/repo/docs/roadmap/02-item.md',
    '/repo/docs/tasks/02-item/01-slice.md',
    '/repo/README.md',
    '/repo/CHANGELOG.md',
  ])('lets %s through without a branch', (file) => {
    expect(runHook(BRANCH_GUARD_PRE_SRC, edit(file)).code).toBe(0);
  });

  it('lets a code edit through once the branch-created flag is set', () => {
    mkdirSync('/tmp/claude-branch-guard', { recursive: true });
    writeFileSync(FLAG, '', 'utf8');

    expect(runHook(BRANCH_GUARD_PRE_SRC, edit('/repo/src/core/foo.ts')).code).toBe(0);
  });

  it('reads the paths out of an apply_patch payload', () => {
    const result = runHook(BRANCH_GUARD_PRE_SRC, {
      session_id: SESSION,
      tool_name: 'apply_patch',
      tool_input: { command: '*** Begin Patch\n*** Update File: src/app.ts\n' },
    });

    expect(result.code).toBe(2);
    expect(result.stderr).toContain('Create a dedicated branch');
  });

  it('ignores a payload with no file_path', () => {
    expect(runHook(BRANCH_GUARD_PRE_SRC, { session_id: SESSION, tool_input: {} }).code).toBe(0);
  });
});
