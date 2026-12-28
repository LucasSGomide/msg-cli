// Which step of an item is due. `nextStep` is the only place that decides it:
// `msg next`, `msg done`, `msg status` and `msg context` all ask here.

import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { parseSimpleYaml, readText } from '../../templates/scripts/roadmap-sync.mjs';
import { buildProgress, type BuildProgress } from './build';
import {
  DESIGN_FILE,
  listItems,
  readItemOf,
  readTasks,
  type Config,
  type ItemRef,
  type TaskDoc,
} from './item';
import { readState, recordedSteps, STATE_FILE, STEPS, type ItemState, type Step } from './state';

/** What `nextStep` is told about the files around a state. */
export interface Facts {
  /** Whether the project has a web app. Undefined when its manifest does not say. */
  readonly web?: boolean;
  /** The sha256 of the item's design page as it is now. Undefined when there is none. */
  readonly designHash?: string;
  /** The tasks of the item, as its task folder holds them now. */
  readonly tasks?: readonly TaskDoc[];
}

/** The step that is due, `null` when none is, and what a session should know about it. */
export interface Due {
  readonly step: Step | null;
  readonly note?: string;
}

const NEEDS_DESIGN = 'the project has a web app, so this item needs a design or a reason for none';
const DESIGN_CHANGED = 'the design changed after it was validated';
const PAGE_CHANGED = 'the design changed after it was recorded';
const TASK_ADDED = 'a task was added after the item was built';
const ALL_RECORDED = 'every step of this item is recorded';
const NO_STATE = `msg keeps no ${STATE_FILE} for this item, so it follows none of its steps`;

/**
 * The step that is due for a state: the first that is not recorded, in the order
 * of `STEPS`. A design that is `none` is never validated, and a page that changed
 * after it was validated is validated again before anything else. A page that
 * changed after it was recorded, and before anyone validated it, gets a note: what
 * was published, and shown, may be the page as it was. A build that was recorded
 * is due again when a task appeared after it: the item is not built until that
 * task is.
 */
export function nextStep(state: ItemState, facts: Facts): Due {
  const { steps } = state;
  if (steps.idea === undefined) return { step: 'idea' };
  if (steps.design === undefined) {
    return facts.web ? { step: 'design', note: NEEDS_DESIGN } : { step: 'design' };
  }
  if (steps.design.none === undefined) {
    if (steps.validate === undefined) {
      const { hash } = steps.design;
      const changed = hash !== undefined && hash !== facts.designHash;
      return changed ? { step: 'validate', note: PAGE_CHANGED } : { step: 'validate' };
    }
    if (steps.validate.hash !== facts.designHash) return { step: 'validate', note: DESIGN_CHANGED };
  }
  for (const step of ['item', 'tasks', 'review', 'build'] as const) {
    if (steps[step] === undefined) return { step };
  }
  const tasks = facts.tasks ?? [];
  const left = tasks.length > 0 && buildProgress(state, tasks).open;
  return left ? { step: 'build', note: TASK_ADDED } : { step: null };
}

/** Whether `step` comes after the step that is due, so that it cannot be recorded yet. */
export function isAhead(step: Step, due: Due): boolean {
  return due.step !== null && STEPS.indexOf(step) > STEPS.indexOf(due.step);
}

/**
 * The skill that does each step. The design skill also shows the page, and the
 * tasks skill also has the tasks reviewed.
 */
const SKILLS: Readonly<Record<Step, string>> = {
  idea: '/msg:idea',
  design: '/msg:design',
  validate: '/msg:design',
  item: '/msg:item',
  tasks: '/msg:tasks',
  review: '/msg:tasks',
  build: '/msg:build',
};

/** What `msg next` prints when no item is open. */
export const NOTHING_OPEN = 'nothing is open — start one with /msg:feature <idea>';

// ------------------------------------------------------------------------ the files around a state

/** Whether a project has a web app, as its manifest's `project.parts` says. */
export function hasWeb(cfg: Config): boolean | undefined {
  const manifest = join(cfg.root, 'project.yml');
  if (!existsSync(manifest)) return undefined;
  const project = parseSimpleYaml(readText(manifest)).get('project');
  const parts = project instanceof Map ? project.get('parts') : undefined;
  if (parts === 'web' || parts === 'both') return true;
  if (parts === 'api' || parts === 'none') return false;
  return undefined;
}

/** The sha256 of a file, undefined when it is not there. */
export function hashOf(path: string): string | undefined {
  if (!existsSync(path)) return undefined;
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

/** What `nextStep` needs to know about an item, read from the project. */
export function readFacts(cfg: Config, item: ItemRef): Facts {
  return {
    web: hasWeb(cfg),
    designHash: hashOf(join(item.folder, DESIGN_FILE)),
    tasks: readTasks(item.tasks, cfg.rel),
  };
}

// ------------------------------------------------------------------------ an item and its step

/** Where an item stands. This is what `msg next --json` prints, and every path is absolute. */
export interface Next {
  /** The item's number: `03`. */
  readonly item: string;
  readonly slug: string;
  readonly title: string;
  readonly kind: string;
  /** The step that is due. `null` when none is, or when msg keeps no state for the item. */
  readonly step: Step | null;
  /** What a session runs to do that step: `/msg:design 03`. */
  readonly do: string | null;
  readonly note: string | null;
  /** The item's document. */
  readonly doc: string;
  /** The item's folder, where its design page goes. */
  readonly folder: string;
  /** The item's task folder, which is there only once it has a task. */
  readonly tasks: string;
  /** The steps that are recorded, in order. */
  readonly done: readonly Step[];
  /** Where the build stands. `null` until the build is due. */
  readonly build: BuildProgress | null;
}

/**
 * Where an item stands: its state, its document and its design page, read now. A
 * state that cannot be read is a refusal, a document the engine cannot read its `DocError`.
 */
export function nextOf(cfg: Config, item: ItemRef): Next {
  const state = readState(item.folder);
  const doc = readItemOf(cfg, item);
  const facts = state === undefined ? {} : readFacts(cfg, item);
  const due: Due = state === undefined ? { step: null } : nextStep(state, facts);
  // The build is shown from the step it is due at, and stays once it has ended.
  const shown = state !== undefined && (due.step === 'build' || state.build !== undefined);
  const build = shown ? buildProgress(state, facts.tasks ?? []) : null;
  // Why a build is stopped matters more than why it is due.
  const stopped = due.step === 'build' ? build?.reason : undefined;
  const note =
    state === undefined ? NO_STATE : due.step === null ? ALL_RECORDED : (stopped ?? due.note);
  return {
    item: item.number,
    slug: item.slug,
    title: doc.title,
    kind: state?.kind ?? doc.kind,
    step: due.step,
    do: due.step === null ? null : `${SKILLS[due.step]} ${item.number}`,
    note: note ?? null,
    doc: item.doc,
    folder: item.folder,
    tasks: item.tasks,
    done: state === undefined ? [] : recordedSteps(state),
    build,
  };
}

/** The open items of a project, by number: each that has a state and a step still due. */
export function openItems(cfg: Config): Next[] {
  return listItems(cfg)
    .filter((item) => existsSync(join(item.folder, STATE_FILE)))
    .map((item) => nextOf(cfg, item))
    .filter((next) => next.step !== null);
}

const heading = (next: Next) => `${next.item} — ${next.title}`;

/** The build of an item, once it has started and while it is the step that is due. */
export function buildUnderWay({ step, build }: Next): BuildProgress | undefined {
  return step === 'build' && build?.started ? build : undefined;
}

/**
 * The step an item is at, in a few words: `design`, and `build · task 02 of 05`
 * once its build has started.
 */
export function stepLabel(next: Next): string {
  const build = buildUnderWay(next);
  return build === undefined ? (next.step ?? 'none') : `build · ${build.label}`;
}

/**
 * What `msg next NN` prints: the item, its step and its place among the seven,
 * what to run. A build that has started is at a task, which says more than its
 * place among the steps. One that is stopped gives its reason as the note.
 */
export function nextLines(next: Next): string[] {
  const { step } = next;
  const place =
    step === null || buildUnderWay(next) !== undefined
      ? stepLabel(next)
      : `${step} (${STEPS.indexOf(step) + 1} of ${STEPS.length})`;
  return [
    heading(next),
    `step  ${place}`,
    ...(next.do === null ? [] : [`do    ${next.do}`]),
    ...(next.note === null ? [] : [`note  ${next.note}`]),
  ];
}

/**
 * An open item on one line: `03 — Share a list by link  ·  design  ·  /msg:design 03`.
 * A build that is stopped ends the line with its reason.
 */
export function openLine(next: Next): string {
  const reason = buildUnderWay(next)?.reason;
  return [
    heading(next),
    stepLabel(next),
    ...(next.do === null ? [] : [next.do]),
    ...(reason ? [reason] : []),
  ].join('  ·  ');
}
