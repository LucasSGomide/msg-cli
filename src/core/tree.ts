// What the working tree of a code repository holds, as `msg build` reads it: the
// paths that changed, a hash of the whole change, and the change as one diff.

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, lstatSync, openSync, readFileSync, readlinkSync } from 'node:fs';
import { devNull } from 'node:os';
import { join } from 'node:path';

import { Refusal } from './git';

export interface GitRun {
  readonly code: number;
  readonly out: Buffer;
  /** Everything it printed, errors first. */
  readonly all: string;
  /** The line git gave as its reason, without `error:` or `fatal:`, and the first file it names below. */
  readonly said: string;
}

// A change may be megabytes of diff. Node stops a command at one megabyte unless told otherwise.
const ROOM = 1024 ** 3;
const REASON = /^(?:error|fatal): /;

/** Runs git with room for whatever it prints. It never throws for a command that fails. */
export function runGit(
  repo: string,
  args: readonly string[],
  options: { readonly input?: string; readonly env?: Record<string, string> } = {},
): GitRun {
  const { status, stdout, stderr, error } = spawnSync('git', args, {
    cwd: repo,
    input: options.input,
    env: { ...process.env, ...options.env },
    maxBuffer: ROOM,
  });
  if (error) throw error;
  const all = `${stderr}\n${stdout}`.trim();
  const lines = all.split('\n').map((line) => line.trim());
  const at = lines.findIndex((line) => REASON.test(line));
  const reason = at === -1 ? lines.find(Boolean) : lines[at];
  const file = at !== -1 && reason?.endsWith(':') ? ` ${lines[at + 1]}` : '';
  return {
    code: status ?? 1,
    out: stdout,
    all,
    said: reason === undefined ? `git ${args[0]} failed` : reason.replace(REASON, '') + file,
  };
}

/**
 * Checks out what `args` name. Git overwrites a file it ignores without a word, and
 * that file is someone's: it is told to refuse instead.
 */
export function checkout(repo: string, ...args: string[]): GitRun {
  return runGit(repo, ['checkout', '--quiet', '--no-overwrite-ignore', ...args]);
}

/** What git printed. A command that fails is a refusal that names the repository. */
function mustGit(repo: string, args: readonly string[]): Buffer {
  const { code, out, said } = runGit(repo, args);
  if (code !== 0) throw new Refusal(`error: git ${args[0]} failed in ${repo} — git says: ${said}`);
  return out;
}

/** The commit a repository is at. */
export function headOf(repo: string): string {
  return mustGit(repo, ['rev-parse', 'HEAD']).toString().trim();
}

export interface Change {
  /** As git names it, from the root of the repository. */
  readonly path: string;
  /** New, and never added: git holds no version of it. */
  readonly untracked: boolean;
  /**
   * Whether a part of it is in the index, waiting for a commit. A new file that
   * git was only told of, with `git add -N`, counts: git stashes no such file.
   */
  readonly staged: boolean;
}

/** Each file by its own name, also in a folder that is new, and a name as it is written on disk. */
const STATUS = ['status', '--porcelain=v1', '-z', '--untracked-files=all'];
/** A diff as git itself writes it, whatever the person's settings say. */
const PLAIN = ['--no-color', '--no-ext-diff', '--no-textconv'];

/** The paths of a repository that changed or are new. A file that was moved is both of its paths. */
export function changesOf(repo: string): Change[] {
  return changesIn(mustGit(repo, STATUS));
}

function changesIn(status: Buffer): Change[] {
  const changes: Change[] = [];
  const entries = status.toString().split('\0');
  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index]!;
    if (entry === '') continue;
    const code = entry.slice(0, 2);
    const untracked = code === '??';
    const staged = !untracked && (code[0] !== ' ' || code === ' A');
    changes.push({ path: entry.slice(3), untracked, staged });
    // A move or a copy is followed by the path it came from. A file that moved is gone from there.
    if (/[RC]/.test(code)) {
      index += 1;
      if (code.includes('R')) changes.push({ path: entries[index]!, untracked: false, staged });
    }
  }
  return changes;
}

/**
 * A hash of the working tree: what `git status` lists, the diff against the last
 * commit, and what each new file holds. Two trees with one fingerprint hold the
 * same change.
 */
export function fingerprint(repo: string): string {
  const status = mustGit(repo, STATUS);
  const hash = createHash('sha256').update(status);
  hash.update(mustGit(repo, ['diff', 'HEAD', '--binary', ...PLAIN]));
  for (const { path, untracked } of changesIn(status)) {
    if (!untracked) continue;
    const file = join(repo, path);
    const stat = lstatSync(file, { throwIfNoEntry: false });
    hash.update(`\0${path}\0`);
    if (stat?.isSymbolicLink()) hash.update(readlinkSync(file));
    else if (stat?.isFile()) hash.update(readFileSync(file));
  }
  return hash.digest('hex');
}

/** Runs a `git diff` for each new file, which `git diff` alone leaves out. */
function eachNewFile(repo: string, run: (args: string[]) => void): void {
  for (const { path, untracked } of changesOf(repo)) {
    if (untracked) run(['diff', '--no-index', ...PLAIN, '--', devNull, path]);
  }
}

/** Writes the whole change since `base` into one file: the diff, then each new file. */
export function writeDiff(repo: string, base: string, file: string): void {
  const fd = openSync(file, 'w');
  try {
    const run = (args: string[]) =>
      spawnSync('git', args, { cwd: repo, stdio: ['ignore', fd, 'ignore'] });
    run(['diff', ...PLAIN, base]);
    eachNewFile(repo, run);
  } finally {
    closeSync(fd);
  }
}

/** How many lines the change adds and removes, against the last commit. A new file adds its lines. */
export function lineCounts(repo: string): { added: number; removed: number } {
  let numstat = mustGit(repo, ['diff', '--numstat', ...PLAIN, 'HEAD']).toString();
  // `--no-index` ends with 1 when the files differ, which they always do here.
  eachNewFile(repo, (args) => {
    numstat += runGit(repo, [...args.slice(0, 1), '--numstat', ...args.slice(1)]).out.toString();
  });
  let added = 0;
  let removed = 0;
  for (const line of numstat.split('\n')) {
    // A file that is no text has `-` for both.
    const [plus, minus] = line.split('\t');
    added += Number(plus) || 0;
    removed += Number(minus) || 0;
  }
  return { added, removed };
}
