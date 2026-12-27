import { execFileSync, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { HOOKS_DIR } from '../../src/core/templates';

const CLI = join(import.meta.dirname, '../../dist/cli.js');
const FLAGS = '/tmp/claude-branch-guard';
const EMAIL = 'ada@work.example';
const TOOLS = ['bash', 'basename', 'cat', 'dirname', 'grep', 'mkdir', 'sed', 'tail', 'touch'];

let root: string;
let shop: string;
let home: string;
let env: Record<string, string>;
let session: string;

/** A search path holding only the named programs, so the machine's own never answers. */
function searchPath(name: string, programs: string[]): void {
  const bin = join(root, name);
  mkdirSync(bin);
  for (const program of [...TOOLS, 'node', ...programs]) {
    if (program === 'msg') {
      const log = join(root, `${name}.log`);
      writeFileSync(
        join(bin, 'msg'),
        `#!/usr/bin/env bash\necho "$1" >>'${log}'\nexec node '${CLI}' "$@"\n`,
      );
      chmodSync(join(bin, 'msg'), 0o755);
      continue;
    }
    const found = execFileSync('bash', ['-c', `command -v ${program}`], { encoding: 'utf8' });
    symlinkSync(program === 'node' ? process.execPath : found.trim(), join(bin, program));
  }
}

function repository(name: string, registered: boolean): string {
  const folder = join(root, name);
  mkdirSync(folder, { recursive: true });
  execFileSync('git', ['init', '--quiet'], { cwd: folder, env });
  execFileSync('git', ['config', 'user.email', EMAIL], { cwd: folder, env });
  if (registered) {
    // `msg link` takes a repository that has a commit.
    const first = [
      '-c',
      'user.name=Ada',
      'commit',
      '--quiet',
      '--allow-empty',
      '--message',
      'first',
    ];
    execFileSync('git', first, { cwd: folder, env });
    msg(home, 'link', folder, '-y');
  }
  return folder;
}

function msg(cwd: string, ...args: string[]): void {
  execFileSync(process.execPath, [CLI, ...args], { cwd, env, stdio: 'pipe' });
}

function runHook(script: string, payload: object, path = 'all') {
  const { status, stdout, stderr } = spawnSync('bash', [join(HOOKS_DIR, script)], {
    cwd: root,
    env: { ...env, PATH: join(root, path) },
    input: JSON.stringify({ session_id: session, ...payload }),
    encoding: 'utf8',
  });
  return { status, stdout, stderr };
}

const edit = (cwd: string, file: string) =>
  runHook('branch-guard-pre.sh', { cwd, tool_input: { file_path: file } });
const ran = (cwd: string, command: string) =>
  runHook('branch-guard-post.sh', { cwd, tool_input: { command } });

const silent = { status: 0, stdout: '', stderr: '' };

beforeAll(() => {
  mkdirSync(FLAGS, { recursive: true });
  root = realpathSync(mkdtempSync(join(tmpdir(), 'msg-hooks-')));
  searchPath('all', ['git', 'jq', 'msg']);
  searchPath('no-jq', ['git', 'msg']);
  searchPath('no-git', ['jq', 'msg']);
  searchPath('no-msg', ['git', 'jq']);
  env = {
    PATH: join(root, 'all'),
    HOME: join(root, 'user'),
    MSG_HOMES: join(root, 'homes'),
    GIT_CONFIG_GLOBAL: join(root, 'gitconfig'),
    GIT_CONFIG_NOSYSTEM: '1',
    NPM_CONFIG_UPDATE_NOTIFIER: 'false',
    NPM_CONFIG_OFFLINE: 'true',
  };
  home = join(root, 'homes', 'work');
  msg(root, 'init', 'work', '--git-name', 'Ada', '--git-email', EMAIL, '-y');
  shop = repository('shop', true);
});

afterAll(() => rmSync(root, { recursive: true, force: true }));

// The flags live in the machine's /tmp, which live sessions and concurrent runs share.
beforeEach(() => {
  session = `hooks-test-${randomUUID()}`;
});
afterEach(() => {
  for (const file of readdirSync(FLAGS).filter((name) => name.startsWith(session))) {
    rmSync(join(FLAGS, file));
  }
});

describe('the branch guard', () => {
  it('refuses a code edit when the session has no branch', () => {
    const result = edit(shop, join(shop, 'src/core/foo.ts'));

    expect(result).toMatchObject({ status: 2, stdout: '' });
    expect(result.stderr).toContain('Branch first');
    expect(result.stderr).toContain('msg context');
    expect(result.stderr).not.toContain('CLAUDE.md');
  });

  it('refuses a relative path in an apply_patch payload', () => {
    const command = '*** Begin Patch\n*** Update File: src/app.ts\n';
    const result = runHook('branch-guard-pre.sh', { cwd: shop, tool_input: { command } });

    expect(result.status).toBe(2);
    expect(result.stderr).toContain('Branch first');
  });

  it.each([
    'lib/util.js',
    'app/main.py',
    'test/foo.test.ts',
    'tests/bar_spec.rb',
    'package.json',
    'pnpm-lock.yaml',
    'Makefile',
    'vitest.config.ts',
  ])('treats %s as code', (file) => {
    expect(edit(shop, join(shop, file)).status).toBe(2);
  });

  it.each(['docs/prompts/01-thing.md', 'README.md', 'CHANGELOG.md'])(
    'lets %s through without a branch',
    (file) => {
      expect(edit(shop, join(shop, file))).toEqual(silent);
    },
  );

  it('ignores a payload with no file_path', () => {
    expect(runHook('branch-guard-pre.sh', { cwd: shop, tool_input: {} })).toEqual(silent);
  });

  it('does nothing in a repository no home has registered', () => {
    const other = repository('unregistered', false);

    expect(edit(other, join(other, 'src/foo.ts'))).toEqual(silent);
  });

  it('does nothing in a session started inside the project folder', () => {
    const project = join(home, 'shop');

    expect(edit(project, join(project, 'src/foo.ts'))).toEqual(silent);
  });

  it('judges a path from the root of a repository kept under a folder named src', () => {
    const nested = repository('src/nested', true);

    expect(edit(nested, join(nested, 'README.md'))).toEqual(silent);
    expect(edit(nested, join(nested, 'src/foo.ts')).status).toBe(2);
  });

  it('lets an edit in the home through', () => {
    expect(edit(shop, join(home, 'shop/src/foo.ts'))).toEqual(silent);
  });

  it.each([
    ['git checkout -b feat/01', () => 'git checkout -b feat/01'],
    ['git -C <repository> switch -c', () => `git -C "${shop}" switch -c feat/01`],
  ])('lets the edit through after %s', (_, command) => {
    const file = join(shop, 'src/foo.ts');
    expect(edit(shop, file).status).toBe(2);

    expect(ran(shop, command())).toEqual(silent);

    expect(edit(shop, file)).toEqual(silent);
  });

  it.each([
    ['ran in another repository', () => [home, 'git checkout -b x']],
    ['named another repository', () => [shop, `git -C ${home} switch -c x`]],
    ['named another by a relative path', () => [shop, "git -C '../homes/work' checkout -b x"]],
    [
      'named another, beside a git command in the registered one',
      () => [shop, `git -C ${shop} status && git -C ${home} checkout -b x && git status`],
    ],
  ])('still refuses after a branch-creating command that %s', (_, where) => {
    const [cwd, command] = where() as [string, string];
    const file = join(shop, 'src/foo.ts');
    expect(edit(shop, file).status).toBe(2);

    expect(ran(cwd, command)).toEqual(silent);

    expect(edit(shop, file).status).toBe(2);
  });

  it('asks msg once in a session', () => {
    const log = join(root, 'all.log');
    rmSync(log, { force: true });

    ran(shop, 'ls');
    edit(shop, join(shop, 'src/foo.ts'));

    expect(readFileSync(log, 'utf8')).toBe('where\n');
  });

  describe.each(['branch-guard-pre.sh', 'branch-guard-post.sh'])('%s', (script) => {
    const payload = () => ({
      cwd: shop,
      tool_input: { file_path: join(shop, 'src/foo.ts'), command: 'git checkout -b x' },
    });

    it.each(['no-jq', 'no-git', 'no-msg'])('says nothing with %s', (path) => {
      expect(runHook(script, payload(), path)).toEqual(silent);
    });

    it('says nothing without a session_id', () => {
      expect(runHook(script, { ...payload(), session_id: undefined })).toEqual(silent);
    });
  });
});
