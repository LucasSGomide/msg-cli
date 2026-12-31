// The state of a roadmap item: which steps were recorded, and when. It sits beside
// the item's document, and only msg writes it.

import { readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { unlessGone } from './fs';
import { Refusal } from './git';
import type { Tier } from './tiers';

/** The steps of a feature, in the order it moves through them. */
export const STEPS = ['idea', 'design', 'validate', 'item', 'tasks', 'review', 'build'] as const;
/** The steps of a hotfix: what is broken and why, then the build. Nothing of it is planned. */
export const HOTFIX_STEPS = ['problem', 'build'] as const;
export type Step = (typeof STEPS)[number] | (typeof HOTFIX_STEPS)[number];
const EVERY_STEP: readonly Step[] = ['problem', ...STEPS];

export function isStep(value: string): value is Step {
  return (EVERY_STEP as readonly string[]).includes(value);
}

/** What a roadmap item is. An item whose header names none is a `feature`. */
export const KINDS = ['feature', 'hotfix', 'setup'] as const;
export type Kind = (typeof KINDS)[number];
export const DEFAULT_KIND: Kind = 'feature';

/** The steps an item of a kind moves through, in order. */
export const stepsOf = (kind: Kind): readonly Step[] => (kind === 'hotfix' ? HOTFIX_STEPS : STEPS);

export function isKind(value: string): value is Kind {
  return (KINDS as readonly string[]).includes(value);
}

export const STATE_FILE = 'state.json';
const VERSION = 1;

/** A step that was recorded, and when. */
export interface Recorded {
  readonly done: string;
}

/**
 * A design is a page in the item's folder, or the reason the item has no screen.
 * `hash` is the sha256 of the page as it was recorded. A design that was recorded
 * before msg kept it has none.
 */
export type DesignRecord = Recorded &
  (
    | {
        readonly file: string;
        readonly hash?: string;
        readonly artifact?: string;
        readonly none?: undefined;
      }
    | { readonly none: string; readonly file?: undefined; readonly artifact?: undefined }
  );

export interface ValidateRecord extends Recorded {
  /** The sha256 of the page that was shown. */
  readonly hash: string;
  readonly by: string;
}

export interface ReviewRecord extends Recorded {
  readonly summary: string;
}

export interface Steps {
  /** Of a hotfix, written by `msg hotfix ready`. */
  readonly problem?: Recorded;
  readonly idea?: Recorded;
  readonly design?: DesignRecord;
  readonly validate?: ValidateRecord;
  readonly item?: Recorded;
  readonly tasks?: Recorded;
  readonly review?: ReviewRecord;
  /** Written by `msg build`, never by `msg done`. */
  readonly build?: Recorded;
}

// ------------------------------------------------------------------------ the build

/** Where a task stands in its build. A task the state does not hold yet is `pending`. */
export const TASK_STATUSES = ['pending', 'implement', 'verify', 'accepted', 'failed'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

/** How an attempt ended. Only `accepted` is not a failure. */
export const OUTCOMES = [
  'no change',
  'no test',
  'not red',
  'red check broke',
  'checks failed',
  'rejected',
  'accepted',
] as const;
export type AttemptOutcome = (typeof OUTCOMES)[number];

/** The only things a verifier can reject a task for, besides a criterion that is not met. */
export const FINDING_KINDS = ['bug', 'security', 'data loss', 'rule'] as const;
export type FindingKind = (typeof FINDING_KINDS)[number];

export interface CriterionVerdict {
  /** The criterion's place in the task, counted from 1. */
  readonly n: number;
  readonly verdict: 'met' | 'not met';
  readonly evidence: string;
}

export interface Finding {
  readonly kind: FindingKind;
  readonly where: string;
  readonly what: string;
  /** The id of the broken rule, for a finding of the kind `rule`. */
  readonly rule?: string;
}

/** What a verifier reported, as code took it. */
export interface Verdict {
  readonly criteria: readonly CriterionVerdict[];
  readonly findings: readonly Finding[];
  /** What the verifier would like changed and cannot reject for. */
  readonly extras: readonly string[];
}

/** One try at a task. It has no outcome while it is under way. */
export interface Attempt {
  readonly n: number;
  /** The tier its implementer runs on. */
  readonly tier: Tier;
  readonly outcome?: AttemptOutcome;
  /** Why it ended that way, in one line. */
  readonly detail?: string;
  /** The file that holds the output of the commands code ran for it. */
  readonly log?: string;
  readonly verdict?: Verdict;
}

/** What the red check saw: the tests fail without the change, or why it did not run. */
export type Red =
  | { readonly files: readonly string[]; readonly evidence: string; readonly skipped?: undefined }
  | { readonly skipped: string; readonly files?: undefined; readonly evidence?: undefined };

/** What a red check has set aside while it runs the tests without the change. */
export interface Aside {
  /** The name of the stash that holds the change. */
  readonly stash: string;
  /** The tree of the index as it was, when something was staged. */
  readonly index?: string;
}

export interface BuildTask {
  readonly status: TaskStatus;
  /** The commit the repository was at when the task started. */
  readonly base?: string;
  readonly attempts: readonly Attempt[];
  /** How many attempts were made before the last `--retry`. The three that count come after. */
  readonly retried?: number;
  /** There only while a red check runs. One that is still there was cut short. */
  readonly aside?: Aside;
  /** Why the build cannot go on though the task did not fail: its commit was refused. */
  readonly stopped?: string;
  readonly red?: Red;
  /** The hash of the working tree as it was when the checks passed. */
  readonly fingerprint?: string;
  /** The commit of the task, in the code repository. */
  readonly commit?: string;
  readonly extras?: readonly string[];
}

export interface Cleanup {
  readonly done: string;
  /** `nothing to remove`, `removed`, or `refused: ` and why. */
  readonly outcome: string;
  /** The tasks that were accepted before it. What a later one leaves was not its work. */
  readonly tasks?: readonly string[];
  /** The commit of what was removed, in the code repository. */
  readonly commit?: string;
  /** The file that holds what the checks printed, when they ran. */
  readonly log?: string;
}

/** The build of an item: its branch, and each task by its number. Only `msg build` writes it. */
export interface Build {
  readonly branch: string;
  /** The commit the branch started from. The commits of the tasks come after it. */
  readonly base: string;
  readonly started: string;
  readonly tasks: Readonly<Record<string, BuildTask>>;
  /** The commit the repository was at when the clean-up started. */
  readonly cleanupBase?: string;
  readonly cleanup?: Cleanup;
  /** When the last task was accepted and the clean-up settled. */
  readonly done?: string;
}

export interface ItemState {
  readonly version: 1;
  /** The item's number, as its folder writes it: `03`. */
  readonly item: string;
  readonly kind: Kind;
  readonly opened: string;
  readonly steps: Steps;
  /** There once `msg build` was run for the item. */
  readonly build?: Build;
  /**
   * There once `msg ship` recorded that the item has shipped. An item with none may
   * have shipped too: msg reads that from the target branch each time it is asked.
   */
  readonly shipped?: Recorded;
}

/** The state of an item that was just opened: no step is done. */
export function newState(item: string, kind: Kind, opened: string): ItemState {
  return { version: VERSION, item, kind, opened, steps: {} };
}

/** The steps a state records, in order. */
export function recordedSteps(state: ItemState): Step[] {
  return EVERY_STEP.filter((step) => state.steps[step] !== undefined);
}

/**
 * The state in an item's folder, or undefined when the folder holds none: an item
 * written by hand, or before msg kept a state. A file msg cannot read is a refusal.
 */
export function readState(folder: string): ItemState | undefined {
  const path = join(folder, STATE_FILE);
  let value: unknown;
  try {
    const text = unlessGone(() => readFileSync(path, 'utf8'));
    if (text === undefined) return undefined;
    value = JSON.parse(text);
  } catch {
    throw broken(path, 'it is not JSON');
  }
  const wrong = whatIsWrong(value);
  if (wrong !== undefined) throw broken(path, wrong);
  return value as ItemState;
}

/** Writes the state beside the item's document: to a temporary file, then renamed over it. */
export function writeState(folder: string, state: ItemState): void {
  const path = join(folder, STATE_FILE);
  const temporary = join(folder, `.${STATE_FILE}.${process.pid}.tmp`);
  try {
    writeFileSync(temporary, `${JSON.stringify(inOrder(state), null, 2)}\n`);
    renameSync(temporary, path);
  } finally {
    rmSync(temporary, { force: true });
  }
}

function broken(path: string, why: string): Refusal {
  return new Refusal(
    `error: ${path} cannot be read, ${why} — only msg writes it: restore it from the home's history`,
  );
}

/** One key order for every state, so that two writes of the same state are the same bytes. */
function inOrder(state: ItemState): ItemState {
  const { version, item, kind, opened, steps, build, shipped } = state;
  return {
    version,
    item,
    kind,
    opened,
    steps: Object.fromEntries(recordedSteps(state).map((step) => [step, steps[step]])),
    ...(build === undefined ? {} : { build }),
    ...(shipped === undefined ? {} : { shipped }),
  };
}

type Fields = Record<string, unknown>;

function isObject(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const isText = (value: unknown): value is string => typeof value === 'string' && value !== '';

/** Why a value is not a state, in words that follow "it": undefined when it is one. */
function whatIsWrong(value: unknown): string | undefined {
  if (!isObject(value)) return 'it is not a JSON object';
  if (value.version !== VERSION) {
    return `its version is ${JSON.stringify(value.version) ?? 'missing'}, and this msg reads version ${VERSION}`;
  }
  if (!isText(value.item) || !/^\d+$/.test(value.item)) return 'it names no item number';
  if (!isText(value.kind) || !isKind(value.kind)) {
    return `its kind is not one of ${KINDS.join(', ')}`;
  }
  if (!isText(value.opened)) return 'it does not say when the item was opened';
  if (!isObject(value.steps)) return 'it holds no steps';

  for (const [name, step] of Object.entries(value.steps)) {
    if (!isStep(name)) return `it holds the step ${name}, which msg does not know`;
    if (!isObject(step) || !isText(step.done)) {
      return `its step ${name} does not say when it was done`;
    }
    const wrong = whatIsWrongWith(name, step);
    if (wrong !== undefined) return wrong;
  }
  if (value.shipped !== undefined && !(isObject(value.shipped) && isText(value.shipped.done))) {
    return 'it does not say when the item shipped';
  }
  return value.build === undefined ? undefined : whatIsWrongWithBuild(value.build);
}

function whatIsWrongWithBuild(build: unknown): string | undefined {
  if (!isObject(build) || !isText(build.branch) || !isObject(build.tasks)) {
    return 'its build names no branch, or holds no tasks';
  }
  for (const [number, task] of Object.entries(build.tasks)) {
    const known = isObject(task) && (TASK_STATUSES as readonly unknown[]).includes(task.status);
    if (!known || !Array.isArray(task.attempts)) {
      return `its build holds task ${number} with no status msg knows, or no attempts`;
    }
  }
  return undefined;
}

function whatIsWrongWith(name: Step, step: Fields): string | undefined {
  if (name === 'design') {
    const page = isText(step.file);
    if (page === isText(step.none)) {
      return 'its step design names either a file or a reason for none';
    }
    if (step.artifact !== undefined && !(page && isText(step.artifact))) {
      return 'its step design holds an artifact that is no address of a page';
    }
  }
  if (name === 'validate' && !(isText(step.hash) && isText(step.by))) {
    return 'its step validate holds no hash, or does not say who validated';
  }
  if (name === 'review' && !isText(step.summary)) return 'its step review holds no summary';
  return undefined;
}
