import { readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

import { UsageError } from '../core/errors';
import { git, Refusal } from '../core/git';
import { findCurrentHome } from '../core/homes';
import { MANIFEST, readTarget } from '../core/manifest';
import { findCurrentProject, mainRepository, type Project } from '../core/projects';
import { currentBranch } from '../core/registration';

export interface GuardResult {
  readonly code: 0 | 1;
  readonly out: string[];
  readonly err: string[];
}

const ALLOWED: GuardResult = { code: 0, out: [], err: [] };

/** A folder with one of these names, anywhere above a file, makes the file code. */
const CODE_FOLDERS = new Set(['src', 'lib', 'app', 'test', 'tests']);
const CODE_FILES = new Set([
  'package.json',
  'package-lock.json',
  'pnpm-lock.yaml',
  'yarn.lock',
  'Makefile',
]);

/**
 * Refuses an edit of code while the working tree the code is in sits on the
 * branch its work lands on. The repository is the one `root` is in, and each of
 * its working trees is judged by its own branch: its checkout and every linked
 * worktree, wherever `root` is among them. Whatever it cannot tell lets the edit
 * through: the branch guard hook asks it before every edit, on a machine where
 * most folders are no project.
 */
export function guard(root: string, files: readonly string[]): GuardResult {
  if (files.length === 0) throw new UsageError('guard needs a file — msg guard <file>...');

  const start = resolve(root);
  const repository = isDirectory(start) ? mainRepository(start) : undefined;
  if (repository === undefined) return ALLOWED;
  const trees = new Set(files.flatMap((file) => codeTree(resolve(start, file)) ?? []));
  // A repository kept inside this one is another repository, and its code is not this one's.
  const own = [...trees].filter((tree) => mainRepository(tree) === repository);
  if (own.length === 0) return ALLOWED;
  const project = registeredProject(start);
  if (project === undefined) return ALLOWED;

  for (const tree of own) {
    const target = targetOf(project, tree);
    // A detached HEAD is on no branch, so never on the target.
    if (currentBranch(tree) !== target) continue;
    return {
      code: 1,
      out: [],
      err: [
        `error: ${tree} is on its target branch ${target} — create a branch before editing code: git checkout -b <type>/<NN>-<slug>`,
      ],
    };
  }
  return ALLOWED;
}

/** The project of a registered repository. The project folder in a home is no code repository. */
function registeredProject(start: string): Project | undefined {
  if (findCurrentHome(start) !== undefined) return undefined;
  try {
    return findCurrentProject(start);
  } catch (error) {
    if (error instanceof Refusal) return undefined;
    throw error;
  }
}

/** What the manifest names, else the branch the remote calls its own, else `main`. */
function targetOf(project: Project, repository: string): string {
  const named = readTarget(readFileSync(join(project.folder, MANIFEST), 'utf8'));
  if (named !== undefined) return named;
  const remotes = 'refs/remotes/origin/';
  const head = git(repository, ['symbolic-ref', '--quiet', `${remotes}HEAD`]).stdout.trim();
  return head.startsWith(remotes) && head.length > remotes.length
    ? head.slice(remotes.length)
    : 'main';
}

/**
 * The top of the working tree that `file`, an absolute path, is code of. Undefined
 * for a file that is no code, and for one that is in no working tree.
 */
function codeTree(file: string): string | undefined {
  // The file may be new, in a folder that is new too. Git, asked from the nearest folder
  // that exists, also tells apart a worktree or another repository kept inside this one.
  let dir = dirname(file);
  while (!isDirectory(dir) && dirname(dir) !== dir) dir = dirname(dir);
  const { code, stdout } = git(dir, ['rev-parse', '--show-prefix', '--show-toplevel']);
  if (code !== 0) return undefined;
  const [prefix = '', top] = stdout.split('\n');
  if (!top) return undefined;

  // Git's prefix has the symbolic links above `dir` resolved, as the top has.
  const folders = `${prefix}${relative(dir, file).split(sep).join('/')}`.split('/');
  const name = folders.pop() ?? '';
  const isCode =
    folders.some((folder) => CODE_FOLDERS.has(folder)) ||
    CODE_FILES.has(name) ||
    name.includes('.config.');
  return isCode ? top : undefined;
}

function isDirectory(path: string): boolean {
  return statSync(path, { throwIfNoEntry: false })?.isDirectory() === true;
}
