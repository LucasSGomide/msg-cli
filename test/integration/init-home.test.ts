import { execFileSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { run } from '../../src/cli';
import { readHome } from '../../src/core/homes';
import { PRE_PUSH_HOOK } from '../../src/core/prePushHook';

const HOME_YML = 'name: work\n\ngit:\n  name: Ada\n  email: ada@work.example\n';
const IDENTITY = ['--git-name', 'Ada', '--git-email', 'ada@work.example', '-y'];

let root: string;
let homes: string;
let work: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'msg-init-home-'));
  homes = join(root, 'homes');
  work = join(homes, 'work');
  vi.stubEnv('HOME', join(root, 'user'));
  vi.stubEnv('MSG_HOMES', homes);
  vi.stubEnv('GIT_CONFIG_GLOBAL', join(root, 'gitconfig'));
  vi.stubEnv('GIT_CONFIG_NOSYSTEM', '1');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
}

function setGlobal(key: string, value: string): void {
  git(root, 'config', '--global', key, value);
}

function write(dir: string, file: string, content: string): void {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, file), content);
}

async function init(...args: string[]): Promise<{ code: number; out: string[]; err: string }> {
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
  const code = await run(['init', ...args]);
  return { code, out: out.split('\n').slice(0, -1), err };
}

function expectHook(home: string): void {
  const hook = join(home, '.git', 'hooks', 'pre-push');
  expect(readFileSync(hook, 'utf8')).toBe(PRE_PUSH_HOOK);
  expect(statSync(hook).mode & 0o777).toBe(0o755);
}

describe('msg init, a new home', () => {
  it.each([
    ['the homes folder is missing', () => {}],
    ['the home is there and empty', () => mkdirSync(work, { recursive: true })],
  ])('makes a repository with one commit of the two files when %s', async (_, prepare) => {
    prepare();
    setGlobal('author.email', 'ada@me.example');
    vi.stubEnv('GIT_COMMITTER_EMAIL', 'ada@me.example');

    expect(await init('work', ...IDENTITY)).toMatchObject({ code: 0, err: '' });

    expect(git(work, 'symbolic-ref', '--short', 'HEAD')).toBe('main');
    expect(git(work, 'log', '--format=%s|%an|%ae|%cn|%ce')).toBe(
      'chore: create home work|Ada|ada@work.example|Ada|ada@work.example',
    );
    expect(git(work, 'ls-tree', '-r', '--name-only', 'HEAD').split('\n')).toEqual([
      '.gitignore',
      'home.yml',
    ]);
    expect(git(work, 'status', '--porcelain')).toBe('');
  });

  it('records the identity and installs the pre-push check', async () => {
    await init('work', ...IDENTITY);

    expect(git(work, 'config', '--local', 'user.name')).toBe('Ada');
    expect(git(work, 'config', '--local', 'user.email')).toBe('ada@work.example');
    expect(readHome(work)).toEqual({ name: 'work', gitName: 'Ada', gitEmail: 'ada@work.example' });
    expect(readFileSync(join(work, '.gitignore'), 'utf8')).toBe('.msg-local.json\n.env\n.env.*\n');
    expectHook(work);
  });

  it('takes the identity git reports in the working folder', async () => {
    setGlobal('user.name', 'Global');
    setGlobal('user.email', 'global@me.example');
    const code = join(root, 'code');
    mkdirSync(code);
    git(code, 'init', '--quiet');
    git(code, 'config', 'user.name', 'Local');
    git(code, 'config', 'user.email', 'local@work.example');
    vi.spyOn(process, 'cwd').mockReturnValue(code);

    expect((await init('work')).code).toBe(0);

    expect(readHome(work)).toMatchObject({ gitName: 'Local', gitEmail: 'local@work.example' });
  });

  it('prints each thing it created or set, and the next command', async () => {
    const lines = [
      `created home ${work}`,
      'created git repository on branch main',
      'set git user.name to Ada',
      'set git user.email to ada@work.example',
      'installed .git/hooks/pre-push',
      'created home.yml',
      'created .gitignore',
      'committed chore: create home work',
    ];
    const next = `next: cd ${work}, then msg new <path> to start a project, or msg link <path> to register a repository`;
    const help = 'help: msg guide opens a cheat sheet in the browser';
    expect((await init('work', ...IDENTITY)).out).toEqual([...lines, next, help]);

    rmSync(work, { recursive: true });
    setGlobal('core.hooksPath', '/shared/hooks');
    expect((await init('work', ...IDENTITY)).out).toEqual([
      ...lines,
      'warning: core.hooksPath is /shared/hooks, so git will not run the pre-push check in this home',
      next,
      help,
    ]);
  });

  it("prints git's own message when the first commit fails", async () => {
    setGlobal('commit.gpgSign', 'true');
    setGlobal('gpg.program', join(root, 'no-such-gpg'));

    const { code, err } = await init('work', ...IDENTITY);

    expect(code).toBe(1);
    expect(err).toContain('failed to write commit object');
  });
});

describe('msg init, a folder that holds home.yml', () => {
  const flags = ['--git-name', 'Eve', '--git-email', 'eve@me.example', '-y'];

  function expectApplied(): void {
    expect(git(work, 'config', '--local', 'user.name')).toBe('Ada');
    expect(git(work, 'config', '--local', 'user.email')).toBe('ada@work.example');
    expectHook(work);
  }

  it('adopts a clone and replaces an older hook', async () => {
    const source = join(root, 'source');
    write(source, 'home.yml', HOME_YML);
    git(source, 'init', '--quiet');
    git(source, 'add', '.');
    git(source, '-c', 'user.name=Ada', '-c', 'user.email=a@b.example', 'commit', '-qm', 'first');
    git(root, 'clone', '--quiet', source, work);
    write(join(work, '.git', 'hooks'), 'pre-push', '#!/bin/sh\n');
    chmodSync(join(work, '.git', 'hooks', 'pre-push'), 0o644);
    const head = git(work, 'rev-parse', 'HEAD');

    const { code, out } = await init('work', ...flags);

    expect(code).toBe(0);
    expect(out[0]).toBe(`adopted ${work}`);
    expectApplied();
    expect(git(work, 'rev-parse', 'HEAD')).toBe(head);
    expect(git(work, 'status', '--porcelain')).toBe('');
  });

  it('adopts a folder that is not a repository yet', async () => {
    write(work, 'home.yml', HOME_YML);

    const { code, out } = await init('work', ...flags);

    expect(code).toBe(0);
    expect(out[0]).toBe(`adopted ${work}`);
    expectApplied();
    expect(git(work, 'symbolic-ref', '--short', 'HEAD')).toBe('main');
    expect(git(work, 'rev-list', '--all')).toBe('');
    expect(readdirSync(work).sort()).toEqual(['.git', 'home.yml']);
    expect(readFileSync(join(work, 'home.yml'), 'utf8')).toBe(HOME_YML);
  });
});

describe('msg init, the GitHub account', () => {
  const ACCOUNT = '\ngithub:\n  account: ada-work\n';

  it('is written in the home.yml of a new home', async () => {
    expect((await init('work', ...IDENTITY, '--gh-account', 'ada-work')).code).toBe(0);

    expect(readFileSync(join(work, 'home.yml'), 'utf8')).toMatch(new RegExp(`${ACCOUNT}$`));
    expect(readHome(work).ghAccount).toBe('ada-work');
  });

  it.each([
    ['has none', HOME_YML, HOME_YML + ACCOUNT],
    [
      'names another',
      `github:\n  account: old # mine\n${HOME_YML}`,
      `github:\n  account: ada-work\n${HOME_YML}`,
    ],
  ])('is set and committed in a home that %s', async (_, before, after) => {
    write(work, 'home.yml', before);
    await init('work');

    const { code, out } = await init('work', '--gh-account', 'ada-work');

    expect(code).toBe(0);
    expect(out).toContain('set the GitHub account to ada-work');
    expect(readFileSync(join(work, 'home.yml'), 'utf8')).toBe(after);
    expect(git(work, 'log', '--format=%s|%ae')).toBe(
      'chore: set the GitHub account to ada-work|ada@work.example',
    );
    expect(git(work, 'status', '--porcelain')).toBe('');
    // Asked again, it has nothing to commit.
    expect((await init('work', '--gh-account', 'ada-work')).code).toBe(0);
    expect(git(work, 'rev-list', '--count', 'HEAD')).toBe('1');
  });
});

describe('msg init, refused', () => {
  const badName = 'a home name is lowercase letters, digits and dashes, starting with a letter';
  const badValue = (flag: string) => `${flag} may not hold a line break or \` #\``;

  it.each([
    [['Work', ...IDENTITY], badName],
    [['1a', ...IDENTITY], badName],
    [['a_b', ...IDENTITY], badName],
    [IDENTITY, 'init needs a home name — msg init <name>'],
    [['work', '--git-name', 'A\nB', '--git-email', 'a@b.example'], badValue('--git-name')],
    [['work', '--git-name', 'A #1', '--git-email', 'a@b.example'], badValue('--git-name')],
    [['work', '--git-name', 'A', '--git-email', 'a@b\n'], badValue('--git-email')],
    [['work', '--git-name', 'A', '--git-email', '#a@b'], badValue('--git-email')],
    [['work', '--git-email', 'a@b.example'], 'no git name — pass --git-name <name>'],
    [
      ['work', ...IDENTITY, '--gh-account', 'ada work'],
      '--gh-account takes a GitHub login: letters, digits, dashes and underscores',
    ],
    [['work', '--git-name', 'A'], 'no git email — pass --git-email <email>'],
  ])('returns 2 for %j', async (args, message) => {
    expect(await init(...args)).toEqual({ code: 2, out: [], err: `error: ${message}\n` });
    expect(existsSync(homes)).toBe(false);
  });

  it.each([
    [
      'notes.txt',
      'hello\n',
      () => `${work} is not empty and holds no home.yml — pick another name, or empty the folder`,
    ],
    [
      'home.yml',
      'name: work\n\ngit:\n  email: ada@work.example\n',
      () => `${work}/home.yml holds no git name — add git.name to it and run msg init work again`,
    ],
    [
      'home.yml',
      'name: work\n\ngit:\n  name: Ada\n',
      () => `${work}/home.yml holds no git email — add git.email to it and run msg init work again`,
    ],
  ])('returns 1 for a folder with only %s holding %j', async (file, content, message) => {
    write(work, file, content);

    expect(await init('work', ...IDENTITY)).toEqual({
      code: 1,
      out: [],
      err: `error: ${message()}\n`,
    });

    expect(readdirSync(work)).toEqual([file]);
    expect(readFileSync(join(work, file), 'utf8')).toBe(content);
  });
});

describe('msg init, the SSH alias', () => {
  const HOSTS =
    'Host github-work\n  HostName github.example\n\nHost bare\n  User git\n\nHost other\n  HostName other.example\n';
  const NO_HOST = 'error: no Host gone in ~/.ssh/config — add it, or pass --ssh-host none\n';
  const NO_HOST_NAME =
    'error: Host bare in ~/.ssh/config has no HostName — add one, or pass --ssh-host none\n';

  beforeEach(() => write(join(root, 'user', '.ssh'), 'config', HOSTS));

  it('records the alias and rewrites the ordinary address to it', async () => {
    const { code, out } = await init('work', '--ssh-host', 'github-work', ...IDENTITY);

    expect(code).toBe(0);
    expect(out).toContain('set git url.git@github-work:.insteadOf to git@github.example:');
    expect(readFileSync(join(work, 'home.yml'), 'utf8')).toContain('\n  sshHost: github-work\n');
    expect(git(work, 'ls-remote', '--get-url', 'git@github.example:owner/repo.git')).toBe(
      'git@github-work:owner/repo.git',
    );
  });

  it.each([[['--ssh-host', 'none']], [[]]])('sets no alias with %j', async (args) => {
    expect((await init('work', ...args, ...IDENTITY)).code).toBe(0);

    expect(readFileSync(join(work, 'home.yml'), 'utf8')).not.toContain('sshHost');
    expect(git(work, 'config', '--local', '--list')).not.toContain('insteadof');
  });

  it.each([
    ['gone', NO_HOST],
    ['bare', NO_HOST_NAME],
  ])('refuses the alias %s before it writes anything', async (alias, err) => {
    expect(await init('work', '--ssh-host', alias, ...IDENTITY)).toEqual({ code: 1, out: [], err });

    expect(existsSync(homes)).toBe(false);
  });

  it('applies the alias of an adopted home in place of an older value', async () => {
    write(work, 'home.yml', `${HOME_YML}  sshHost: github-work\n`);
    git(work, 'init', '--quiet');
    git(work, 'config', 'url.git@github-work:.insteadOf', 'git@old.example:');

    expect((await init('work', '--ssh-host', 'other', '-y')).code).toBe(0);

    expect(git(work, 'config', '--local', '--get-regexp', '^url\\.')).toBe(
      'url.git@github-work:.insteadof git@github.example:',
    );
  });

  it.each([
    ['gone', NO_HOST],
    ['bare', NO_HOST_NAME],
  ])('sets nothing in an adopted home with the alias %s', async (alias, err) => {
    write(work, 'home.yml', `${HOME_YML}  sshHost: ${alias}\n`);

    expect(await init('work', '--ssh-host', 'other', '-y')).toEqual({ code: 1, out: [], err });

    expect(readdirSync(work)).toEqual(['home.yml']);
  });
});

describe('msg init, the remote', () => {
  const REMOTE = ['--remote', 'git@github.example:owner/repo'];

  beforeEach(() =>
    write(join(root, 'user', '.ssh'), 'config', 'Host github-work\n  HostName github.example\n'),
  );

  it.each([
    ['a new home', () => {}],
    ['an adopted home', () => write(work, 'home.yml', `${HOME_YML}  sshHost: github-work\n`)],
  ])('attaches it last to %s', async (_, prepare) => {
    prepare();

    const { code, out } = await init('work', '--ssh-host', 'github-work', ...REMOTE, ...IDENTITY);

    expect(code).toBe(0);
    expect(out.slice(-4, -1)).toEqual([
      'origin is git@github.example:owner/repo',
      'pushes go to git@github-work:owner/repo',
      `next: cd ${work}, then msg new <path> to start a project, or msg link <path> to register a repository`,
    ]);
    expect(git(work, 'config', '--get', 'remote.origin.url')).toBe('git@github.example:owner/repo');
  });

  it.each([
    ['https://github.example/owner/repo', 2, 'use the SSH address, git@host:owner/repo'],
    [
      'git@other.example:owner/repo',
      1,
      'other.example is neither the SSH alias github-work nor its HostName github.example — use git@github-work:owner/repo',
    ],
  ])('refuses %s before it writes anything', async (address, code, message) => {
    const args = ['--ssh-host', 'github-work', '--remote', address, ...IDENTITY];

    expect(await init('work', ...args)).toEqual({ code, out: [], err: `error: ${message}\n` });

    expect(existsSync(homes)).toBe(false);
  });
});
