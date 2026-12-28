// Where the build of an item stands, read from its state and its task files.
// Nothing here writes. `msg build` acts on it, and any command that shows an
// item can ask `buildProgress` what its build is doing.

import { pad, type TaskDoc } from './item';
import type { Attempt, Build, BuildTask, ItemState, Kind } from './state';
import { DEFAULT_TIER, isTier, tierAbove, type Tier } from './tiers';

/** What `msg build` can print as due. A session does the first three, and relays the other two. */
export const ACTIONS = ['implement', 'verify', 'cleanup', 'stop', 'done'] as const;
export type ActionName = (typeof ACTIONS)[number];

/** How many attempts a task gets, and gets again with `--retry`. */
export const ATTEMPTS = 3;

const BRANCH_TYPES: Readonly<Record<Kind, string>> = {
  feature: 'feat',
  setup: 'chore',
  hotfix: 'hotfix',
};

/** The branch an item is built on, named after its folder: `feat/03-share-a-list-by-link`. */
export function branchOf(kind: Kind, slug: string): string {
  return `${BRANCH_TYPES[kind]}/${slug}`;
}

/** The type the commit of a task starts with. What the task is wins over what its item is. */
export function commitType(item: Kind, task: string): string {
  if (task === 'docs') return 'docs';
  if (task === 'fix' || item === 'hotfix') return 'fix';
  return item === 'setup' ? 'chore' : 'feat';
}

// ------------------------------------------------------------------------ a task in its build

/** A task the state does not hold yet. */
const PENDING: BuildTask = { status: 'pending', attempts: [] };

const isAccepted = ({ status }: BuildTask) => status === 'accepted';

export const lastOf = (record: BuildTask): Attempt | undefined => record.attempts.at(-1);

/** Whether an agent is at work on the task, or due to be: its last attempt has not ended. */
export const isUnderWay = (record: BuildTask): boolean => {
  const last = lastOf(record);
  return last !== undefined && last.outcome === undefined;
};

/** The tier a task names. One msg does not know counts as the default. */
export const tierOf = (task: TaskDoc): Tier => (isTier(task.tier) ? task.tier : DEFAULT_TIER);

/**
 * The tier the implementer of the next attempt runs on: the task's own, and one
 * above for the last attempt it has. Attempts made before a `--retry` do not count.
 */
export function implementerTier(task: TaskDoc, record: BuildTask): Tier {
  const next = record.attempts.length - (record.retried ?? 0) + 1;
  return next >= ATTEMPTS ? tierAbove(tierOf(task)) : tierOf(task);
}

/** The tier the verifier runs on: the task's own, and one above once the task was rejected. */
export function verifierTier(task: TaskDoc, record: BuildTask): Tier {
  const rejected = record.attempts.some((attempt) => attempt.outcome === 'rejected');
  return rejected ? tierAbove(tierOf(task)) : tierOf(task);
}

/** Whether the attempts that count are used up. */
export function isSpent(record: BuildTask): boolean {
  return record.attempts.length - (record.retried ?? 0) >= ATTEMPTS;
}

// ------------------------------------------------------------------------ where a build stands

/** The one thing a build is at: a task, the clean-up, or its end. */
export type Stand =
  | { readonly at: 'task'; readonly task: TaskDoc; readonly record: BuildTask }
  /** Tasks are left, and each waits for one that is not accepted. */
  | { readonly at: 'blocked' }
  | { readonly at: 'cleanup' }
  | { readonly at: 'done' };

/**
 * Where a build stands. Tasks run one at a time: the one that was started, else
 * the lowest number whose dependencies are all accepted. A task that appears
 * after the others were accepted is due like any other.
 */
export function standOf(build: Build | undefined, tasks: readonly TaskDoc[]): Stand {
  const recordOf = (task: TaskDoc) => build?.tasks[task.number] ?? PENDING;
  const left = tasks.filter((task) => !isAccepted(recordOf(task)));
  if (left.length === 0) {
    if (tasks.length === 0) return { at: 'blocked' };
    const extras = tasks.some((task) => (recordOf(task).extras ?? []).length > 0);
    // A clean-up runs once. What a later task leaves is listed in the report.
    return extras && build?.cleanup === undefined ? { at: 'cleanup' } : { at: 'done' };
  }

  const accepted = new Set(
    tasks.filter((task) => isAccepted(recordOf(task))).map((task) => task.number),
  );
  const current =
    left.find((task) => recordOf(task).status !== 'pending') ??
    left.find((task) => task.deps.every((dep) => accepted.has(dep.padStart(2, '0'))));
  return current === undefined
    ? { at: 'blocked' }
    : { at: 'task', task: current, record: recordOf(current) };
}

/** What is due for the task a build is at. */
export function actionOf(record: BuildTask): 'implement' | 'verify' | 'stop' {
  if (record.status === 'failed' || record.stopped !== undefined) return 'stop';
  return record.status === 'verify' ? 'verify' : 'implement';
}

export const BLOCKED =
  'no task can start: each task that is left waits for a task that is not accepted. Check the line Depends on of each task file.';

/**
 * Why a build is stopped at a task, and how to pick it up. The first line says it
 * all in short: every attempt and how it ended.
 */
export function stopLines(item: string, task: TaskDoc, record: BuildTask): string[] {
  const last = lastOf(record);
  const logOf = (attempt: Attempt | undefined) =>
    attempt?.log === undefined ? [] : [`  its log: ${attempt.log}`];
  if (record.stopped !== undefined) {
    return [
      record.stopped,
      ...logOf(last),
      `Fix what git names. Then run msg build ${item} --done verify.`,
    ];
  }
  if (last?.outcome === 'red check broke') {
    return [
      `task ${task.number}: ${last.detail}`,
      `Once the change is back in the working tree, run msg build ${item} --retry.`,
    ];
  }
  const ended = record.attempts.filter((attempt) => attempt.outcome !== undefined);
  return [
    `task ${task.number} failed ${ended.length} attempts: ${ended.map((attempt) => attempt.outcome).join(', ')}`,
    ...ended.flatMap((attempt) => [
      `attempt ${attempt.n} · ${attempt.outcome} · ${attempt.detail}`,
      ...logOf(attempt),
    ]),
    `Fix what stops it, or change the task. Then run msg build ${item} --retry: the task gets ${ATTEMPTS} more attempts.`,
  ];
}

/** The fixes of an item that no build has started. */
export function waitingFixes({ build }: ItemState, tasks: readonly TaskDoc[]): TaskDoc[] {
  return tasks.filter((task) => task.kind === 'fix' && build?.tasks[task.number] === undefined);
}

/** The state with its build open again: no longer recorded as done, nor as shipped. */
export function openedAgain({ steps, build, shipped: _shipped, ...state }: ItemState): ItemState {
  const { build: _build, ...before } = steps;
  if (build === undefined) return { ...state, steps: before };
  const { done: _done, ...open } = build;
  return { ...state, steps: before, build: open };
}

/** The state with the end of its build recorded. */
export function ended({ steps, build, ...state }: ItemState, done: string): ItemState {
  return { ...state, steps: { ...steps, build: { done } }, build: { ...build!, done } };
}

// ------------------------------------------------------------------------ what to show of a build

/** Where the build of an item stands, as data. */
export interface BuildProgress {
  /** False until `msg build NN` was run for the item. */
  readonly started: boolean;
  /** Whether the build still has something to do, or its end to record. */
  readonly open: boolean;
  /** What `msg build NN` prints as due. */
  readonly action: ActionName;
  /** The task the action is about. None for the clean-up and the end. */
  readonly task: { readonly number: string; readonly title: string } | null;
  /** How many tasks the item has. */
  readonly count: number;
  /** The attempt the task is at, counted from 1. */
  readonly attempt: number | null;
  /** Why the build is stopped, in one line. */
  readonly reason: string | null;
  /** Where the build is, in a few words: `task 02 of 05`, `clean-up`, `stopped at task 02 of 05`, `done`. */
  readonly label: string;
  /** Whether the task is a fix of what the item already built. */
  readonly fix: boolean;
  /** The branch of the build, once it has started. */
  readonly branch: string | null;
}

/** Where a build stands, from a state and the tasks of its item. It reads nothing else. */
export function buildProgress(state: ItemState, tasks: readonly TaskDoc[]): BuildProgress {
  const { build } = state;
  const stand = standOf(build, tasks);
  const shared = {
    started: build !== undefined,
    count: tasks.length,
    task: null,
    attempt: null,
    fix: false,
    branch: build?.branch ?? null,
  };
  if (stand.at === 'done') {
    const open = build?.done === undefined;
    return { ...shared, open, action: 'done', reason: null, label: 'done' };
  }
  if (stand.at === 'cleanup') {
    return { ...shared, open: true, action: 'cleanup', reason: null, label: 'clean-up' };
  }
  if (stand.at === 'blocked') {
    return { ...shared, open: true, action: 'stop', reason: BLOCKED, label: 'stopped' };
  }

  const { task, record } = stand;
  const action = actionOf(record);
  const fix = task.kind === 'fix' && Object.values(build?.tasks ?? {}).some(isAccepted);
  // A fix is one task more, after the others: how many there are says nothing.
  const place = fix ? `task ${task.number}` : `task ${task.number} of ${pad(tasks.length)}`;
  const opens = action === 'implement' && !isUnderWay(record);
  return {
    ...shared,
    open: true,
    action,
    task: { number: task.number, title: task.title },
    attempt: record.attempts.length + (opens ? 1 : 0),
    reason: action === 'stop' ? stopLines(state.item, task, record)[0]! : null,
    label: action === 'stop' ? `stopped at ${place}` : place,
    fix,
  };
}
