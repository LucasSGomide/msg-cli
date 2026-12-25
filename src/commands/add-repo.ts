import { existsSync, statSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';

import { AREAS, UsageError } from '../core/areas';
import { git, mustGit, Refusal } from '../core/git';
import {
  committerEnv,
  findCurrentHome,
  isHome,
  listHomes,
  readCommittingHome,
} from '../core/homes';
import {
  isLocalUnreadable,
  LOCAL_FILE,
  mainRepository,
  projectsOf,
  recordProject,
} from '../core/projects';
import { scaffold } from '../core/scaffold';
import { areasForShape, inferProject } from '../core/shapes';
import { askProjectName, isInteractive } from '../prompts';
import { readVersion } from '../version';

export interface AddRepoFlags {
  readonly name?: string;
  readonly yes?: boolean;
}

export interface AddRepoResult {
  readonly code: 0 | 1;
  readonly out: string[];
  readonly err: string[];
}

export async function addRepo(
  path: string | undefined,
  flags: AddRepoFlags,
): Promise<AddRepoResult> {
  if (path === undefined) throw new UsageError('add-repo needs a path — msg add-repo <path>');

  // Kept outside the try: a commit that fails still reports what was written before it.
  const out: string[] = [];
  try {
    const home = findCurrentHome(process.cwd());
    if (home === undefined) {
      throw new Refusal('error: not inside a home — cd into one of the homes that msg homes lists');
    }
    const identity = readCommittingHome(home);
    const repository = findRepository(resolve(path));
    checkUnregistered(repository, home);
    checkEmail(repository, home, identity.gitEmail);
    const name = await settleName(repository, flags);
    const folder = join(home, name);
    if (existsSync(folder)) {
      throw new Refusal(`error: ${folder} already exists — pick another name with --name <name>`);
    }
    const { shape, auth, signs, skipped } = inferProject(repository);
    const areas = areasForShape(shape, auth);
    if (isLocalUnreadable(home)) {
      throw new Refusal(
        `error: ${join(home, LOCAL_FILE)} cannot be read — fix it or delete it, then run msg add-repo again`,
      );
    }

    const { changes } = scaffold({ root: folder, areas, seed: false, version: readVersion() });
    recordProject(home, name, repository);
    out.push(
      `repository ${repository}`,
      `shape ${shape} (inferred)`,
      `areas ${areas.map((slug) => AREAS[slug].label).join(', ')}`,
      ...(signs.length > 0
        ? signs.map(({ kind, where }) => `sign ${kind}: ${where}`)
        : ['signs none']),
      ...skipped.map((file) => `skipped ${file} — cannot be read`),
      'rule docs empty',
      `created project ${folder}`,
      ...changes.map((change) => `created ${change.path}`),
      `recorded ${repository} in ${LOCAL_FILE}`,
    );

    const message = `chore: add project ${name}`;
    // Named, so that git never finds a repository around a home that is not one itself.
    const env = { GIT_DIR: join(home, '.git'), ...committerEnv(identity) };
    mustGit(home, ['add', '--', name], env);
    mustGit(home, ['commit', '--quiet', '--message', message, '--', name], env);
    out.push(`committed ${message}`, `next: cd ${repository} && msg where`);
    return { code: 0, out, err: [] };
  } catch (error) {
    if (error instanceof Refusal) return { code: 1, out, err: [error.message] };
    throw error;
  }
}

function findRepository(path: string): string {
  const found = statSync(path, { throwIfNoEntry: false });
  if (!found) {
    throw new Refusal(`error: ${path} does not exist — pass the path of a git repository`);
  }
  const repository = mainRepository(found.isDirectory() ? path : dirname(path));
  if (repository === undefined) {
    throw new Refusal(
      `error: ${path} is not in a git working tree — pass the path of a git repository`,
    );
  }
  if (isHome(repository)) {
    throw new Refusal(
      `error: ${repository} is a home, not a code repository — pass the path of the repository to plan`,
    );
  }
  return repository;
}

function checkUnregistered(repository: string, current: string): void {
  // The current home may lie outside the homes folder.
  const [project] = [...listHomes(), current].flatMap((home) => projectsOf(home, repository));
  if (project) {
    throw new Refusal(
      `error: ${repository} is already registered as ${basename(project.home)}/${project.name} — run msg where in it to see its folder`,
    );
  }
}

function checkEmail(repository: string, home: string, homeEmail: string): void {
  const email = git(repository, ['config', 'user.email']).stdout.trim();
  if (email !== homeEmail) {
    throw new Refusal(
      `error: ${repository} commits as ${email || 'no email'}, the home ${basename(home)} commits as ${homeEmail} — register it in a home with that email, or set user.email in the repository`,
    );
  }
}

async function settleName(repository: string, flags: AddRepoFlags): Promise<string> {
  const fallback = basename(repository)
    .toLowerCase()
    .replace(/[^a-z0-9-]/gu, '-');
  const name =
    flags.name ?? (isInteractive() && !flags.yes ? await askProjectName(fallback) : fallback);
  if (!/^[a-z0-9][a-z0-9-]*$/.test(name)) {
    throw new UsageError(
      'a project name is lowercase letters, digits and dashes, starting with a letter or a digit — pass --name <name>',
    );
  }
  return name;
}
