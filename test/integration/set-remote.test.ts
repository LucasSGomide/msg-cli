import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { run } from '../../src/cli';

const HOME_YML = 'name: work\n\ngit:\n  name: Ada\n  email: ada@work.example\n';

let root: string;
let work: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'msg-set-remote-'));
  work = join(root, 'homes', 'work');
  vi.stubEnv('HOME', join(root, 'user'));
  vi.stubEnv('MSG_HOMES', join(root, 'homes'));
  vi.stubEnv('GIT_CONFIG_GLOBAL', join(root, 'gitconfig'));
  vi.stubEnv('GIT_CONFIG_NOSYSTEM', '1');
  mkdirSync(work, { recursive: true });
  writeFileSync(join(work, 'home.yml'), HOME_YML);
  git('init', '--quiet');
  vi.spyOn(process, 'cwd').mockReturnValue(work);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

function git(...args: string[]): string {
  return execFileSync('git', args, { cwd: work, encoding: 'utf8' }).trim();
}

function origin(): string {
  return git('config', '--default', '', '--get', 'remote.origin.url');
}

function useAlias(alias: string): void {
  mkdirSync(join(root, 'user', '.ssh'), { recursive: true });
  writeFileSync(
    join(root, 'user', '.ssh', 'config'),
    'Host github-work\n  HostName github.example\n\nHost bare\n  User git\n',
  );
  writeFileSync(join(work, 'home.yml'), `${HOME_YML}  sshHost: ${alias}\n`);
  git('config', `url.git@${alias}:.insteadOf`, 'git@github.example:');
}

async function setRemote(...args: string[]): Promise<{ code: number; out: string[]; err: string }> {
  let out = '';
  let err = '';
  vi.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
    out += String(chunk);
    return true;
  });
  vi.spyOn(process.stderr, 'write').mockImplementation((chunk) => {
    err += String(chunk);
    return true;
  });
  const code = await run(['set-remote', ...args]);
  return { code, out: out.split('\n').slice(0, -1), err };
}

describe('msg set-remote', () => {
  it.each(['.', 'web/docs'])('adds the address as origin from %s', async (folder) => {
    const cwd = join(work, folder);
    mkdirSync(cwd, { recursive: true });
    vi.spyOn(process, 'cwd').mockReturnValue(cwd);

    expect(await setRemote('git@example.com:owner/repo.git')).toEqual({
      code: 0,
      out: [
        'origin is git@example.com:owner/repo.git',
        'pushes go to git@example.com:owner/repo.git',
      ],
      err: '',
    });
    expect(origin()).toBe('git@example.com:owner/repo.git');
  });

  it('replaces the address and prints the old one as it was stored', async () => {
    git('remote', 'add', 'origin', 'git@old.example:owner/repo');
    git('config', 'url.git@elsewhere:.insteadOf', 'git@old.example:');

    expect((await setRemote('git@example.com:owner/repo')).out).toEqual([
      'origin was git@old.example:owner/repo',
      'origin is git@example.com:owner/repo',
      'pushes go to git@example.com:owner/repo',
    ]);
    expect(origin()).toBe('git@example.com:owner/repo');
  });

  it.each(['git@host:owner/repo', 'git@host:owner/repo.git', 'ssh://git@host/owner/repo'])(
    'accepts %s',
    async (address) => {
      expect((await setRemote(address)).code).toBe(0);
      expect(origin()).toBe(address);
    },
  );

  it.each([
    [['https://host/owner/repo'], 'use the SSH address, git@host:owner/repo'],
    [['/srv/git/repo.git'], 'use the SSH address, git@host:owner/repo'],
    [['host:owner/repo'], 'use the SSH address, git@host:owner/repo'],
    [[], 'set-remote needs an address — msg set-remote git@host:owner/repo'],
  ])('returns 2 for %j', async (args, message) => {
    expect(await setRemote(...args)).toEqual({ code: 2, out: [], err: `error: ${message}\n` });
    expect(origin()).toBe('');
  });

  it('returns 1 outside every home', async () => {
    vi.spyOn(process, 'cwd').mockReturnValue(root);

    expect(await setRemote('git@host:owner/repo')).toEqual({
      code: 1,
      out: [],
      err: 'error: not inside a home — cd into one of the homes that msg homes lists\n',
    });
  });
});

describe('msg set-remote, in a home with an SSH alias', () => {
  it.each(['git@github.example:owner/repo', 'git@github-work:owner/repo'])(
    'stores %s as typed and pushes through the alias',
    async (address) => {
      useAlias('github-work');

      expect(await setRemote(address)).toEqual({
        code: 0,
        out: [`origin is ${address}`, 'pushes go to git@github-work:owner/repo'],
        err: '',
      });
      expect(origin()).toBe(address);
    },
  );

  it.each([
    [
      'github-work',
      'other.example is neither the SSH alias github-work nor its HostName github.example — use git@github-work:owner/repo',
    ],
    ['gone', 'no Host gone in ~/.ssh/config — add it and run msg init work again'],
    ['bare', 'Host bare in ~/.ssh/config has no HostName — add one and run msg init work again'],
  ])('refuses another host with the alias %s', async (alias, message) => {
    useAlias(alias);
    git('remote', 'add', 'origin', 'git@github.example:owner/old');

    expect(await setRemote('git@other.example:owner/repo')).toEqual({
      code: 1,
      out: [],
      err: `error: ${message}\n`,
    });
    expect(origin()).toBe('git@github.example:owner/old');
  });

  it('says that the pre-push check will refuse the ssh:// form', async () => {
    useAlias('github-work');

    expect(await setRemote('ssh://git@github.example/owner/repo')).toEqual({
      code: 0,
      out: [
        'origin is ssh://git@github.example/owner/repo',
        'pushes go to ssh://git@github.example/owner/repo',
        'the pre-push check will refuse this address — use git@github-work:owner/repo',
      ],
      err: '',
    });
    expect(origin()).toBe('ssh://git@github.example/owner/repo');
  });
});
