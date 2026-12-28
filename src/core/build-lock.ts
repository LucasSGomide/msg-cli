// One `msg build` at a time in a code repository. A red check sets the change of a
// task aside for as long as its tests run: a second call would find the tree
// without it, and put it back in the middle of the run.

import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { Refusal } from './git';
import { runGit } from './tree';

const LOCK = 'msg-build.lock';

/** Runs `use` while no other `msg build` is at work in the repository, and refuses when one is. */
export function aloneIn<T>(repo: string, use: () => T): T {
  // In git's own folder: it is no part of the tree, and every session finds it there.
  const folder = runGit(repo, ['rev-parse', '--path-format=absolute', '--git-common-dir']).out;
  const lock = join(folder.toString().trim(), LOCK);
  take(lock, repo);
  try {
    return use();
  } finally {
    rmSync(lock, { force: true });
  }
}

/** Writes the lock. One that is left by a process that was killed is replaced. */
function take(lock: string, repo: string): void {
  if (write(lock)) return;
  const holder = holderOf(lock);
  if (holder === undefined || !isRunning(holder)) {
    rmSync(lock, { force: true });
    if (write(lock)) return;
  }
  throw new Refusal(
    `error: another msg build is at work in ${repo} — wait for it to end, then run this again. When none is, delete ${lock}`,
  );
}

/** False when the lock is already there. */
function write(lock: string): boolean {
  try {
    writeFileSync(lock, String(process.pid), { flag: 'wx' });
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') return false;
    throw error;
  }
}

/** The process that wrote the lock. Undefined when the lock is gone by now. */
function holderOf(lock: string): number | undefined {
  try {
    return Number(readFileSync(lock, 'utf8'));
  } catch {
    return undefined;
  }
}

/**
 * Whether the process that wrote a lock still runs. A lock with no number in it is
 * being written right now. This process never waits for itself, so its own number
 * is one the system gave out again.
 */
function isRunning(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return true;
  if (pid === process.pid) return false;
  try {
    // The signal 0 is never sent: it only asks whether the process is there.
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code !== 'ESRCH';
  }
}
