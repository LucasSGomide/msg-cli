import { existsSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

import { UsageError } from '../core/errors';
import { git, Refusal } from '../core/git';
import { originWarning } from '../core/github';
import { isHome } from '../core/homes';
import { inferProject } from '../core/infer';
import { MANIFEST, renderManifest } from '../core/manifest';
import { LOCAL_FILE, mainRepository, readLocal, recordProject } from '../core/projects';
import {
  addProject,
  checkEmail,
  checkLocalReadable,
  checkName,
  checkUnregistered,
  currentBranch,
  findCommittingHome,
  hasCommit,
  nameFromFolder,
} from '../core/registration';
import { stubStandards } from '../core/standards';
import { askProjectName, isInteractive } from '../prompts';
import { readVersion } from '../version';

export interface LinkFlags {
  readonly name?: string;
  readonly target?: string;
  readonly yes?: boolean;
}

export interface LinkResult {
  readonly code: 0 | 1;
  readonly out: string[];
  readonly err: string[];
}

/** Registers a repository that exists as a project of the home the command is run in. */
export async function link(path: string | undefined, flags: LinkFlags): Promise<LinkResult> {
  if (path === undefined) throw new UsageError('link needs a path — msg link <path>');
  if (flags.target !== undefined) checkBranchName(flags.target);

  // Kept outside the try: a commit that fails still reports what was written before it.
  const out: string[] = [];
  try {
    const { home, identity } = findCommittingHome();
    const repository = findRepository(resolve(path));
    checkUnregistered(repository, home);
    checkEmail(repository, home, identity.gitEmail);
    const fallback = nameFromFolder(repository);
    const ask = isInteractive() && !flags.yes;
    const name = checkName(flags.name ?? (ask ? await askProjectName(fallback) : fallback));
    checkLocalReadable(home, 'link');

    if (existsSync(join(home, name))) {
      attach(home, name, repository, flags);
      const warning = originWarning(home, repository);
      return {
        code: 0,
        out: [
          `repository ${repository}`,
          `recorded ${repository} in ${LOCAL_FILE}`,
          `attached ${repository} to the project ${name}`,
          ...(warning === undefined ? [] : [`warning: ${warning}`]),
        ],
        err: [],
      };
    }

    const target = flags.target ?? detectTarget(repository);
    const { parts, auth, signs, skipped } = inferProject(repository);
    const manifest = renderManifest({
      version: readVersion(),
      target,
      project: { start: 'linked', parts, auth, database: 'none' },
    });
    const standards = stubStandards();
    out.push(
      `repository ${repository}`,
      `target ${target}`,
      `parts ${parts} (inferred)`,
      ...(signs.length > 0
        ? signs.map(({ kind, where }) => `sign ${kind}: ${where}`)
        : ['signs none']),
      ...skipped.map((file) => `skipped ${file} — cannot be read`),
    );
    addProject({ home, identity, name, repository }, { manifest, standards }, out);
    return { code: 0, out, err: [] };
  } catch (error) {
    if (error instanceof Refusal) return { code: 1, out, err: [error.message] };
    throw error;
  }
}

function checkBranchName(name: string): void {
  // A name git would refuse, or one that reads as an option.
  const valid = git(process.cwd(), ['check-ref-format', `refs/heads/${name}`]).code === 0;
  if (!valid || name.startsWith('-')) throw new UsageError('--target takes the name of a branch');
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
  if (!hasCommit(repository)) {
    throw new Refusal(
      `error: ${repository} has no commit yet — start it with msg new ${repository}`,
    );
  }
  return repository;
}

/**
 * The folder of the project is in the home already. That is a home cloned on a
 * second machine: the folder came with it, and the path of the repository did not.
 */
function attach(home: string, name: string, repository: string, flags: LinkFlags): void {
  const folder = join(home, name);
  if (!existsSync(join(folder, MANIFEST))) {
    throw new Refusal(`error: ${folder} already exists — pick another name with --name <name>`);
  }
  const recorded = readLocal(home)?.projects?.[name]?.path;
  if (typeof recorded === 'string' && existsSync(recorded)) {
    throw new Refusal(
      `error: the project ${name} is already linked to ${recorded} — pick another name with --name <name>`,
    );
  }
  if (flags.target !== undefined) {
    throw new UsageError(
      `--target is for a project that link creates — the project ${name} exists, and its target is in ${join(folder, MANIFEST)}`,
    );
  }
  recordProject(home, name, repository);
}

/** The branch the remote calls its own, else the one checked out, else `main`. */
function detectTarget(repository: string): string {
  const remotes = 'refs/remotes/origin/';
  const head = git(repository, ['symbolic-ref', '--quiet', `${remotes}HEAD`]).stdout.trim();
  if (head.startsWith(remotes) && head.length > remotes.length) return head.slice(remotes.length);
  return currentBranch(repository) ?? 'main';
}
