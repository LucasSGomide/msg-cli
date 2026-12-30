// What `msg link` and `msg new` share: both add a project to the home they are run in.

import { readFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

import { NO_CHECKS_YET, readBuildConfig } from './build-config';
import { UsageError } from './errors';
import { git, mustGit, Refusal } from './git';
import { originWarning } from './github';
import {
  committerEnv,
  findCurrentHome,
  listHomes,
  readCommittingHome,
  type Committer,
} from './homes';
import { MANIFEST, readTarget } from './manifest';
import { isLocalUnreadable, LOCAL_FILE, projectsOf, readLocal, recordProject } from './projects';
import { quoted } from './run';
import { scaffold, type ProjectContent } from './scaffold';

export interface CommittingHome {
  readonly home: string;
  readonly identity: Committer;
}

/** The home the command is run in, and who commits there. */
export function findCommittingHome(): CommittingHome {
  const home = findCurrentHome(process.cwd());
  if (home === undefined) {
    throw new Refusal('error: not inside a home — cd into one of the homes that msg homes lists');
  }
  return { home, identity: readCommittingHome(home) };
}

export function checkUnregistered(repository: string, current: string): void {
  // The current home may lie outside the homes folder.
  const [project] = [...listHomes(), current].flatMap((home) => projectsOf(home, repository));
  if (project) {
    throw new Refusal(
      `error: ${repository} is already registered as ${basename(project.home)}/${project.name} — run msg where in it to see its folder`,
    );
  }
}

/** A record outlives its repository: a folder made again at that path would be that project's. */
export function checkUnrecorded(path: string, current: string): void {
  for (const home of new Set([...listHomes(), current])) {
    for (const [name, entry] of Object.entries(readLocal(home)?.projects ?? {})) {
      if (typeof entry?.path === 'string' && resolve(entry.path) === path) {
        throw new Refusal(
          `error: ${path} is gone and is still recorded as the repository of ${basename(home)}/${name} — remove ${name} from ${join(home, LOCAL_FILE)}, or pass another path`,
        );
      }
    }
  }
}

export function checkEmail(repository: string, home: string, homeEmail: string): void {
  const email = git(repository, ['config', 'user.email']).stdout.trim();
  if (email !== homeEmail) {
    throw new Refusal(
      `error: ${repository} commits as ${email || 'no email'}, the home ${basename(home)} commits as ${homeEmail} — register it in a home with that email, or set user.email in the repository`,
    );
  }
}

/** The name a project takes from the folder of its repository. */
export function nameFromFolder(folder: string): string {
  return basename(folder)
    .toLowerCase()
    .replace(/[^a-z0-9-]/gu, '-');
}

export function checkName(name: string): string {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(name)) {
    throw new UsageError(
      'a project name is lowercase letters, digits and dashes, starting with a letter or a digit — pass --name <name>',
    );
  }
  return name;
}

export function checkLocalReadable(home: string, command: 'link' | 'new'): void {
  if (isLocalUnreadable(home)) {
    throw new Refusal(
      `error: ${join(home, LOCAL_FILE)} cannot be read — fix it or delete it, then run msg ${command} again`,
    );
  }
}

export function hasCommit(repository: string): boolean {
  return git(repository, ['rev-parse', '--verify', '--quiet', 'HEAD']).code === 0;
}

/** The branch that is checked out, which may have no commit yet. */
export function currentBranch(repository: string): string | undefined {
  // The full name: the short one is `heads/main` in a repository with a tag named main too.
  const heads = 'refs/heads/';
  const ref = git(repository, ['symbolic-ref', '--quiet', 'HEAD']).stdout.trim();
  return ref.startsWith(heads) && ref.length > heads.length ? ref.slice(heads.length) : undefined;
}

/**
 * The branch the work of a project lands on: what its manifest names, else the
 * branch the remote of its repository calls its own, else `main`.
 */
export function targetBranch(folder: string, repository: string): string {
  const named = readTarget(readFileSync(join(folder, MANIFEST), 'utf8'));
  if (named !== undefined) return named;
  const remotes = 'refs/remotes/origin/';
  const head = git(repository, ['symbolic-ref', '--quiet', `${remotes}HEAD`]).stdout.trim();
  return head.startsWith(remotes) && head.length > remotes.length
    ? head.slice(remotes.length)
    : 'main';
}

export interface NewProject extends CommittingHome {
  readonly name: string;
  readonly repository: string;
}

/** What a start adds to a project folder once its files are written. */
export interface Seeded {
  /** The files it wrote, as the project folder names them. */
  readonly created: readonly string[];
  /** What to say about them once the folder is committed. */
  readonly lines: readonly string[];
}

/**
 * Writes the project folder, records where the repository is, and commits the
 * folder alone. Each line is added to `out` as its step is done, so a commit
 * that fails still reports what was written before it. What `seed` writes into
 * the folder goes into that same commit.
 */
export function addProject(
  { home, identity, name, repository }: NewProject,
  content: ProjectContent,
  out: string[],
  seed?: (folder: string) => Seeded,
): void {
  const folder = join(home, name);
  const { changes } = scaffold(folder, content);
  out.push(`created project ${folder}`, ...changes.map((change) => `created ${change.path}`));
  const seeded = seed?.(folder);
  out.push(...(seeded?.created ?? []).map((path) => `created ${path}`));
  recordProject(home, name, repository);
  out.push(`recorded ${repository} in ${LOCAL_FILE}`);

  const message = `chore: add project ${name}`;
  // Named, so that git never finds a repository around a home that is not one itself.
  const env = { GIT_DIR: join(home, '.git'), ...committerEnv(identity) };
  mustGit(home, ['add', '--', name], env);
  mustGit(home, ['commit', '--quiet', '--message', message, '--', name], env);
  const warning = originWarning(home, repository);
  out.push(
    `committed ${message}`,
    ...(seeded?.lines ?? []),
    // msg build refuses a project that names no check: better said now than at the first build.
    ...(readBuildConfig(content.manifest).checks.length === 0 ? [NO_CHECKS_YET] : []),
    ...(warning === undefined ? [] : [`warning: ${warning}`]),
    `next: cd ${quoted(repository)} && msg status`,
  );
}
