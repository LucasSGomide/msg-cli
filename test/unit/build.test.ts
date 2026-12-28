import { describe, expect, it } from 'vitest';

import { branchOf, buildProgress, commitType } from '../../src/core/build';
import type { TaskDoc } from '../../src/core/item';
import { newState, type Build, type BuildTask, type ItemState } from '../../src/core/state';

const NOW = '2026-12-27T12:00:00.000Z';

function task(number: string, deps: string[] = []): TaskDoc {
  return {
    path: `/tasks/${number}.md`,
    file: `${number}.md`,
    number,
    title: `Task ${number}`,
    tier: 'standard',
    kind: 'code',
    deps,
    text: '',
    sections: [],
    criteria: [],
    strayBoxes: [],
  };
}

const state = (build?: Partial<Build>): ItemState => ({
  ...newState('03', 'feature', NOW),
  ...(build === undefined
    ? {}
    : { build: { branch: 'feat/03-x', base: '', started: NOW, tasks: {}, ...build } }),
});

const ACCEPTED: BuildTask = {
  status: 'accepted',
  attempts: [{ n: 1, tier: 'standard', outcome: 'accepted' }],
};
const WITH_EXTRAS: BuildTask = { ...ACCEPTED, extras: ['src/a.js:1 an option nobody asked for'] };

describe('the branch and the commit of a build', () => {
  it.each([
    ['feature', 'code', 'feat/03-x', 'feat'],
    ['feature', 'docs', 'feat/03-x', 'docs'],
    ['feature', 'fix', 'feat/03-x', 'fix'],
    ['setup', 'code', 'chore/03-x', 'chore'],
    ['hotfix', 'code', 'hotfix/03-x', 'fix'],
    ['hotfix', 'docs', 'hotfix/03-x', 'docs'],
  ] as const)('of a %s item and a %s task are %s and %s', (item, kind, branch, type) => {
    expect(branchOf(item, '03-x')).toBe(branch);
    expect(commitType(item, kind)).toBe(type);
  });
});

describe('buildProgress', () => {
  const TASKS = [task('01', ['02']), task('02')];

  it('starts with the lowest task whose dependencies are accepted', () => {
    expect(buildProgress(state(), TASKS)).toEqual({
      started: false,
      open: true,
      action: 'implement',
      task: { number: '02', title: 'Task 02' },
      count: 2,
      attempt: 1,
      reason: null,
      label: 'task 02 of 02',
      fix: false,
      branch: null,
    });
    expect(buildProgress(state({ tasks: { '02': ACCEPTED } }), TASKS)).toMatchObject({
      started: true,
      task: { number: '01' },
    });
  });

  it('stays at the task that was started, with the attempt it is at', () => {
    const failedOnce: BuildTask = {
      status: 'implement',
      attempts: [{ n: 1, tier: 'standard', outcome: 'no test', detail: 'no test' }],
    };
    const verifying: BuildTask = { status: 'verify', attempts: [{ n: 1, tier: 'standard' }] };

    expect(buildProgress(state({ tasks: { '01': failedOnce } }), TASKS)).toMatchObject({
      action: 'implement',
      task: { number: '01' },
      attempt: 2,
    });
    expect(buildProgress(state({ tasks: { '01': verifying } }), TASKS)).toMatchObject({
      action: 'verify',
      task: { number: '01' },
      attempt: 1,
    });
  });

  it('is stopped at a task that failed, with every outcome in its reason', () => {
    const failed: BuildTask = {
      status: 'failed',
      attempts: (['no change', 'rejected', 'checks failed'] as const).map((outcome, index) => ({
        n: index + 1,
        tier: 'standard',
        outcome,
        detail: 'why',
      })),
    };

    expect(buildProgress(state({ tasks: { '02': failed } }), TASKS)).toMatchObject({
      open: true,
      action: 'stop',
      task: { number: '02' },
      reason: 'task 02 failed 3 attempts: no change, rejected, checks failed',
      label: 'stopped at task 02 of 02',
    });
  });

  it('goes from the last task to one clean-up when a task left extras, then to its end', () => {
    const all = { '01': ACCEPTED, '02': WITH_EXTRAS };
    const cleanup = { done: NOW, outcome: 'removed' };

    expect(buildProgress(state({ tasks: all }), TASKS)).toMatchObject({
      action: 'cleanup',
      task: null,
      label: 'clean-up',
    });
    expect(buildProgress(state({ tasks: all, cleanup }), TASKS)).toMatchObject({
      open: true,
      action: 'done',
    });
    expect(buildProgress(state({ tasks: all, cleanup, done: NOW }), TASKS)).toMatchObject({
      open: false,
      action: 'done',
      label: 'done',
    });
  });
});
