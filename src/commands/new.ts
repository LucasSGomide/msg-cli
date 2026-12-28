import { existsSync, mkdirSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';

import { UsageError } from '../core/errors';
import { openFirstItem } from '../core/first-item';
import { mustGit, Refusal } from '../core/git';
import { committerEnv, findCurrentHome, isHome, type Committer } from '../core/homes';
import { renderManifest, type ProjectRecord } from '../core/manifest';
import { mainRepository } from '../core/projects';
import {
  addProject,
  checkEmail,
  checkLocalReadable,
  checkName,
  checkUnrecorded,
  checkUnregistered,
  currentBranch,
  findCommittingHome,
  hasCommit,
  nameFromFolder,
} from '../core/registration';
import { renderStandards, stubStandards, type Database } from '../core/standards';
import {
  askDatabase,
  askParts,
  askProjectName,
  askRegion,
  askSignIn,
  askStages,
  askStart,
  isInteractive,
} from '../prompts';
import { readVersion } from '../version';

export interface NewFlags {
  readonly name?: string;
  readonly start?: string;
  readonly parts?: string;
  readonly auth?: boolean;
  readonly noAuth?: boolean;
  readonly database?: string;
  readonly region?: string;
  readonly stages?: string;
  readonly yes?: boolean;
}

export interface NewResult {
  readonly code: 0 | 1;
  readonly out: string[];
  readonly err: string[];
}

const STARTS = ['opinionated', 'empty'] as const;
const PARTS = ['api', 'web', 'both'] as const;
const DATABASES = ['neon', 'dynamodb', 'none'] as const;

const DEFAULT_REGION = 'us-east-1';
const DEFAULT_STAGES = ['dev', 'production'];

/** What the flags settled. The rest is asked, or takes its default. */
interface Given {
  readonly start?: (typeof STARTS)[number];
  readonly parts?: (typeof PARTS)[number];
  readonly auth?: boolean;
  readonly database?: Database;
  readonly region?: string;
  readonly stages?: string[];
}

/** Starts a project in the home the command is run in, and its repository where there is none. */
export async function newProject(path: string | undefined, flags: NewFlags): Promise<NewResult> {
  if (path === undefined) throw new UsageError('new needs a path — msg new <path>');
  const given = checkFlags(flags);

  // Kept outside the try: a step that fails still reports what was done before it.
  const out: string[] = [];
  try {
    const { home, identity } = findCommittingHome();
    const place = findPlace(resolve(path));
    if (place.state === 'missing') checkUnrecorded(place.path, home);
    else checkUnregistered(place.path, home);
    // A repository that exists keeps its settings, so they have to be the home's.
    if (place.state === 'repository') checkEmail(place.path, home, identity.gitEmail);
    const ask = isInteractive() && !flags.yes;
    const fallback = nameFromFolder(place.path);
    const name = checkName(flags.name ?? (ask ? await askProjectName(fallback) : fallback));
    if (existsSync(join(home, name))) {
      throw new Refusal(
        `error: ${join(home, name)} already exists — pick another name with --name <name>`,
      );
    }
    const project = await settleProject(given, ask);
    checkLocalReadable(home, 'new');

    // msg starts a repository on `main`. One that exists keeps the branch it is on.
    const target = (place.state === 'repository' && currentBranch(place.path)) || 'main';
    const manifest = renderManifest({ version: readVersion(), target, project });
    const { region, stages } = project;
    // Only an opinionated start has a region and stages, and msg's standards to build on.
    const choices =
      region !== undefined && stages !== undefined
        ? { ...project, app: name, region, stages }
        : undefined;
    const standards = choices === undefined ? stubStandards() : renderStandards(choices);

    const repository = startRepository(place, `chore: start ${name}`, identity, out);
    out.push(
      `target ${target}`,
      `start ${project.start}`,
      `parts ${project.parts}`,
      `sign-in ${project.auth ? 'yes' : 'no'}`,
      `database ${project.database}`,
      ...(region === undefined ? [] : [`region ${region}`]),
      ...(stages === undefined ? [] : [`stages ${stages.join(', ')}`]),
    );
    addProject(
      { home, identity, name, repository },
      { manifest, standards },
      out,
      // The standards say how the code is written. The first item is what builds it.
      choices && ((folder) => openFirstItem(folder, choices)),
    );
    return { code: 0, out, err: [] };
  } catch (error) {
    if (error instanceof Refusal) return { code: 1, out, err: [error.message] };
    // A folder or a file the system would not let msg write.
    if (error instanceof Error && 'syscall' in error) {
      return { code: 1, out, err: [`error: ${error.message}`] };
    }
    throw error;
  }
}

function checkFlags(flags: NewFlags): Given {
  if (flags.auth && flags.noAuth) {
    throw new UsageError('--auth and --no-auth contradict each other');
  }
  const start = oneOf('start', flags.start, STARTS);
  const parts = oneOf('parts', flags.parts, PARTS);
  const database = oneOf('database', flags.database, DATABASES);
  if (parts === 'web' && database !== undefined && database !== 'none') {
    throw new UsageError(
      `--database ${database} needs an API, and --parts web has none — pass --parts api or --parts both`,
    );
  }
  for (const flag of ['region', 'stages'] as const) {
    if (start === 'empty' && flags[flag] !== undefined) {
      throw new UsageError(
        `--${flag} is for an opinionated start — leave it out with --start empty`,
      );
    }
  }
  return {
    start,
    parts,
    auth: flags.auth ? true : flags.noAuth ? false : undefined,
    database,
    region: flags.region === undefined ? undefined : checkRegion(flags.region),
    stages: flags.stages === undefined ? undefined : parseStages(flags.stages),
  };
}

function oneOf<T extends string>(
  flag: string,
  value: string | undefined,
  known: readonly T[],
): T | undefined {
  if (value === undefined || known.includes(value as T)) return value as T | undefined;
  throw new UsageError(`unknown ${flag} '${value}'. Known: ${known.join(', ')}`);
}

function checkRegion(region: string): string {
  if (!/^[a-z]{2}(-[a-z]+)+-\d+$/.test(region)) {
    throw new UsageError(
      `--region takes an AWS region, such as ${DEFAULT_REGION}, not \`${region}\``,
    );
  }
  return region;
}

function parseStages(text: string): string[] {
  const stages = text.split(',').map((stage) => stage.trim());
  const named = stages.length > 0 && stages.every((stage) => /^[a-z][a-z0-9-]*$/.test(stage));
  if (!named || new Set(stages).size !== stages.length) {
    throw new UsageError(
      `--stages takes names in lowercase, each once, separated by commas, such as ${DEFAULT_STAGES.join(',')}`,
    );
  }
  return stages;
}

async function settleProject(given: Given, ask: boolean): Promise<ProjectRecord> {
  // A region or stages are of an opinionated start alone, so naming one settles it.
  const opinionated = given.region !== undefined || given.stages !== undefined;
  const start =
    given.start ?? (opinionated ? 'opinionated' : ask ? await askStart() : 'opinionated');
  // A database needs an API, so naming one leaves a web app alone out.
  const needsApi = given.database !== undefined && given.database !== 'none';
  const parts = given.parts ?? (ask ? await askParts(!needsApi) : 'both');
  const auth = given.auth ?? (ask ? await askSignIn() : true);
  const database =
    parts === 'web' ? 'none' : (given.database ?? (ask ? await askDatabase() : 'neon'));
  if (start === 'empty') return { start, parts, auth, database };

  const region =
    given.region ?? (ask ? checkRegion(await askRegion(DEFAULT_REGION)) : DEFAULT_REGION);
  const stages =
    given.stages ??
    (ask ? parseStages(await askStages(DEFAULT_STAGES.join(', '))) : DEFAULT_STAGES);
  return { start, parts, auth, database, region, stages };
}

/** Where the repository of the project is to be: a path, and what is there now. */
interface Place {
  readonly path: string;
  readonly state: 'missing' | 'empty' | 'repository';
}

const NEW_FOLDER = 'pass a new folder, or link a repository with msg link <path>';

function findPlace(path: string): Place {
  const found = statSync(path, { throwIfNoEntry: false });
  if (found && !found.isDirectory()) {
    throw new Refusal(`error: ${path} is a file — ${NEW_FOLDER}`);
  }
  const folder = realPath(path);
  if (isHome(folder)) {
    throw new Refusal(
      `error: ${folder} is a home, not a code repository — pass the path of the repository to plan`,
    );
  }
  const home = findCurrentHome(folder);
  if (home !== undefined) {
    throw new Refusal(
      `error: ${folder} is inside the home ${home} — pass a folder outside the home`,
    );
  }
  if (!found) return { path: folder, state: 'missing' };

  // Only the top of a repository counts: a folder inside one starts its own.
  if (mainRepository(folder) === folder) {
    if (hasCommit(folder)) {
      throw new Refusal(
        `error: ${folder} already has commits — register it with msg link ${folder}`,
      );
    }
    return { path: folder, state: 'repository' };
  }
  if (readdirSync(folder).length > 0) {
    throw new Refusal(`error: ${folder} is not empty — ${NEW_FOLDER}`);
  }
  return { path: folder, state: 'empty' };
}

/** A path as it will be recorded: what is there of it resolved, the rest as given. */
function realPath(path: string): string {
  if (existsSync(path)) return realpathSync(path);
  const parent = dirname(path);
  return parent === path ? path : join(realPath(parent), basename(path));
}

/**
 * Creates what is missing: the folder, the git repository, the first commit.
 * Returns where the repository is.
 */
function startRepository(
  place: Place,
  message: string,
  identity: Committer,
  out: string[],
): string {
  if (place.state === 'missing') mkdirSync(place.path, { recursive: true });
  const repository = realpathSync(place.path);
  out.push(`repository ${repository}`);
  if (place.state === 'missing') out.push(`created ${repository}`);

  if (place.state !== 'repository') {
    mustGit(repository, ['init', '--quiet', '--initial-branch=main']);
    mustGit(repository, ['config', '--local', 'user.name', identity.gitName]);
    mustGit(repository, ['config', '--local', 'user.email', identity.gitEmail]);
    out.push(`initialised git in ${repository}`);
  }

  // Built from an empty tree, not from the index: files a person staged stay staged.
  const tree = mustGit(repository, ['mktree']);
  const commit = mustGit(repository, ['commit-tree', tree, '-m', message], committerEnv(identity));
  mustGit(repository, ['update-ref', 'HEAD', commit]);
  out.push(`committed ${message} in ${repository}`);
  return repository;
}
