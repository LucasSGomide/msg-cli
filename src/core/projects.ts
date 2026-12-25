import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';

import { git, Refusal } from './git';
import { findCurrentHome, listHomes } from './homes';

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
    return JSON.parse(readFileSync(join(home, '.msg-local.json'), 'utf8')) as Local | null;
  } catch {
    return null;
  }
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

export function findCurrentProject(start: string): Project {
  const home = findCurrentHome(start);
  return home === undefined ? findRegisteredProject(start) : findProjectInHome(home, start);
}

function findProjectInHome(home: string, start: string): Project {
  const [name] = relative(home, resolve(start)).split(sep);
  if (!name || !holdsProject(join(home, name))) {
    throw new Refusal(
      `error: ${start} is not inside a project of the home ${home} — cd into one of its project folders, or register a repository with msg add-repo <path>`,
    );
  }
  return { home, name, folder: join(home, name) };
}

function findRegisteredProject(start: string): Project {
  const repository = mainRepository(start);
  if (repository === undefined) {
    throw new Refusal(
      `error: ${start} is not in a git repository — cd into a registered repository, or into a project folder of a home`,
    );
  }

  const [project, ...others] = listHomes().flatMap((home) => projectsOf(home, repository));
  if (project === undefined) {
    throw new Refusal(
      `error: ${repository} is not registered in a home — cd into a home and run msg add-repo ${repository}`,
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
      `error: ${project.folder} holds no project.yml — restore the folder, or remove ${project.name} from ${join(project.home, '.msg-local.json')}`,
    );
  }
  return project;
}

function projectsOf(home: string, repository: string): Project[] {
  return Object.entries(readLocal(home)?.projects ?? {})
    .filter(([, entry]) => {
      const path = entry?.path;
      return typeof path === 'string' && existsSync(path) && realpathSync(path) === repository;
    })
    .map(([name]) => ({ home, name, folder: resolve(home, name) }));
}

function holdsProject(folder: string): boolean {
  return existsSync(join(folder, 'project.yml'));
}
