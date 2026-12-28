import { standOf, waitingFixes } from '../core/build';
import { aloneIn } from '../core/build-lock';
import {
  dueAction,
  openBuild,
  placeOf,
  refuseChanges,
  repositoryOf,
  type BuildRun,
} from '../core/build-machine';
import { UsageError } from '../core/errors';
import { taskProblems } from '../core/gates';
import { Refusal } from '../core/git';
import { readCommittingHome } from '../core/homes';
import { addTask, findItem, readItemOf, readTasks, type Config, type ItemRef } from '../core/item';
import { hasBranch, landingOf } from '../core/landing';
import {
  checkReadable,
  inProject,
  notReady,
  numberOf,
  oneOf,
  syncAndCommit,
  titleOf,
  type Outcome,
} from '../core/planning';
import type { Project } from '../core/projects';
import { targetBranch } from '../core/registration';
import { readState, writeState, type Build, type ItemState } from '../core/state';
import { DEFAULT_TIER, TIERS } from '../core/tiers';
import { checkout } from '../core/tree';

export interface FixFlags {
  readonly tier?: string;
}

const HOW = 'msg fix new <NN> "<title>", then msg fix ready <NN>';

/**
 * `msg fix`: repairs an item that was built and has not shipped. A fix is one task
 * more of that item, on its branch. `new` opens it, for the session to fill in, and
 * `ready` hands it to the build.
 */
export function fix(root: string, args: readonly string[], flags: FixFlags): Outcome {
  const [action, item, given, ...more] = args;
  if (action !== 'new' && action !== 'ready') {
    throw new UsageError(`fix takes the action new or ready — ${HOW}`);
  }
  if (item === undefined)
    throw new UsageError(`fix ${action} needs the number of an item — ${HOW}`);
  const number = numberOf('an item', item);
  if (action === 'ready') {
    if (given !== undefined) throw new UsageError(`fix ready takes one item — ${HOW}`);
    return inProject(root, (project, cfg) => ready(project, cfg, number));
  }

  if (given === undefined) throw new UsageError(`fix new needs a title — ${HOW}`);
  if (more.length > 0) {
    throw new UsageError('fix new takes one title — put a title that holds a space in quotes');
  }
  const title = titleOf('a fix', given);
  const tier = oneOf('tier', flags.tier, TIERS) ?? DEFAULT_TIER;
  return inProject(root, (project, cfg) => open(project, cfg, number, { title, tier }));
}

/** The state of an item whose build has started. Any other has nothing to repair yet. */
function builtState({ number, folder }: ItemRef): ItemState & { readonly build: Build } {
  const state = readState(folder);
  if (state?.build === undefined) {
    throw new Refusal(
      `error: item ${number} has no build yet — a fix repairs something that was built`,
    );
  }
  return { ...state, build: state.build };
}

function open(
  project: Project,
  cfg: Config,
  number: string,
  task: { readonly title: string; readonly tier: string },
): Outcome {
  const ref = findItem(cfg, number);
  const state = builtState(ref);
  const { branch } = state.build;
  const repo = repositoryOf(project);
  const landing = landingOf(repo, targetBranch(project.folder, repo), state);
  if (state.shipped !== undefined || landing?.holds) {
    throw new Refusal(
      `error: item ${ref.number} has shipped — repair it with msg hotfix new "<title>"`,
    );
  }
  if (!hasBranch(repo, branch)) {
    throw new Refusal(
      `error: the branch ${branch} is gone — if item ${ref.number} has shipped, repair it with msg hotfix new "<title>"`,
    );
  }

  const doc = readItemOf(cfg, ref);
  // A session that ended early left one that is not filled in: a second would wait behind it.
  const tasks = readTasks(ref.tasks, cfg.rel);
  const folder = { file: cfg.rel(ref.tasks), tasks, planning: true };
  const left = waitingFixes(state, tasks).find((one) => taskProblems(doc, folder, one).length > 0);
  if (left !== undefined) {
    throw new Refusal(
      `error: item ${ref.number} already has a fix that is not filled in — fill in ${left.path}, or delete it when it is not needed, then run msg fix ready ${ref.number}`,
    );
  }

  const path = addTask(ref, doc.title, { ...task, kind: 'fix' });
  return { code: 0, out: [path, `fill it in, then: msg fix ready ${ref.number}`], err: [] };
}

/**
 * Checks the fixes no build has started, commits them in the home with the build
 * open again, and goes on as `msg build NN`, on the branch of the item.
 */
function ready(project: Project, cfg: Config, number: string): Outcome {
  const repo = repositoryOf(project);
  return aloneIn(repo, () => {
    const ref = findItem(cfg, number);
    const state = builtState(ref);
    // Both before anything is written: a home that cannot commit, docs that cannot be read.
    const identity = readCommittingHome(project.home);
    checkReadable(cfg);

    const doc = readItemOf(cfg, ref);
    const tasks = readTasks(ref.tasks, cfg.rel);
    const fixes = waitingFixes(state, tasks);
    if (fixes.length === 0) {
      throw new Refusal(
        `error: item ${ref.number} has no fix that waits to start — open one with msg fix new ${ref.number} "<title>"`,
      );
    }
    const folder = { file: cfg.rel(ref.tasks), tasks, planning: true };
    const problems = fixes.flatMap((task) => taskProblems(doc, folder, task));
    if (problems.length > 0) {
      throw notReady(`the fix of item ${ref.number} is not ready`, problems);
    }

    // The change of a task that is being built is no reason to wait. Any other change is.
    const stand = standOf(state.build, tasks);
    const building = stand.at === 'task' && stand.record.status !== 'pending';
    if (!building) refuseChanges(repo, 'a fix');

    const from = placeOf(repo);
    const which = fixes.map((task) => task.number).join(', ');
    let run: BuildRun;
    try {
      // Before the commit: only the build knows whether it can go on.
      run = openBuild(project, cfg, number, false);
      syncAndCommit(project, cfg, ref, `docs: item ${ref.number}, fix ${which} opened`, identity);
    } catch (error) {
      // A build that had ended was opened again. One that had not is as it was.
      if (state.build.done !== undefined) writeState(ref.folder, state);
      checkout(repo, from);
      throw error;
    }
    return { code: 0, out: [...dueAction(run).lines], err: [] };
  });
}
