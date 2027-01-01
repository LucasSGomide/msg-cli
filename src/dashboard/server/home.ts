import { existsSync, readdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadConfig } from '../../../templates/scripts/roadmap-sync.mjs';
import { homesDir, listHomes, readHome } from '../../core/homes';
import { listRunDocs, nextStep, type RunKind } from '../../core/run-state';
import { openItems } from '../../core/workflow';
import type { Account, Failure, HomeAnswer, OpenRunnable, Project, Wanted } from '../shared/home';
import { listDocs } from './docs';
import type { FetchHome, ReadGit } from './git';

export interface HomeReaderOptions {
  /** The version of the msg that reads. */
  version: string;
  now: () => Date;
  git: ReadGit;
  fetch: FetchHome;
}

function fromUserFolder(folder: string): string {
  const user = os.homedir();
  return folder.startsWith(user + path.sep) ? `~${folder.slice(user.length)}` : folder;
}

/** A folder with `docs/` and no `project.yml` is a project too, one that cannot be read. */
const projectsOf = (folder: string) =>
  readdirSync(folder)
    .filter((name) =>
      ['project.yml', 'docs'].some((part) => existsSync(path.join(folder, name, part))),
    )
    .sort();

/** What `read` lists, or why msg cannot read it. */
function listOf<T>(read: () => T[]): T[] | Failure {
  try {
    return read();
  } catch (error) {
    return {
      reason: 'failed',
      message: (error as Error).message.split('\n')[0]!.replace(/^error: |\.$/g, ''),
    };
  }
}

/** The open prompts or explorations of a project, or why there is none. msg lists the lowest number first. */
const openOf = (project: string, kind: RunKind) =>
  listOf(() =>
    listRunDocs(loadConfig(project), kind)
      .flatMap((runDoc): OpenRunnable[] => {
        const { number, title, path: doc, state } = runDoc;
        if (state === undefined || state === 'done') return [];
        return [{ number, title, doc, state, do: nextStep(kind, runDoc) }];
      })
      .reverse(),
  );

const readProjects = (folder: string): Project[] =>
  projectsOf(folder).map((name) => {
    const project = path.join(folder, name);
    if (!existsSync(path.join(project, 'project.yml')))
      return { name, failure: { reason: 'no-project-file' } };
    const items = listOf(() => openItems(loadConfig(project)));
    const rest = {
      prompts: openOf(project, 'prompt'),
      explorations: openOf(project, 'exploration'),
      docs: listDocs(project),
    };
    return Array.isArray(items) ? { name, items, ...rest } : { name, failure: items, ...rest };
  });

/** From `home.yml` alone: an account from any other place could be a wrong one. */
function accountOf(folder: string): Account {
  const { gitName, gitEmail, ghAccount } = readHome(folder);
  return { gitName, email: gitEmail, github: ghAccount };
}

/** Lists the homes again at each call, so that a new one is there at once. Only a `refresh` reaches the remote. */
export function homeReader({
  version,
  now,
  git,
  fetch,
}: HomeReaderOptions): (wanted: Wanted, refresh: boolean) => Promise<HomeAnswer> {
  return async ({ home: asked, last }, refresh) => {
    const folders = listHomes();
    const homes = folders.map((folder) => path.basename(folder));
    const lookedIn = fromUserFolder(homesDir());
    if (homes.length === 0) return { state: 'none', homes, lookedIn };
    const home = asked ?? homes.find((name) => name === last) ?? homes[0]!;
    const folder = folders[homes.indexOf(home)];
    if (folder === undefined) return { state: 'missing', homes, home, lookedIn };

    const fetchFailure = refresh ? await fetch(folder) : undefined;
    // Before the projects and not beside them: reading those blocks, which would use up the time limit of git.
    const status = await git(folder);
    const projects = readProjects(folder);
    return {
      state: 'read',
      homes,
      home,
      readAt: now().toISOString(),
      git: status,
      fetchFailure,
      msgVersion: version,
      account: accountOf(folder),
      projects,
    };
  };
}
