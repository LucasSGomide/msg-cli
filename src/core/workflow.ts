// Which step of an item is due. `nextStep` is the only place that decides it:
// `msg next`, `msg done`, `msg status` and `msg context` all ask here.

import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { parseSimpleYaml, readText, STATUSES } from '../../templates/scripts/roadmap-sync.mjs';
import { buildProgress, waitingFixes, type BuildProgress } from './build';
import { dayOf } from './clock';
import { readAgainIfGone } from './fs';
import { taskProblems } from './gates';
import {
  DESIGN_FILE,
  listItems,
  readItemOf,
  readTasks,
  type Config,
  type ItemDoc,
  type ItemRef,
  type TaskDoc,
} from './item';
import { landingsIn, type Landing } from './landing';
import {
  readState,
  recordedSteps,
  STATE_FILE,
  STEPS,
  stepsOf,
  type ItemState,
  type Step,
} from './state';

/** What `nextStep` is told about the files around a state. */
export interface Facts {
  /** Whether the project has a web app. Undefined when its manifest does not say. */
  readonly web?: boolean;
  /** The sha256 of the item's design page as it is now. Undefined when there is none. */
  readonly designHash?: string;
  /** The tasks of the item, as its task folder holds them now. */
  readonly tasks?: readonly TaskDoc[];
  /** Where what was built has landed. Undefined when nobody looked, or nobody can tell. */
  readonly landing?: Landing;
}

/** The step that is due, `null` when none is, and what a session should know about it. */
export interface Due {
  readonly step: Step | null;
  readonly note?: string;
  /**
   * Of an item that is built: whether it has shipped, or waits for a person to
   * bring its branch to the target branch. No session does that as a step.
   */
  readonly ship?: 'waits' | 'shipped';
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
 * was published, and shown, may be the page as it was. A hotfix has no planning
 * step: its problem is due, then its build. A build that was recorded is due again
 * when a task appeared after it: the item is not built until that task is. After
 * the build no step is due, and the item is shipped or waits to be.
 */
export function nextStep(state: ItemState, facts: Facts): Due {
  const tasks = facts.tasks ?? [];
  const left = tasks.length > 0 && buildProgress(state, tasks).open;
  const built = state.steps.build !== undefined;
  if (built && !left) return shipping(state, facts);
  const due = state.kind === 'hotfix' ? hotfixStep(state) : planningStep(state, facts);
  return due ?? (built ? { step: 'build', note: TASK_ADDED } : { step: 'build' });
}

/** Whether an item that is built has shipped. */
function shipping({ item, build, shipped }: ItemState, { landing }: Facts): Due {
  if (shipped !== undefined) {
    return { step: null, ship: 'shipped', note: `recorded on ${dayOf(shipped.done)}` };
  }
  if (landing === undefined) return { step: null };
  const { target, holds } = landing;
  if (holds) return { step: null, ship: 'shipped', note: `${target} holds what was built` };
  return {
    step: null,
    ship: 'waits',
    note: `it ships when ${build?.branch} reaches ${target}: msg ship ${item} says whether it has, and records it`,
  };
}

function hotfixStep({ steps, item }: ItemState): Due | undefined {
  if (steps.problem !== undefined) return undefined;
  const note = `fill in its document and its task, then run msg hotfix ready ${item}`;
  return { step: 'problem', note };
}

function planningStep({ steps }: ItemState, facts: Facts): Due | undefined {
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
  const step = (['item', 'tasks', 'review'] as const).find((name) => steps[name] === undefined);
  return step === undefined ? undefined : { step };
}

/** Whether a planning step comes after the step that is due, so that it cannot be recorded yet. */
export function isAhead(step: Step, due: Due): boolean {
  const order: readonly Step[] = STEPS;
  return due.step !== null && order.indexOf(step) > order.indexOf(due.step);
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
  problem: '/msg:hotfix',
};
const FIX_SKILL = '/msg:fix';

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

/**
 * The items that an item depends on and that have not shipped, by number. Its
 * build starts from the target branch, which does not hold what they add yet.
 */
export function waitsFor(cfg: Config, { deps }: ItemDoc, landings = landingsIn(cfg)): string[] {
  const wanted = new Set(deps.map(Number));
  return listItems(cfg)
    .filter((item) => wanted.has(Number(item.number)) && !hasShipped(cfg, item, landings))
    .map(({ number }) => number);
}

function hasShipped(
  cfg: Config,
  item: ItemRef,
  landings: (state: ItemState) => Landing | undefined,
): boolean {
  const state = readState(item.folder);
  // Written by hand, or before msg kept a state: its document is all there is.
  if (state === undefined) return readItemOf(cfg, item).status === 'done';
  if (state.shipped !== undefined) return true;
  // With no code repository on this machine nobody can tell, and nothing is built here.
  return state.build?.done !== undefined && landings(state)?.holds !== false;
}

/** What an item waits for, in words, and the two ways on: ship that one, or do not wait for it. */
export function waitText(numbers: readonly string[]): string {
  const [first] = numbers;
  const which =
    numbers.length === 1
      ? `item ${first}, which has not shipped`
      : `items ${numbers.join(', ')}, which have not shipped`;
  return `waits for ${which} — msg next ${first} says what is due, or take ${first} out of Depends on when there is no need to wait`;
}

// ------------------------------------------------------------------------ an item and its step

/** Where an item stands. This is what `msg next --json` prints, and every path is absolute. */
export interface Next {
  /** The item's number: `03`. */
  readonly item: string;
  readonly slug: string;
  readonly title: string;
  readonly kind: string;
  /** The status in the header of the item's document, `null` when it is none of `STATUSES`. */
  readonly state: string | null;
  /** The step that is due. `null` when none is, or when msg keeps no state for the item. */
  readonly step: Step | null;
  /**
   * What a session runs to do that step: `/msg:design 03`. `null` when no step is
   * due, and when the build waits for other items.
   */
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
  /** Of an item that is built: `waits` or `shipped`. `null` before that, and when msg cannot tell. */
  readonly ship: 'waits' | 'shipped' | null;
  /** The items that must ship before this one is built, by number. */
  readonly waitsFor: readonly string[];
}

/**
 * Where an item stands: its state, its document and its design page, read now. A
 * state that cannot be read is a refusal, a document the engine cannot read its `DocError`.
 */
export function nextOf(cfg: Config, item: ItemRef, landings = landingsIn(cfg)): Next {
  const state = readState(item.folder);
  const doc = readItemOf(cfg, item);
  const name = { item: item.number, slug: item.slug, title: doc.title };
  const places = { doc: item.doc, folder: item.folder, tasks: item.tasks };
  const header = STATUSES.includes(doc.status) ? doc.status : null;
  if (state === undefined) {
    const nothing = { step: null, do: null, note: NO_STATE, build: null, ship: null };
    return {
      ...name,
      kind: doc.kind,
      state: header,
      ...nothing,
      ...places,
      done: [],
      waitsFor: [],
    };
  }

  // What is recorded as shipped needs no look at the code repository.
  const landing = state.shipped === undefined ? landings(state) : undefined;
  const { tasks = [], ...facts } = readFacts(cfg, item);
  const due = nextStep(state, { ...facts, tasks, landing });
  // The build is shown from the step it is due at, and stays once it has ended.
  const shown = due.step === 'build' || state.build !== undefined;
  const build = shown ? buildProgress(state, tasks) : null;

  let skill = due.step === null ? null : SKILLS[due.step];
  // Why a build is stopped matters more than why it is due.
  const stopped = due.step === 'build' ? build?.reason : undefined;
  let note = stopped ?? due.note ?? (due.step === null ? ALL_RECORDED : null);
  // The task of a fix that was only opened is still to be filled in.
  const fix = waitingFixes(state, tasks).find(
    ({ number }) => build?.fix && number === build.task?.number,
  );
  const folder = { file: cfg.rel(item.tasks), tasks, planning: true };
  if (fix !== undefined && taskProblems(doc, folder, fix).length > 0) {
    skill = FIX_SKILL;
    note = `fill in ${fix.file}, then run msg fix ready ${item.number}`;
  }
  const starts = due.step === 'build' && state.build === undefined;
  const waits = starts ? waitsFor(cfg, doc, landings) : [];
  if (waits.length > 0) {
    skill = null;
    note = `it ${waitText(waits)}`;
  }
  return {
    ...name,
    kind: state.kind,
    state: header,
    step: due.step,
    do: skill === null ? null : `${skill} ${item.number}`,
    note,
    ...places,
    done: recordedSteps(state),
    build,
    ship: due.ship ?? null,
    waitsFor: waits,
  };
}

/**
 * The open items of a project: each that has a state and a step still due, by
 * number, then each that is built and waits to ship.
 */
export function openItems(cfg: Config): Next[] {
  const landings = landingsIn(cfg);
  const items = readAgainIfGone(() =>
    listItems(cfg)
      .filter((item) => existsSync(join(item.folder, STATE_FILE)))
      .map((item) => nextOf(cfg, item, landings)),
  );
  return [...items.filter(isDue), ...items.filter(isWaiting)];
}

/** Whether an item needs work: a step of it is due. */
export const isDue = (next: Next): boolean => next.step !== null;
const isWaiting = (next: Next): boolean => next.ship === 'waits';

const heading = (next: Next) => `${next.item} — ${next.title}`;

/** The build of an item, once it has started and while it is the step that is due. */
export function buildUnderWay({ step, build }: Next): BuildProgress | undefined {
  return step === 'build' && build?.started ? build : undefined;
}

const WAITS = 'built, waits to ship';

/**
 * The step an item is at, in a few words: `design`, and `build · task 02 of 05`
 * once its build has started, or `fix · task 06` for a fix of what was built.
 */
export function stepLabel(next: Next): string {
  const build = buildUnderWay(next);
  if (build !== undefined) return `${build.fix ? 'fix' : 'build'} · ${build.label}`;
  return next.step ?? (isWaiting(next) ? WAITS : (next.ship ?? 'none'));
}

/**
 * What `msg next NN` prints: the item, its step and its place among the steps,
 * what to run. A build that has started is at a task, which says more than its
 * place among the steps. One that is stopped gives its reason as the note.
 */
export function nextLines(next: Next): string[] {
  const { step } = next;
  const steps = stepsOf(next.kind === 'hotfix' ? 'hotfix' : 'feature');
  const place =
    step === null || buildUnderWay(next) !== undefined
      ? stepLabel(next)
      : `${step} (${steps.indexOf(step) + 1} of ${steps.length})`;
  return [
    heading(next),
    `step  ${place}`,
    ...(next.do === null ? [] : [`do    ${next.do}`]),
    ...(next.note === null ? [] : [`note  ${next.note}`]),
  ];
}

/**
 * An open item on one line: `03 — Share a list by link  ·  design  ·  /msg:design 03`.
 * A build that is stopped ends the line with its reason, and one that waits for
 * other items with their numbers.
 */
export function openLine(next: Next): string {
  const reason = buildUnderWay(next)?.reason;
  return [
    heading(next),
    stepLabel(next),
    ...(next.do === null ? [] : [next.do]),
    ...(reason ? [reason] : []),
    ...(next.waitsFor.length > 0 ? [`waits for item ${next.waitsFor.join(', ')}`] : []),
  ].join('  ·  ');
}

/**
 * The items that are built and wait to ship, all on one line, so that they never
 * push away the ones that need work: `built, waits to ship  ·  03 — Share a list
 * by link  ·  msg ship 03`. None when no item waits.
 */
export function waitingLines(open: readonly Next[]): string[] {
  const waiting = open.filter(isWaiting);
  if (waiting.length === 0) return [];
  const which = waiting.length === 1 ? waiting[0]!.item : '<NN>';
  return [[WAITS, waiting.map(heading).join(', '), `msg ship ${which}`].join('  ·  ')];
}
