import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { run } from '../../src/cli';

const HOME_YML = 'name: work\n\ngit:\n  name: Ada\n  email: ada@work.example\n';

let root: string;
let home: string;
let repo: string;
let log: string;

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'msg-gh-')));
  home = join(root, 'homes', 'work');
  repo = join(root, 'code', 'shop');
  log = join(root, 'gh.log');
  vi.stubEnv('HOME', join(root, 'user'));
  vi.stubEnv('MSG_HOMES', join(root, 'homes'));
  vi.stubEnv('GIT_CONFIG_GLOBAL', join(root, 'gitconfig'));
  vi.stubEnv('GIT_CONFIG_NOSYSTEM', '1');
  vi.stubEnv('PATH', `${join(root, 'bin')}${delimiter}${process.env.PATH}`);
  vi.stubEnv('GH_TOKEN', undefined);
  vi.stubEnv('GITHUB_TOKEN', undefined);

  // Holds the token of one account, and logs what any other call was given.
  write(
    join(root, 'bin', 'gh'),
    `#!/bin/sh
if [ "$1 $2" = 'auth token' ]; then
  [ "$*" = 'auth token --hostname github.com --user ada-work' ] && echo stored && exit 0
  echo 'no oauth token found' >&2
  exit 1
fi
printf '%s\\n' "token=$GH_TOKEN" "$PWD" "$@" >'${log}'
exit 8
`,
    0o755,
  );
  mkdirSync(repo, { recursive: true });
  execFileSync('git', ['init', '--quiet'], { cwd: repo });
  write(join(home, 'home.yml'), `${HOME_YML}\ngithub:\n  account: ada-work\n`);
  write(join(home, 'shop', 'project.yml'), '');
  write(join(home, '.msg-local.json'), JSON.stringify({ projects: { shop: { path: repo } } }));
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

function write(path: string, content: string, mode = 0o644): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, { mode });
}

async function msgGh(cwd: string, ...args: string[]): Promise<{ code: number; err: string }> {
  let err = '';
  vi.spyOn(process, 'cwd').mockReturnValue(cwd);
  vi.spyOn(process.stderr, 'write').mockImplementation((chunk) => {
    err += String(chunk);
    return true;
  });
  return { code: await run(['gh', ...args]), err };
}

const logged = () => readFileSync(log, 'utf8').trimEnd().split('\n');

describe('msg gh', () => {
  it('runs gh as the account of the home, with its arguments as given and its exit code', async () => {
    vi.stubEnv('GH_TOKEN', 'of-another-account');

    const result = await msgGh(repo, 'pr', 'create', '--title', 'Two words', '--root', '-y');

    expect(result).toEqual({ code: 8, err: '' });
    const args = ['pr', 'create', '--title', 'Two words', '--root', '-y'];
    expect(logged()).toEqual(['token=stored', repo, ...args]);
    expect(process.env.GH_TOKEN).toBe('of-another-account');
  });

  it.each([
    ['a home without an account', () => write(join(home, 'home.yml'), HOME_YML)],
    ['a repository of no home', () => write(join(home, '.msg-local.json'), '{}')],
  ])('leaves the account to gh in %s', async (_, prepare) => {
    prepare();
    vi.stubEnv('GH_TOKEN', 'already-set');

    expect((await msgGh(repo, 'pr', 'view')).code).toBe(8);
    expect(logged()).toEqual(['token=already-set', repo, 'pr', 'view']);
  });

  it.each([
    [undefined, 'gh auth login --hostname github.com'],
    // gh refuses to sign in while the variable is set.
    ['of-another-account', 'env -u GH_TOKEN gh auth login --hostname github.com'],
  ])('never falls back to another account, with GH_TOKEN %s', async (token, command) => {
    write(join(home, 'home.yml'), `${HOME_YML}\ngithub:\n  account: ada-gone\n`);
    vi.stubEnv('GH_TOKEN', token);

    const { code, err } = await msgGh(repo, 'pr', 'view');

    expect(code).toBe(1);
    expect(err).toBe(
      `error: gh has no token for ada-gone, the GitHub account of the home work — sign in to it with ${command}\n`,
    );
    expect(existsSync(log)).toBe(false);
  });

  it.each([[[]], [['auth', 'token']], [['repo', 'delete']]])('refuses %j', async (args) => {
    const { code, err } = await msgGh(repo, ...args);

    expect(code).toBe(2);
    expect(err).toContain('msg gh runs gh pr and gh api');
    expect(existsSync(log)).toBe(false);
  });
});
