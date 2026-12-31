import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { readBuildConfig } from '../core/build-config';
import { aloneIn } from '../core/build-lock';
import { dueAction, openBuild, refuseChanges, repositoryOf } from '../core/build-machine';
import { now } from '../core/clock';
import { UsageError } from '../core/errors';
import { hotfixGate } from '../core/gates';
import { Refusal } from '../core/git';
import { readCommittingHome } from '../core/homes';
import {
  addTask,
  findItem,
  newHotfixDoc,
  newItemRef,
  readItemOf,
  readTasks,
  type Config,
} from '../core/item';
import { MANIFEST } from '../core/manifest';
import {
  checkReadable,
  inProject,
  notReady,
  numberOf,
  syncAndCommit,
  titleOf,
  type Outcome,
} from '../core/planning';
import type { Project } from '../core/projects';
import { targetBranch } from '../core/registration';
import { newState, readState, writeState } from '../core/state';
import { DEFAULT_TIER } from '../core/tiers';
import { runGit } from '../core/tree';

const HOW = 'msg hotfix new "<title>", then msg hotfix ready <NN>';

/**
 * `msg hotfix`: repairs what has shipped. A hotfix is an item of its own with one
 * task, built on a branch from the target branch, and never planned. `new` opens
 * it, for the session to fill in, and `ready` starts its build.
 */
export function hotfix(root: string, args: readonly string[]): Outcome {
  const [action, given, ...more] = args;
  if (action !== 'new' && action !== 'ready') {
    throw new UsageError(`hotfix takes the action new or ready — ${HOW}`);
  }
  if (action === 'ready') {
    if (given === undefined || more.length > 0) {
      throw new UsageError(`hotfix ready takes one item — ${HOW}`);
    }
    const number = numberOf('an item', given);
    return inProject(root, (project, cfg) => ready(project, cfg, number));
  }
  if (given === undefined) throw new UsageError(`hotfix new needs a title — ${HOW}`);
  if (more.length > 0) {
    throw new UsageError('hotfix new takes one title — put a title that holds a space in quotes');
  }
  const title = titleOf('a hotfix', given);
  return inProject(root, (project, cfg) => open(project, cfg, title));
}

/** A hotfix shows its test fail, then every check pass. Better said now than once it is written. */
function refuseWithoutCommands(project: Project): void {
  const config = readBuildConfig(readFileSync(join(project.folder, MANIFEST), 'utf8'));
  const [unreadable] = config.problems;
  if (unreadable !== undefined) throw new Refusal(`error: ${unreadable}`);
  if (config.test === undefined) {
    throw new Refusal(
      'error: project.yml has no build.test — a hotfix must show its test fail before the fix: set build.test to the command that runs test files',
    );
  }
  if (config.checks.length === 0) {
    throw new Refusal(
      'error: project.yml has no build.checks — name the commands that must pass before a hotfix is accepted',
    );
  }
}

function open(project: Project, cfg: Config, title: string): Outcome {
  refuseWithoutCommands(project);
  refuseChanges(repositoryOf(project), 'a hotfix');
  // Both before anything is written: a home that cannot commit, docs that cannot be read.
  const identity = readCommittingHome(project.home);
  checkReadable(cfg);

  const ref = newItemRef(cfg, title);
  // What was not there before, so that a refusal can take back exactly that.
  const made = [ref.folder, ref.tasks].map(
    (folder) => mkdirSync(folder, { recursive: true }) ?? folder,
  );
  try {
    writeFileSync(ref.doc, newHotfixDoc(ref.number, title));
    writeState(ref.folder, newState(ref.number, 'hotfix', now()));
    const task = addTask(ref, { title, tier: DEFAULT_TIER, kind: 'fix' });
    syncAndCommit(project, cfg, ref, `docs: open hotfix ${ref.number}, ${title}`, identity);
    const then = `fill them in, then: msg hotfix ready ${ref.number}`;
    return { code: 0, out: [ref.doc, task, then], err: [] };
  } catch (error) {
    // A refusal leaves no item: a second try would open a second one.
    for (const folder of made) rmSync(folder, { recursive: true, force: true });
    throw error;
  }
}

/** Checks the document and the task, records the problem, and goes on as `msg build NN`. */
function ready(project: Project, cfg: Config, number: string): Outcome {
  const repo = repositoryOf(project);
  return aloneIn(repo, () => {
    const ref = findItem(cfg, number);
    const state = readState(ref.folder);
    if (state?.kind !== 'hotfix') {
      throw new Refusal(
        `error: item ${ref.number} is no hotfix — open one with msg hotfix new "<title>"`,
      );
    }
    if (state.build !== undefined) {
      throw new Refusal(
        `error: the build of hotfix ${ref.number} has started — msg next ${ref.number} says what is due`,
      );
    }
    refuseWithoutCommands(project);
    const identity = readCommittingHome(project.home);
    checkReadable(cfg);

    const tasks = readTasks(ref.tasks, cfg.rel);
    const folder = { file: cfg.rel(ref.tasks), tasks, planning: true };
    const problems = hotfixGate(readItemOf(cfg, ref), folder);
    if (problems.length > 0) throw notReady(`hotfix ${ref.number} is not ready`, problems);
    refuseChanges(repo, 'a hotfix');
    const target = targetBranch(project.folder, repo);
    if (runGit(repo, ['rev-parse', '--verify', '--quiet', `${target}^{commit}`]).code !== 0) {
      throw new Refusal(
        `error: ${repo} has no branch ${target}, which a hotfix starts from — get it with git fetch and git checkout, or correct target in ${MANIFEST}`,
      );
    }

    // Recorded once: a second try after a branch that could not start commits nothing new.
    const problem = state.steps.problem ?? { done: now() };
    writeState(ref.folder, { ...state, steps: { ...state.steps, problem } });
    try {
      syncAndCommit(project, cfg, ref, `docs: item ${ref.number}, problem done`, identity);
    } catch (error) {
      writeState(ref.folder, state);
      throw error;
    }
    const due = dueAction(openBuild(project, cfg, number, true));
    return { code: 0, out: [...due.lines], err: [] };
  });
}
