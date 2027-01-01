import { spawn } from 'node:child_process';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import type { GitStatus, LastFetch } from '../shared/home';

const GIT_TIMEOUT_MS = 15_000;

/** Longer, because it downloads. */
const FETCH_TIMEOUT_MS = 60_000;

/** With an empty program to ask with and no terminal, git and ssh give up instead of asking. Credentials that are stored still work. */
const NEVER_ASK = {
  GIT_TERMINAL_PROMPT: '0',
  GIT_ASKPASS: '',
  SSH_ASKPASS: '',
  GCM_INTERACTIVE: 'never',
};

/** Reads the git status of a home. It writes nothing and reaches no remote. It never rejects. */
export type ReadGit = (home: string) => Promise<GitStatus>;

/** Fetches a home from its remote, when it has one, and says why it could not. It never rejects. */
export type FetchHome = (home: string) => Promise<string | undefined>;

export interface GitOptions {
  env?: NodeJS.ProcessEnv;
  timeout?: number;
}

async function lastFetch(home: string): Promise<LastFetch> {
  try {
    const { size, mtime } = await stat(path.join(home, '.git', 'FETCH_HEAD'));
    // A fetch that fails empties the file and changes its time.
    return size === 0 ? 'unknown' : { at: mtime.toISOString() };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return 'never';
    throw error;
  }
}

function whyFailed(stderr: string): string {
  const lines = stderr.split(/\r?\n/).filter((line) => line !== '');
  const fatal = Math.max(
    0,
    lines.findIndex((line) => line.startsWith('fatal: ')),
  );
  // When ssh fails, git says only this, and the line before it says why.
  const line = lines[fatal]?.startsWith('fatal: Could not read from remote repository')
    ? (lines[fatal - 1] ?? lines[fatal])
    : lines[fatal];
  return (
    line?.replace(/^(fatal|error|ERROR): |^[^\s@]+@[^\s:]+: |: '\.git'|\.$/g, '') ??
    'git failed and did not say why'
  );
}

/** Runs git in a home and answers what it prints, or rejects with why it failed. */
function runGit(
  home: string,
  args: string[],
  env: NodeJS.ProcessEnv,
  timeout: number,
): Promise<string> {
  return new Promise((resolve, reject) => {
    // `--git-dir` keeps git from reading a repository around the home, and `--no-optional-locks` from refreshing its index.
    // `detached` takes the terminal away, and lets the time limit stop the ssh that git waits for too.
    const child = spawn('git', ['--no-optional-locks', '--git-dir=.git', ...args], {
      cwd: home,
      env: { ...env, ...NEVER_ASK, LC_ALL: 'C' },
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8').on('data', (text: string) => (stdout += text));
    child.stderr.setEncoding('utf8').on('data', (text: string) => (stderr += text));
    const limit = setTimeout(() => {
      reject(new Error('git did not answer in time'));
      try {
        process.kill(-child.pid!);
      } catch {
        // It ended just now.
      }
    }, timeout);
    child.on('error', (error: NodeJS.ErrnoException) => {
      clearTimeout(limit);
      reject(error.code === 'ENOENT' ? new Error('git was not found on this computer') : error);
    });
    child.on('close', (code) => {
      clearTimeout(limit);
      if (code === 0) resolve(stdout);
      else reject(new Error(whyFailed(stderr)));
    });
  });
}

export function gitReader({
  env = process.env,
  timeout = GIT_TIMEOUT_MS,
}: GitOptions = {}): ReadGit {
  return async (home) => {
    const git = (...args: string[]) => runGit(home, args, env, timeout);
    try {
      const lines = (
        await git('status', '--porcelain=v2', '--branch', '--ahead-behind', '--untracked-files=all')
      ).split('\n');
      const changed = lines.filter((line) => line !== '' && !line.startsWith('#')).length;
      if ((await git('remote')) === '') return { changed };
      const header = (name: string) => lines.find((line) => line.startsWith(`# branch.${name} `));
      // Only a branch whose upstream still exists has this line.
      const counts = /\+(\d+) -(\d+)/.exec(header('ab') ?? '');
      let toPush = 0;
      let toPull = 0;
      if (counts) [toPush, toPull] = [Number(counts[1]), Number(counts[2])];
      else if (header('oid') !== '# branch.oid (initial)')
        toPush = Number(await git('rev-list', '--count', 'HEAD', '--not', '--remotes'));
      return { changed, remote: { toPush, toPull, fetched: await lastFetch(home) } };
    } catch (error) {
      return { failure: (error as Error).message };
    }
  };
}

export function gitFetcher({
  env = process.env,
  timeout = GIT_TIMEOUT_MS,
}: GitOptions = {}): FetchHome {
  const running = new Map<string, Promise<string | undefined>>();

  async function fetchHome(home: string): Promise<string | undefined> {
    try {
      if ((await runGit(home, ['remote'], env, timeout)) === '') return undefined;
      // A fetch that fails loses the time of the last one, so the remote is asked first, which writes nothing.
      await runGit(home, ['ls-remote', '--quiet'], env, timeout);
      await runGit(
        home,
        ['fetch', '--quiet', '--no-tags', '--no-auto-maintenance'],
        env,
        FETCH_TIMEOUT_MS,
      );
      return undefined;
    } catch (error) {
      return (error as Error).message;
    }
  }

  return (home) => {
    const fetching = running.get(home) ?? fetchHome(home).finally(() => running.delete(home));
    running.set(home, fetching);
    return fetching;
  };
}
