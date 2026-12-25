import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PRE_PUSH_HOOK } from '../../src/core/prePushHook';

const EMAIL = 'ada@work.example';
const OTHER = 'ada@me.example';
const NO_EMAIL = 'msg: push refused — home.yml is missing or holds no git email';

let root: string;
let home: string;
let remote: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'msg-pre-push-'));
  home = join(root, 'homes', 'work');
  remote = join(root, 'remote.git');
  vi.stubEnv('HOME', join(root, 'user'));
  vi.stubEnv('MSG_HOMES', join(root, 'homes'));
  vi.stubEnv('GIT_CONFIG_GLOBAL', join(root, 'gitconfig'));
  vi.stubEnv('GIT_CONFIG_NOSYSTEM', '1');

  mkdirSync(home, { recursive: true });
  git('init', '--quiet', '--bare', '--initial-branch=main', remote);
  git('init', '--quiet', '--initial-branch=main');
  git('config', 'user.name', 'Ada');
  git('config', 'user.email', EMAIL);
  git('remote', 'add', 'origin', remote);
  write('home.yml', `name: work\n\ngit:\n  name: Ada\n  email: ${EMAIL}\n`);
  mkdirSync(join(home, '.git', 'hooks'), { recursive: true });
  writeFileSync(join(home, '.git', 'hooks', 'pre-push'), PRE_PUSH_HOOK, { mode: 0o755 });
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(root, { recursive: true, force: true });
});

function write(file: string, content: string): void {
  mkdirSync(dirname(join(home, file)), { recursive: true });
  writeFileSync(join(home, file), content);
}

function git(...args: string[]): string {
  const { status, stdout, stderr } = spawnSync('git', args, { cwd: home, encoding: 'utf8' });
  if (status !== 0) throw new Error(`git ${args.join(' ')}: ${stderr}`);
  return stdout.trim();
}

let edits = 0;

/** Commits one file and gives the short hash. */
function commit(file = 'plan.md', { author = EMAIL, committer = EMAIL } = {}): string {
  write(file, `${++edits}\n`);
  git('add', '--force', file);
  vi.stubEnv('GIT_AUTHOR_EMAIL', author);
  vi.stubEnv('GIT_COMMITTER_EMAIL', committer);
  git('commit', '--quiet', '--message', 'change');
  vi.stubEnv('GIT_AUTHOR_EMAIL', undefined);
  vi.stubEnv('GIT_COMMITTER_EMAIL', undefined);
  return git('rev-parse', '--short', 'HEAD');
}

interface Result {
  readonly passed: boolean;
  /** What the hook printed, without git's own lines. */
  readonly lines: string[];
}

const PASSED: Result = { passed: true, lines: [] };
const refused = (...lines: string[]): Result => ({ passed: false, lines });

function result({ status, stderr }: { status: number | null; stderr: string }): Result {
  return { passed: status === 0, lines: stderr.split('\n').filter((l) => l.startsWith('msg:')) };
}

function push(...args: string[]): Result {
  return result(
    spawnSync('git', ['push', '--quiet', 'origin', ...args], { cwd: home, encoding: 'utf8' }),
  );
}

const inRemote = (ref: string) => git('ls-remote', remote, ref).split('\t')[0];

const foreign = (hash: string, address = OTHER) =>
  `msg: push refused — commit ${hash} has the email ${address}, this home commits as ${EMAIL}`;
const secret = (hash: string, path: string) =>
  `msg: push refused — commit ${hash} adds or changes ${path}, which must never be pushed`;

describe('the pre-push check', () => {
  it.each([EMAIL, `"${EMAIL}"`, `'${EMAIL}'`])('lets a matching push through: %s', (email) => {
    write('home.yml', `name: work\n\ngit:\n  name: Ada\n  email: ${email}\n`);
    commit();

    expect(push('main')).toEqual(PASSED);
    expect(inRemote('refs/heads/main')).toBe(git('rev-parse', 'main'));
  });

  it('refuses with one line when home.yml is missing or holds no git email', () => {
    git('config', 'user.email', OTHER);
    commit('.env');

    write('home.yml', `name: work\nemail: ${EMAIL}\n\ngit:\n  name: Ada\n`);
    expect(push('main')).toEqual(refused(NO_EMAIL));

    rmSync(join(home, 'home.yml'));
    expect(push('main')).toEqual(refused(NO_EMAIL));
    expect(inRemote('refs/heads/main')).toBe('');
  });

  it('refuses when git user.email is another address or not set', () => {
    commit();
    const line = (value: string) =>
      `msg: push refused — git user.email is ${value}, this home commits as ${EMAIL}`;

    git('config', 'user.email', OTHER);
    expect(push('main')).toEqual(refused(line(OTHER)));

    git('config', '--unset', 'user.email');
    expect(push('main')).toEqual(refused(line('not set')));
  });

  it('refuses a commit with another author or committer email and counts the rest', () => {
    commit();
    push('main');

    const first = commit('plan.md', { author: OTHER });
    expect(push('main')).toEqual(refused(foreign(first)));

    commit('plan.md', { author: OTHER, committer: OTHER });
    git('branch', 'copy');
    expect(push('main', 'copy')).toEqual(refused(`${foreign(first)} (and 1 more)`));

    git('reset', '--quiet', '--hard', 'origin/main');
    const committed = commit('plan.md', { committer: 'bot@me.example' });
    expect(push('main')).toEqual(refused(foreign(committed, 'bot@me.example')));
  });

  it('does not check a commit the remote already has', () => {
    commit('plan.md', { author: OTHER });
    git('push', '--quiet', '--no-verify', 'origin', 'main');
    commit();

    expect(push('main:new')).toEqual(PASSED);
    expect(push('main')).toEqual(PASSED);
  });

  it('checks a forced push over a remote commit this repository does not hold', () => {
    commit();
    push('main');
    const clone = join(root, 'clone');
    git('clone', '--quiet', remote, clone);
    git(
      '-C',
      clone,
      '-c',
      'user.name=Bo',
      '-c',
      'user.email=bo@work.example',
      'commit',
      '-qm',
      'x',
      '--allow-empty',
    );
    git('-C', clone, 'push', '--quiet', 'origin', 'main');
    const hash = commit('plan.md', { author: OTHER });

    expect(push('--force', 'main')).toEqual(refused(foreign(hash)));
  });

  it.each(['.msg-local.json', '.env', 'docs/.env.work'])(
    'refuses a commit that adds or changes %s, not one that deletes it',
    (path) => {
      const added = commit(path);
      expect(push('main')).toEqual(refused(secret(added, path)));

      git('push', '--quiet', '--no-verify', 'origin', 'main');
      const changed = commit(path);
      expect(push('main')).toEqual(refused(secret(changed, path)));

      git('reset', '--quiet', '--hard', 'origin/main');
      git('rm', '--quiet', path);
      git('commit', '--quiet', '--message', 'delete');
      expect(push('main')).toEqual(PASSED);
    },
  );

  it('refuses an address that does not go through the sshHost', () => {
    write('home.yml', `git:\n  email: ${EMAIL}\n  sshHost: "github-work"\n`);
    const hash = commit();
    // Run directly: a real push would connect to the address first.
    const run = (address: string) =>
      result(
        spawnSync(join(home, '.git', 'hooks', 'pre-push'), ['origin', address], {
          cwd: home,
          input: `refs/heads/main ${git('rev-parse', hash)} refs/heads/main ${'0'.repeat(40)}\n`,
          encoding: 'utf8',
        }),
      );
    const line = (address: string) =>
      `msg: push refused — the push goes to ${address}, this home pushes through git@github-work:`;
    const plain = 'git@github.com:acme/plans.git';
    const alias = 'git@github-work:acme/plans.git';

    git('remote', 'set-url', 'origin', plain);
    expect(run(plain)).toEqual(refused(line(plain)));

    git('config', 'url.git@github-work:.insteadOf', 'git@github.com:');
    expect(run(alias)).toEqual(PASSED);

    const pushUrl = 'https://github.com/acme/plans.git';
    git('config', 'remote.origin.pushurl', pushUrl);
    expect(run(pushUrl)).toEqual(refused(line(pushUrl)));
  });

  it('lets a deletion through unchecked, but checks a branch pushed with it', () => {
    commit();
    push('main', 'main:one', 'main:two', 'main:three');

    const hash = commit('plan.md', { author: OTHER });
    expect(push(':one', 'main')).toEqual(refused(foreign(hash)));

    git('config', 'user.email', OTHER);
    expect(push(':two')).toEqual(PASSED);

    rmSync(join(home, 'home.yml'));
    expect(push(':three')).toEqual(PASSED);
    expect(inRemote('refs/heads/three')).toBe('');
  });

  it('prints one line for each reason', () => {
    const hash = commit('.env', { author: OTHER });

    expect(push('main')).toEqual(refused(foreign(hash), secret(hash, '.env')));
  });
});
