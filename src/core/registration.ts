// What `msg link` and `msg new` share: both add a project to the home they are run in.

import { basename, join, resolve } from 'node:path';

import { UsageError } from './errors';
import { git, mustGit, Refusal } from './git';
import {
  committerEnv,
  findCurrentHome,
  listHomes,
  readCommittingHome,
  type Committer,
} from './homes';
import { isLocalUnreadable, LOCAL_FILE, projectsOf, readLocal, recordProject } from './projects';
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
  const { code, stdout } = git(repository, ['symbolic-ref', '--quiet', '--short', 'HEAD']);
  return code === 0 && stdout.trim() !== '' ? stdout.trim() : undefined;
}

export interface NewProject extends CommittingHome {
  readonly name: string;
  readonly repository: string;
}

/**
 * Writes the project folder, records where the repository is, and commits the
 * folder alone. Each line is added to `out` as its step is done, so a commit
 * that fails still reports what was written before it.
 */
export function addProject(
  { home, identity, name, repository }: NewProject,
  content: ProjectContent,
  out: string[],
): void {
  const folder = join(home, name);
  const { changes } = scaffold(folder, content);
  recordProject(home, name, repository);
  out.push(
    `created project ${folder}`,
    ...changes.map((change) => `created ${change.path}`),
    `recorded ${repository} in ${LOCAL_FILE}`,
  );

  const message = `chore: add project ${name}`;
  // Named, so that git never finds a repository around a home that is not one itself.
  const env = { GIT_DIR: join(home, '.git'), ...committerEnv(identity) };
  mustGit(home, ['add', '--', name], env);
  mustGit(home, ['commit', '--quiet', '--message', message, '--', name], env);
  // Quoted only when it has to be, so the line can be pasted as it is.
  const place = /^[\w@%+=:,./-]+$/.test(repository)
    ? repository
    : `'${repository.replaceAll("'", "'\\''")}'`;
  out.push(`committed ${message}`, `next: cd ${place} && msg status`);
}
