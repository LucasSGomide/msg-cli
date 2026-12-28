// Whether what a build made has reached the target branch. Nothing records it: msg
// reads it from the commits of the code repository each time it is asked.
//
// A commit is looked for as itself, and by what it says of itself. A merge keeps
// the first. A rebase and a squash make another commit, and most keep the second.

import { existsSync } from 'node:fs';
import { basename, dirname } from 'node:path';

import type { Config } from './item';
import { mainRepository, readLocal } from './projects';
import { targetBranch } from './registration';
import type { Build, ItemState } from './state';
import { runGit } from './tree';

/** The line that names a task in its commit. */
export const taskTrailer = (item: string, task: string) => `Task: ${item}/${task}`;
/** The first line of the commit of a clean-up. */
export const cleanupSubject = (item: string) => `refactor: remove what item ${item} does not need`;

/**
 * Every commit the refs hold and `base` does not, by its hash, and each line of
 * their messages. A squash lists the messages it is made of: git indents them, and
 * a host may start each with `* `. Empty when git does not know a ref or `base`.
 */
export function saidSince(
  repo: string,
  base: string,
  refs: readonly string[],
): ReadonlySet<string> {
  const { code, out } = runGit(repo, ['log', '--format=%H%n%B', ...refs, `^${base}`, '--']);
  if (code !== 0) return new Set();
  const lines = out.toString().split('\n');
  return new Set(lines.map((line) => line.trim().replace(/^\* /, '')));
}

/** The first accepted task of a build whose commit is not among them. */
export function missingTask(
  said: ReadonlySet<string>,
  item: string,
  { tasks }: Pick<Build, 'tasks'>,
): string | undefined {
  return Object.keys(tasks).find((task) => {
    const { status, commit } = tasks[task]!;
    const held = (commit !== undefined && said.has(commit)) || said.has(taskTrailer(item, task));
    return status === 'accepted' && !held;
  });
}

/** Whether every commit of a build is among them: the one of each task, and the clean-up's. */
export function holdsBuild(said: ReadonlySet<string>, item: string, build: Build): boolean {
  const cleanup = build.cleanup?.commit;
  return (
    missingTask(said, item, build) === undefined &&
    (cleanup === undefined || said.has(cleanup) || said.has(cleanupSubject(item)))
  );
}

/** Whether the branch of a build, as this repository has it, holds all that was built on it. */
export function branchHolds(repo: string, item: string, build: Build): boolean {
  return holdsBuild(saidSince(repo, build.base, [`refs/heads/${build.branch}`]), item, build);
}

/** Whether a repository has a branch, its own or one it knows from a remote. */
export function hasBranch(repo: string, branch: string): boolean {
  const places = [`refs/heads/${branch}`, `refs/remotes/*/${branch}`];
  return runGit(repo, ['for-each-ref', '--format=%(refname)', ...places]).out.length > 0;
}

/** The branch the work of a project lands on, and whether it holds what an item built. */
export interface Landing {
  readonly target: string;
  readonly holds: boolean;
}

/**
 * Whether the refs reach each commit of a build as msg made it. Git tells without
 * reading a message, which in a long history is far quicker.
 */
function reached(repo: string, { tasks, cleanup }: Build, refs: readonly string[]): boolean {
  const accepted = Object.values(tasks).filter(({ status }) => status === 'accepted');
  const commits = [...accepted, ...(cleanup?.commit === undefined ? [] : [cleanup])].map(
    ({ commit }) => commit ?? '',
  );
  const { code, out } = runGit(repo, ['rev-list', '--max-count=1', ...commits, '--not', ...refs]);
  return code === 0 && out.length === 0;
}

/** Whether the target branch holds a build: the local one, or the one of the remote as last fetched. */
export function landingOf(
  repo: string,
  target: string,
  { item, build }: ItemState,
): Landing | undefined {
  if (build?.done === undefined) return undefined;
  const places = [`refs/heads/${target}`, `refs/remotes/origin/${target}`];
  const listed = runGit(repo, ['for-each-ref', '--format=%(refname)', ...places]).out.toString();
  const refs = listed.split('\n').filter(Boolean);
  const holds =
    reached(repo, build, refs) || holdsBuild(saidSince(repo, build.base, refs), item, build);
  return { target, holds };
}

/**
 * Reads where the items of a project have landed. It looks for the code repository
 * once, and only when an item with a finished build asks. Undefined for a build
 * that is not finished, and for every item when the repository is not on this
 * machine: then nobody can tell.
 */
export function landingsIn(cfg: Config): (state: ItemState) => Landing | undefined {
  let place: { repo: string; target: string } | null | undefined;
  return (state) => {
    if (state.build?.done === undefined) return undefined;
    if (place === undefined) {
      const repo = repositoryOf(cfg.root);
      place = repo === undefined ? null : { repo, target: targetBranch(cfg.root, repo) };
    }
    return place === null ? undefined : landingOf(place.repo, place.target, state);
  };
}

/** The code repository of a project, from its folder in the home, when it is on this machine. */
function repositoryOf(folder: string): string | undefined {
  const path = readLocal(dirname(folder))?.projects?.[basename(folder)]?.path;
  return typeof path === 'string' && existsSync(path) ? mainRepository(path) : undefined;
}
