import {
  existsSync,
  readdirSync,
  readFileSync,
  realpathSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';

import { git, Refusal } from './git';
import { findCurrentHome, listHomes } from './homes';

export const LOCAL_FILE = '.msg-local.json';

export interface Local {
  readonly projects?: Record<string, { path?: unknown } | undefined>;
}

export interface Project {
  readonly home: string;
  readonly name: string;
  readonly folder: string;
}

/** A file that is absent or cannot be parsed records nothing. */
export function readLocal(home: string): Local | null {
  try {
    return JSON.parse(readFileSync(join(home, LOCAL_FILE), 'utf8')) as Local | null;
  } catch {
    return null;
  }
}

export function isLocalUnreadable(home: string): boolean {
  return existsSync(join(home, LOCAL_FILE)) && readLocal(home) === null;
}

export function recordProject(home: string, name: string, path: string): void {
  const local = readLocal(home);
  const recorded = { ...local, projects: { ...local?.projects, [name]: { path } } };
  writeFileSync(join(home, LOCAL_FILE), `${JSON.stringify(recorded, null, 2)}\n`);
}

/** The repository `dir` belongs to: for a linked worktree, the one it was made from. */
export function mainRepository(dir: string): string | undefined {
  const [inWorkTree, commonDir] = git(dir, [
    'rev-parse',
    '--is-inside-work-tree',
    '--path-format=absolute',
    '--git-common-dir',
  ]).stdout.split('\n');
  if (inWorkTree !== 'true' || !commonDir) return undefined;

  if (basename(commonDir) === '.git') return realpathSync(dirname(commonDir));
  const topLevel = git(dir, ['rev-parse', '--show-toplevel']).stdout.replace(/\n$/, '');
  return realpathSync(topLevel);
}

/** Calls `use` with the project that `root` belongs to; a refusal is the result instead. */
export function withProject<T>(
  root: string,
  use: (project: Project) => T,
): T | { code: 1; out: string[]; err: string[]; kind?: Refusal['kind'] } {
  try {
    const start = resolve(root);
    if (!statSync(start, { throwIfNoEntry: false })?.isDirectory()) {
      throw new Refusal(`error: ${start} does not exist — pass --root an existing folder`);
    }
    return use(findCurrentProject(start));
  } catch (error) {
    if (error instanceof Refusal) {
      return { code: 1, out: [...error.details], err: [error.message], kind: error.kind };
    }
    throw error;
  }
}

export function findCurrentProject(start: string): Project {
  const home = findCurrentHome(start);
  return home === undefined ? findRegisteredProject(start) : findProjectInHome(home, start);
}

function findProjectInHome(home: string, start: string): Project {
  const [name] = relative(home, resolve(start)).split(sep);
  if (!name || !holdsProject(join(home, name))) {
    throw new Refusal(
      `error: ${start} is not inside a project of the home ${home} — cd into one of its project folders, start a project with msg new <path>, or register a repository with msg link <path>`,
    );
  }
  return { home, name, folder: join(home, name) };
}

function findRegisteredProject(start: string): Project {
  const repository = mainRepository(start);
  if (repository === undefined) {
    throw new Refusal(
      `error: ${start} is not in a git repository — cd into a registered repository, or into a project folder of a home`,
      'unknown-folder',
    );
  }

  const [project, ...others] = listHomes().flatMap((home) => projectsOf(home, repository));
  if (project === undefined) {
    throw new Refusal(
      `error: ${repository} is not registered in a home — cd into a home and run msg link ${repository}`,
      'unknown-folder',
    );
  }
  if (others.length > 0) {
    const names = [project, ...others].map(({ home, name }) => `${basename(home)}/${name}`);
    throw new Refusal(
      `error: ${repository} is registered in two homes, as ${names.join(' and ')} — remove it from the .msg-local.json of one`,
    );
  }
  if (!holdsProject(project.folder)) {
    throw new Refusal(
      `error: ${project.folder} holds no project.yml — restore the folder, or remove ${project.name} from ${join(project.home, LOCAL_FILE)}`,
    );
  }
  return project;
}

export function projectsOf(home: string, repository: string): Project[] {
  return Object.entries(readLocal(home)?.projects ?? {})
    .filter(([, entry]) => {
      const path = entry?.path;
      return typeof path === 'string' && existsSync(path) && realpathSync(path) === repository;
    })
    .map(([name]) => ({ home, name, folder: resolve(home, name) }));
}

export function listProjects(home: string): string[] {
  return readdirSync(home)
    .filter((name) => holdsProject(join(home, name)))
    .sort();
}

function holdsProject(folder: string): boolean {
  return existsSync(join(folder, 'project.yml'));
}
