// The state of a roadmap item: which steps were recorded, and when. It sits beside
// the item's document, and only msg writes it.

import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { Refusal } from './git';

/** The steps of a feature, in the order it moves through them. */
export const STEPS = ['idea', 'design', 'validate', 'item', 'tasks', 'review', 'build'] as const;
export type Step = (typeof STEPS)[number];

export function isStep(value: string): value is Step {
  return (STEPS as readonly string[]).includes(value);
}

/** What a roadmap item is. An item whose header names none is a `feature`. */
export const KINDS = ['feature', 'hotfix', 'setup'] as const;
export type Kind = (typeof KINDS)[number];
export const DEFAULT_KIND: Kind = 'feature';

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
  readonly idea?: Recorded;
  readonly design?: DesignRecord;
  readonly validate?: ValidateRecord;
  readonly item?: Recorded;
  readonly tasks?: Recorded;
  readonly review?: ReviewRecord;
  /** Written by `msg build`, never by `msg done`. */
  readonly build?: Recorded;
}

export interface ItemState {
  readonly version: 1;
  /** The item's number, as its folder writes it: `03`. */
  readonly item: string;
  readonly kind: Kind;
  readonly opened: string;
  readonly steps: Steps;
}

/** The state of an item that was just opened: no step is done. */
export function newState(item: string, kind: Kind, opened: string): ItemState {
  return { version: VERSION, item, kind, opened, steps: {} };
}

/** The steps a state records, in the order of `STEPS`. */
export function recordedSteps(state: ItemState): Step[] {
  return STEPS.filter((step) => state.steps[step] !== undefined);
}

/**
 * The state in an item's folder, or undefined when the folder holds none: an item
 * written by hand, or before msg kept a state. A file msg cannot read is a refusal.
 */
export function readState(folder: string): ItemState | undefined {
  const path = join(folder, STATE_FILE);
  if (!existsSync(path)) return undefined;

  let value: unknown;
  try {
    value = JSON.parse(readFileSync(path, 'utf8'));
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
function inOrder({ version, item, kind, opened, steps }: ItemState): ItemState {
  const ordered = Object.fromEntries(
    recordedSteps({ version, item, kind, opened, steps }).map((step) => [step, steps[step]]),
  );
  return { version, item, kind, opened, steps: ordered };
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
