import { execFileSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { gitFetcher, gitReader } from '../../src/dashboard/server/git';

let root: string;
let home: string;
let remote: string;
let env: NodeJS.ProcessEnv;

/** A git of its own, so that no setting of the developer reaches a test. */
const git = (folder: string, ...args: string[]) =>
  execFileSync('git', args, {
    cwd: folder,
    env,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });

function write(folder: string, file: string, text = file) {
  mkdirSync(path.dirname(path.join(folder, file)), { recursive: true });
  writeFileSync(path.join(folder, file), text);
}

function commit(folder: string, file: string) {
  write(folder, file);
  git(folder, 'add', file);
  git(folder, 'commit', '-m', file);
}

beforeEach(() => {
  root = mkdtempSync(path.join(os.tmpdir(), 'msg-homes-git-'));
  home = path.join(root, 'home');
  remote = path.join(root, 'remote.git');
  env = {
    PATH: process.env.PATH,
    HOME: root,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_AUTHOR_NAME: 'Ana',
    GIT_AUTHOR_EMAIL: 'ana@example.com',
    GIT_COMMITTER_NAME: 'Ana',
    GIT_COMMITTER_EMAIL: 'ana@example.com',
  };
  mkdirSync(home);
  git(home, 'init', '--initial-branch=main');
  commit(home, 'home.yml');
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

function addRemote() {
  git(root, 'init', '--bare', '--initial-branch=main', remote);
  git(home, 'remote', 'add', 'origin', remote);
  git(home, 'push', '-u', 'origin', 'main');
}

const read = () => gitReader({ env })(home);

it('counts every file with an uncommitted change, each untracked one of a new folder too', async () => {
  write(home, 'home.yml', 'changed');
  write(home, 'staged.md');
  git(home, 'add', 'staged.md');
  git(home, 'mv', 'staged.md', 'moved.md');
  write(home, 'new/one.md');
  write(home, 'new/deep/two.md');
  expect(await read()).toEqual({ changed: 4 });
});

it('counts the commits to push and to pull against the upstream', async () => {
  addRemote();
  const other = path.join(root, 'other');
  git(root, 'clone', remote, other);
  commit(other, 'theirs.md');
  git(other, 'push');
  git(home, 'fetch');
  commit(home, 'a.md');
  commit(home, 'b.md');
  expect(await read()).toMatchObject({ changed: 0, remote: { toPush: 2, toPull: 1 } });
});

it('counts on a branch with no upstream the commits no remote branch has, and nothing to pull', async () => {
  addRemote();
  git(home, 'switch', '-c', 'draft');
  commit(home, 'a.md');
  expect(await read()).toMatchObject({ remote: { toPush: 1, toPull: 0 } });
});

it('says when the home was last fetched, that it never was, or that the time is not known', async () => {
  addRemote();
  expect(await read()).toMatchObject({ remote: { fetched: 'never' } });
  git(home, 'fetch');
  const file = path.join(home, '.git', 'FETCH_HEAD');
  const at = new Date('2026-12-28T12:12:00.000Z');
  utimesSync(file, at, at);
  expect(await read()).toMatchObject({ remote: { fetched: { at: at.toISOString() } } });
  writeFileSync(file, '');
  expect(await read()).toMatchObject({ remote: { fetched: 'unknown' } });
});

it('says why the status cannot be read, and does not read a repository around the home', async () => {
  rmSync(path.join(home, '.git'), { recursive: true });
  git(root, 'init');
  expect(await read()).toEqual({ failure: 'not a git repository' });
});

it('leaves the index, the commits and the branches as they were, also for a file touched without a change', async () => {
  addRemote();
  const later = new Date(Date.now() + 60_000);
  utimesSync(path.join(home, 'home.yml'), later, later);
  const snapshot = () => [
    readFileSync(path.join(home, '.git', 'index')).toString('base64'),
    statSync(path.join(home, '.git', 'index')).mtimeMs,
    git(home, 'for-each-ref'),
    git(home, 'rev-parse', 'HEAD'),
  ];
  const before = snapshot();
  await read();
  expect(snapshot()).toEqual(before);
});

const fetchHome = (timeout?: number) => gitFetcher({ env, timeout })(home);

/** Pushes to the remote from another clone: a commit, a branch and a tag. */
function pushFromElsewhere() {
  const other = path.join(root, 'other');
  git(root, 'clone', remote, other);
  commit(other, 'theirs.md');
  git(other, 'tag', 'theirs');
  git(other, 'push', 'origin', 'main', 'theirs', 'main:draft');
}

const FETCH_HEAD = () => path.join(home, '.git', 'FETCH_HEAD');

function lastFetchedAt(at: Date) {
  git(home, 'fetch');
  utimesSync(FETCH_HEAD(), at, at);
}

function script(name: string, text: string) {
  write(root, name, `#!/bin/sh\n${text}\n`);
  chmodSync(path.join(root, name), 0o755);
  return path.join(root, name);
}

/** A remote reached through a stand-in for ssh. */
function remoteOverSsh(text: string) {
  git(home, 'config', 'core.sshCommand', script('ssh', text));
  git(home, 'remote', 'set-url', 'origin', 'ssh://git@example.invalid/home.git');
}

it('fetches the home, which then has new numbers and a new time', async () => {
  addRemote();
  const old = new Date('2026-12-28T12:12:00.000Z');
  lastFetchedAt(old);
  pushFromElsewhere();
  expect(await fetchHome()).toBeUndefined();
  const status = await read();
  expect(status).toMatchObject({
    remote: { toPush: 0, toPull: 1, fetched: { at: expect.any(String) } },
  });
  expect(status).not.toMatchObject({ remote: { fetched: { at: old.toISOString() } } });
});

it('changes by a fetch only what the home knows of its remote', async () => {
  addRemote();
  write(home, 'home.yml', 'changed');
  write(home, 'staged.md');
  git(home, 'add', 'staged.md');
  write(home, 'new.md');
  pushFromElsewhere();
  const index = path.join(home, '.git', 'index');
  const snapshot = () => [
    readFileSync(index).toString('base64'),
    git(home, '--no-optional-locks', 'status', '--porcelain'),
    git(home, 'for-each-ref', 'refs/heads', 'refs/tags'),
    git(home, 'rev-parse', 'HEAD'),
    readFileSync(path.join(home, 'home.yml'), 'utf8'),
  ];
  const before = snapshot();
  await fetchHome();
  expect(git(home, 'for-each-ref', 'refs/remotes')).toContain('refs/remotes/origin/draft');
  expect(snapshot()).toEqual(before);
});

it('fetches nothing for a home with no remote', async () => {
  expect(await fetchHome()).toBeUndefined();
  expect(existsSync(FETCH_HEAD())).toBe(false);
});

it('starts no second fetch of a home while one runs', async () => {
  addRemote();
  const runs = path.join(root, 'runs');
  remoteOverSsh(`echo run >> ${runs}; exec git-upload-pack ${remote}`);
  const fetcher = gitFetcher({ env });
  const connections = () => readFileSync(runs, 'utf8').split('\n').length - 1;
  await fetcher(home);
  const ofOne = connections();
  await Promise.all([fetcher(home), fetcher(home)]);
  expect(connections()).toBe(2 * ofOne);
});

it('says why the remote cannot be reached, and keeps the numbers and the time of the last fetch', async () => {
  addRemote();
  lastFetchedAt(new Date('2026-12-28T12:12:00.000Z'));
  commit(home, 'a.md');
  const before = await read();
  rmSync(remote, { recursive: true });
  expect(await fetchHome()).toBe(`'${remote}' does not appear to be a git repository`);
  expect(await read()).toEqual(before);
});

it('never asks for a password or a passphrase, and says why the remote refused', async () => {
  addRemote();
  const asked = path.join(root, 'asked');
  env.GIT_ASKPASS = env.SSH_ASKPASS = script('askpass', `touch ${asked}`);
  git(home, 'config', 'core.askPass', env.GIT_ASKPASS);
  remoteOverSsh(
    '$SSH_ASKPASS\necho "git@example.invalid: Permission denied (publickey)." >&2\nexit 255',
  );
  expect(await fetchHome()).toBe('Permission denied (publickey)');

  const server = http.createServer((_, response) =>
    response.writeHead(401, { 'WWW-Authenticate': 'Basic realm="home"' }).end(),
  );
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  git(home, 'remote', 'set-url', 'origin', `${address}/home.git`);
  try {
    expect(await fetchHome()).toBe(
      `could not read Username for '${address}': terminal prompts disabled`,
    );
  } finally {
    server.close();
  }
  expect(existsSync(asked)).toBe(false);
});

it('stops at the time limit when the remote never answers, with the program that waits for it', async () => {
  addRemote();
  const pid = path.join(root, 'pid');
  remoteOverSsh(`echo $$ > ${pid}; exec sleep 30`);
  expect(await fetchHome(1000)).toBe('git did not answer in time');
  await vi.waitFor(() =>
    expect(() => process.kill(Number(readFileSync(pid, 'utf8')), 0)).toThrow('ESRCH'),
  );
});
