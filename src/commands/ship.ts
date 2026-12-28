import { lstatSync } from 'node:fs';
import { join } from 'node:path';

import { ended, standOf, waitingFixes } from '../core/build';
import { aloneIn } from '../core/build-lock';
import { placeOf, refuseChanges, repositoryOf } from '../core/build-machine';
import { now } from '../core/clock';
import { UsageError } from '../core/errors';
import { Refusal } from '../core/git';
import { readCommittingHome } from '../core/homes';
import { findItem, type TaskDoc } from '../core/item';
import { branchHolds, hasBranch, landingOf } from '../core/landing';
import { checkReadable, inProject, numberOf, syncAndCommit, type Outcome } from '../core/planning';
import { targetBranch } from '../core/registration';
import { readState, writeState, type ItemState } from '../core/state';
import { checkout, headOf, runGit } from '../core/tree';
import { nextLines, nextOf, nextStep, readFacts } from '../core/workflow';

export interface ShipFlags {
  /** Record it though msg does not see it in the target branch. */
  readonly anyway?: boolean;
  /** Merge the branch of a hotfix into the target branch first. */
  readonly merge?: boolean;
}

/**
 * `msg ship <NN>`: records that an item has shipped, once the target branch holds
 * what its build made. With `--merge` msg brings the branch of a hotfix there
 * itself. It never pushes.
 */
export function ship(root: string, args: readonly string[], flags: ShipFlags): Outcome {
  const [item, ...more] = args;
  if (item === undefined || more.length > 0) {
    throw new UsageError('ship takes one item — msg ship <NN> [--anyway | --merge]');
  }
  const number = numberOf('an item', item);
  if (flags.anyway && flags.merge) throw new UsageError('--anyway cannot be used with --merge');

  return inProject(root, (project, cfg) => {
    const repo = repositoryOf(project);
    return aloneIn(repo, () => {
      const ref = findItem(cfg, number);
      const { tasks = [], ...facts } = readFacts(cfg, ref);
      const found = readState(ref.folder);
      const state = flags.anyway ? closed(repo, found, tasks) : found;
      if (state?.build?.done === undefined || nextStep(state, { ...facts, tasks }).step !== null) {
        throw notBuilt(number, state, tasks);
      }
      const { branch } = state.build;
      const target = targetBranch(project.folder, repo);
      const landed = landingOf(repo, target, state)?.holds;
      // One that was recorded with --anyway may still have to be merged.
      if (state.shipped !== undefined && (landed || !flags.merge)) {
        return { code: 0, out: nextLines(nextOf(cfg, ref)), err: [] };
      }
      // Both before anything is written: a home that cannot commit, docs that cannot be read.
      const identity = readCommittingHome(project.home);
      checkReadable(cfg);

      const merged: string[] = [];
      if (!flags.anyway && !landed) {
        if (!flags.merge) {
          throw new Refusal(
            `error: ${branch} has not reached ${target} — merge it first, or record it anyway with --anyway (a squash merge may leave no trace msg can see)`,
          );
        }
        if (state.kind !== 'hotfix') {
          throw new Refusal(
            `error: item ${ref.number} is no hotfix, and --merge is for a hotfix only — merge ${branch} into ${target} yourself, then run msg ship ${ref.number}`,
          );
        }
        if (!branchHolds(repo, ref.number, state.build)) {
          throw new Refusal(
            `error: the branch ${branch} of ${repo} does not hold all that the build of item ${ref.number} made — bring the branch up to date, then run this again`,
          );
        }
        const commit = merge(repo, branch, target);
        merged.push(`merged ${branch} into ${target} · commit ${commit.slice(0, 7)} · not pushed`);
      }

      writeState(ref.folder, { ...state, shipped: { done: now() } });
      try {
        syncAndCommit(project, cfg, ref, `docs: item ${ref.number}, shipped`, identity);
      } catch (error) {
        writeState(ref.folder, found!);
        // The merge stands, and the person must know.
        if (error instanceof Refusal) throw new Refusal(error.message, undefined, merged);
        throw error;
      }
      return {
        code: 0,
        out: [...merged, 'recorded shipped', ...nextLines(nextOf(cfg, ref))],
        err: [],
      };
    });
  });
}

/** Why an item cannot ship yet: its build has not ended, or a fix was opened after it. */
function notBuilt(item: string, state: ItemState | undefined, tasks: readonly TaskDoc[]): Refusal {
  const [fix] = state?.build === undefined ? [] : waitingFixes(state, tasks);
  return new Refusal(
    fix === undefined
      ? `error: item ${item} is not built, so it cannot ship yet — msg next ${item} says what is due`
      : `error: item ${item} has a fix that is not built, so it cannot ship yet — build it with msg fix ready ${item}, or delete ${fix.path} when it is not needed`,
  );
}

/**
 * The state with its build ended, when every task is accepted and the branch is
 * gone: no msg build can end it then, and the item would stay open for good. Any
 * other state is as it was.
 */
function closed(
  repo: string,
  state: ItemState | undefined,
  tasks: readonly TaskDoc[],
): ItemState | undefined {
  if (state?.build === undefined || state.build.done !== undefined) return state;
  const { at } = standOf(state.build, tasks);
  const built = at === 'done' || at === 'cleanup';
  return built && !hasBranch(repo, state.build.branch) ? ended(state, now()) : state;
}

/**
 * Merges a branch into the target branch with a commit of its own, and leaves the
 * repository on the target branch. Returns that commit. When git does not make it,
 * the merge is undone, the repository goes back to where it was, and it is a refusal.
 */
function merge(repo: string, branch: string, target: string): string {
  refuseChanges(repo, 'a merge');
  const from = placeOf(repo);
  const goBack = (what: string, why: string) => {
    checkout(repo, from);
    return new Refusal(`error: ${what}, and nothing was changed — ${why}`);
  };
  const byHand = 'merge it by hand, then run this again to record it';

  const went = checkout(repo, '--no-guess', target, '--');
  if (went.code !== 0) {
    throw goBack(
      `${repo} could not go to the branch ${target}`,
      `git says: ${went.said} — ${byHand}`,
    );
  }
  // By its full name: a tag may have the short one.
  const source = `refs/heads/${branch}`;
  const failed = `${branch} could not be merged into ${target}`;
  const mine = overwritten(repo, source);
  if (mine !== undefined) {
    throw goBack(
      failed,
      `git ignores ${join(repo, mine)}, and the merge would overwrite it: move it away, then run this again`,
    );
  }
  // Said in full, so that no setting of git stops the merge before its commit.
  const how = ['--no-ff', '--commit', '--no-squash'];
  const message = `Merge branch '${branch}' into ${target}`;
  const { code, all, said } = runGit(repo, ['merge', ...how, '--message', message, source]);
  if (code === 0) return headOf(repo);
  runGit(repo, ['merge', '--abort']);
  const conflicts = all.split('\n').filter((line) => line.startsWith('CONFLICT'));
  throw goBack(failed, `git says: ${conflicts.join(' · ') || said} — ${byHand}`);
}

/**
 * What of the person a merge of `source` would write over: a file, or a folder, that
 * is where a new one of `source` goes and that git does not hold. The tree is clean,
 * so git ignores it, and a merge overwrites such a file without a word.
 */
function overwritten(repo: string, source: string): string | undefined {
  const added = ['diff', '--name-only', '--no-renames', '--diff-filter=A', '-z', 'HEAD', source];
  const paths = runGit(repo, added).out.toString().split('\0').filter(Boolean);
  const env = { GIT_LITERAL_PATHSPECS: '1' };
  return paths
    .map((path) => inTheWay(repo, path))
    .find(
      (path) =>
        path !== undefined &&
        runGit(repo, ['ls-files', '--error-unmatch', '--', path], { env }).code !== 0,
    );
}

/** What is already at a path, or a file where one of its folders goes. */
function inTheWay(repo: string, path: string): string | undefined {
  const parts = path.split('/');
  for (let count = 1; count <= parts.length; count += 1) {
    const place = parts.slice(0, count).join('/');
    const stat = lstatSync(join(repo, place), { throwIfNoEntry: false });
    if (stat === undefined) return undefined;
    if (!stat.isDirectory()) return place;
  }
  return path;
}
