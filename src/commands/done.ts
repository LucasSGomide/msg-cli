import { readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import { replaceField } from '../../templates/scripts/roadmap-sync.mjs';
import { now } from '../core/clock';
import { UsageError } from '../core/errors';
import {
  designGate,
  designPage,
  ideaGate,
  itemGate,
  knownTo,
  reviewGate,
  tasksGate,
  validateGate,
} from '../core/gates';
import { Refusal } from '../core/git';
import { readCommittingHome } from '../core/homes';
import {
  DESIGN_FILE,
  designLine,
  findItem,
  readItemOf,
  readTasks,
  setDesignLine,
  type Config,
} from '../core/item';
import { checkReadable, inProject, numberOf, syncAndCommit, type Outcome } from '../core/planning';
import {
  isStep,
  readState,
  STATE_FILE,
  STEPS,
  writeState,
  type Step,
  type Steps,
} from '../core/state';
import { isAhead, nextLines, nextOf, nextStep, readFacts } from '../core/workflow';

export interface DoneFlags {
  /** The reason an item has no screen. */
  readonly none?: string;
  /** Where the design page is published. */
  readonly artifact?: string;
  /** Who validated the design. */
  readonly by?: string;
  /** Nobody validated it: the run had nobody watching. */
  readonly unattended?: boolean;
  /** What the review of the tasks found. */
  readonly summary?: string;
}

/** The steps `msg done` records, in order. The build is closed by `msg build`. */
const RECORDED = STEPS.filter((step) => step !== 'build');
const ORDER = RECORDED.join(', ');

/** The step each flag belongs to. */
const FLAG_OF: Readonly<Record<keyof DoneFlags, Step>> = {
  none: 'design',
  artifact: 'design',
  by: 'validate',
  unattended: 'validate',
  summary: 'review',
};

const NO_WEB_APP = 'the project has no web app';
const NOBODY = 'nobody, unattended';

/**
 * `msg done <NN> <step>`: checks the step's gate, and when it finds no problem
 * records the step, writes the statuses again and commits the item in its home.
 */
export function done(root: string, args: readonly string[], flags: DoneFlags): Outcome {
  const [item, named, ...more] = args;
  if (item === undefined || named === undefined || more.length > 0) {
    throw new UsageError(`done takes an item and a step — msg done <NN> <${RECORDED.join('|')}>`);
  }
  const number = numberOf('an item', item);
  if (!isStep(named)) throw new UsageError(`unknown step '${named}'. Known: ${ORDER}`);
  const step = named;
  const given = checkFlags(step, flags);
  if (step === 'build') {
    return { code: 1, out: [], err: [`error: the build is closed by msg build ${number}`] };
  }

  if (step === 'problem') {
    const how = `error: the problem of a hotfix is recorded by msg hotfix ready ${number}`;
    return { code: 1, out: [], err: [how] };
  }

  return inProject(root, (project, cfg) => {
    const ref = findItem(cfg, number);
    const state = readState(ref.folder);
    if (state === undefined) {
      throw new Refusal(
        `error: item ${ref.number} has no ${STATE_FILE} — msg records the steps only of an item it opened with msg item new`,
      );
    }
    if (state.kind === 'hotfix') {
      throw new Refusal(
        `error: item ${ref.number} is a hotfix, which has no step ${step} — msg hotfix ready ${ref.number} records its problem`,
      );
    }
    // Both before anything is written: a home that cannot commit, docs that cannot be read.
    const identity = readCommittingHome(project.home);
    checkReadable(cfg);

    const doc = readItemOf(cfg, ref);
    const facts = readFacts(cfg, ref);
    const due = nextStep(state, facts);
    if (isAhead(step, due)) {
      throw new Refusal(
        `error: item ${ref.number} is at the step ${due.step} — ${ORDER} come in that order`,
      );
    }

    const page = designPage(cfg, ref.folder);
    const tasks = () => ({
      file: cfg.rel(ref.tasks),
      tasks: readTasks(ref.tasks, cfg.rel),
      // Until the tasks were reviewed nothing is built, so no criterion is ticked.
      planning: state.steps.review === undefined,
    });
    const problems = {
      idea: () => ideaGate(doc),
      design: () => designGate(doc, given.none === undefined ? page : undefined),
      validate: () => validateGate(doc, state, page),
      item: () => itemGate(doc, knownTo(cfg)),
      tasks: () => tasksGate(doc, knownTo(cfg), tasks()),
      review: () => reviewGate(doc, knownTo(cfg), tasks()),
    }[step]();
    if (problems.length > 0) {
      const count = problems.length === 1 ? '1 problem' : `${problems.length} problems`;
      return {
        code: 1,
        out: problems.map((problem) => `  problem  ${problem}`),
        err: [`error: item ${ref.number} is not ready for ${step} — ${count}`],
      };
    }

    const time = now();
    const steps: { -readonly [name in keyof Steps]: Steps[name] } = { ...state.steps };
    const out = [`recorded ${step}`];
    let text = doc.text;
    /** Only code writes the `**Design:**` line: here, from what the state now holds. */
    const writeDesignLine = () => {
      text = setDesignLine(text, designLine(steps.design!, steps.validate)) ?? text;
    };
    if (step === 'idea') {
      steps.idea = { done: time };
      // An item of a project with no web app has no screen to design.
      if (facts.web === false && steps.design === undefined) {
        steps.design = { done: time, none: NO_WEB_APP };
        out.push(`recorded design (none: ${NO_WEB_APP})`);
        writeDesignLine();
      }
    } else if (step === 'design') {
      // The hash says later whether the page is still the one that was recorded.
      steps.design =
        given.none !== undefined
          ? { done: time, none: given.none }
          : given.artifact !== undefined
            ? { done: time, file: DESIGN_FILE, hash: facts.designHash, artifact: given.artifact }
            : { done: time, file: DESIGN_FILE, hash: facts.designHash };
      // What was validated is the design that was there before.
      delete steps.validate;
      writeDesignLine();
    } else if (step === 'validate') {
      const by = given.unattended ? NOBODY : (given.by ?? identity.gitName);
      // The gate found the page, so it has a hash.
      steps.validate = { done: time, hash: facts.designHash!, by };
      writeDesignLine();
    } else if (step === 'tasks') {
      steps.tasks = { done: time };
      // What was reviewed is the tasks that were there before. Once a criterion is
      // ticked the item is being built, and a task that is added then keeps the review.
      const built = tasks().tasks.some((task) => task.criteria.some((one) => one.ticked));
      if (steps.review !== undefined && !built) {
        delete steps.review;
        if (doc.status !== 'parked') text = replaceField(text, 'Status', 'planning');
      }
    } else if (step === 'review') {
      steps.review = { done: time, summary: given.summary! };
      // The planning is over. From here the engine derives the status from the tasks.
      if (doc.status === 'planning') text = replaceField(text, 'Status', 'not-started');
    } else {
      steps[step] = { done: time };
    }

    // The document as it is on disk, when it is about to change: a refusal puts it back.
    const original = text !== doc.text ? readFileSync(ref.doc) : undefined;
    try {
      if (original !== undefined) writeFileSync(ref.doc, text);
      writeState(ref.folder, { ...state, steps });
      // A page is made of what the design doc lists, and a component it lacked was added there.
      const also =
        step === 'design' && given.none === undefined ? designDoc(cfg, project.home) : [];
      syncAndCommit(project, cfg, ref, `docs: item ${ref.number}, ${step} done`, identity, also);
    } catch (error) {
      // A refusal records nothing: the document and the state are as they were.
      if (original !== undefined) writeFileSync(ref.doc, original);
      writeState(ref.folder, state);
      throw error;
    }

    return { code: 0, out: [...out, ...nextLines(nextOf(cfg, ref))], err: [] };
  });
}

/** The design doc of a project, when its manifest names one that is in the home. */
function designDoc(cfg: Config, home: string): string[] {
  return cfg.manifestPaths
    .filter(({ block, key }) => block === 'standards' && key === 'design')
    .map(({ value }) => join(cfg.root, value))
    .filter((path) => !relative(home, path).startsWith('..'));
}

/** The flags as the step takes them. A flag of another step, or one that says nothing, is wrong arguments. */
function checkFlags(step: Step, flags: DoneFlags): DoneFlags {
  for (const [flag, owner] of Object.entries(FLAG_OF)) {
    const value = flags[flag as keyof DoneFlags];
    if (value !== undefined && value !== false && owner !== step) {
      throw new UsageError(`--${flag} is for the step ${owner}, not for ${step}`);
    }
  }
  const text = (flag: 'none' | 'by' | 'summary', what: string) => {
    const value = flags[flag]?.replace(/\s+/g, ' ').trim();
    if (value === '') throw new UsageError(`--${flag} takes ${what}`);
    return value;
  };
  const none = text('none', 'the reason the item has no screen');
  const by = text('by', 'the name of who validated the design');
  const summary = text('summary', 'what the review found');

  if (none !== undefined && flags.artifact !== undefined) {
    throw new UsageError(
      '--none and --artifact contradict each other — an item with no screen has no page',
    );
  }
  if (flags.artifact !== undefined && !/^https?:\/\/\S+$/.test(flags.artifact)) {
    throw new UsageError(
      '--artifact takes the address where the design is seen, such as https://…',
    );
  }
  if (by !== undefined && flags.unattended) {
    throw new UsageError(
      '--by and --unattended contradict each other — unattended means nobody validated',
    );
  }
  if (step === 'review' && summary === undefined) {
    throw new UsageError('done review needs --summary "<text>" — what the review found');
  }
  return { none, artifact: flags.artifact, by, unattended: flags.unattended, summary };
}
