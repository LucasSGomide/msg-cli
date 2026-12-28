import { execFileSync, spawnSync } from 'node:child_process';
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { HOOKS_DIR } from '../../src/core/templates';

const CLI = join(import.meta.dirname, '../../dist/cli.js');
const EMAIL = 'ada@work.example';
const TOOLS = ['bash', 'cat', 'sed'];

let root: string;
let shop: string;
let home: string;
let env: Record<string, string>;

/** A search path holding only the named programs, so the machine's own never answers. */
function searchPath(name: string, programs: string[], msg?: string): void {
  const bin = join(root, name);
  mkdirSync(bin);
  for (const program of [...TOOLS, 'node', ...programs]) {
    if (program === 'msg') {
      writeFileSync(join(bin, 'msg'), `#!/usr/bin/env bash\n${msg ?? `exec node '${CLI}' "$@"`}\n`);
      chmodSync(join(bin, 'msg'), 0o755);
      continue;
    }
    const found = execFileSync('bash', ['-c', `command -v ${program}`], { encoding: 'utf8' });
    symlinkSync(program === 'node' ? process.execPath : found.trim(), join(bin, program));
  }
}

function git(cwd: string, ...args: string[]): void {
  execFileSync('git', args, { cwd, env, stdio: 'pipe' });
}

/** A repository on the branch `trunk`, which `msg link` then records as its target. */
function repository(name: string, registered: boolean): string {
  const folder = join(root, name);
  mkdirSync(folder, { recursive: true });
  git(folder, 'init', '--quiet', '--initial-branch=trunk');
  git(folder, 'config', 'user.email', EMAIL);
  if (registered) {
    // `msg link` takes a repository that has a commit.
    git(folder, '-c', 'user.name=Ada', 'commit', '--quiet', '--allow-empty', '--message', 'first');
    msg(home, 'link', folder, '-y');
  }
  return folder;
}

function msg(cwd: string, ...args: string[]): void {
  execFileSync(process.execPath, [CLI, ...args], { cwd, env, stdio: 'pipe' });
}

/** What msg answers, without the hook between. */
function ask(cwd: string, ...args: string[]) {
  const { status, stdout, stderr } = spawnSync(process.execPath, [CLI, ...args], {
    cwd,
    env,
    encoding: 'utf8',
  });
  return { status, stdout, stderr };
}

function runHook(payload: object | string, path = 'all', cwd = root) {
  const { status, stdout, stderr } = spawnSync('bash', [join(HOOKS_DIR, 'branch-guard-pre.sh')], {
    cwd,
    env: { ...env, PATH: join(root, path) },
    input: typeof payload === 'string' ? payload : JSON.stringify(payload),
    encoding: 'utf8',
  });
  return { status, stdout, stderr };
}

const edit = (cwd: string, file: string, path?: string) =>
  runHook({ cwd, tool_input: { file_path: file } }, path);
const patch = (cwd: string, ...lines: string[]) =>
  runHook({ cwd, tool_input: { command: ['*** Begin Patch', ...lines, ''].join('\n') } });

const silent = { status: 0, stdout: '', stderr: '' };

beforeAll(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'msg-hooks-')));
  mkdirSync(join(root, 'tmp'));
  searchPath('all', ['git', 'jq', 'msg']);
  searchPath('no-jq', ['git', 'msg']);
  searchPath('no-git', ['jq', 'msg']);
  searchPath('no-msg', ['git', 'jq']);
  // What a msg from before `msg guard` answers, and one that breaks.
  searchPath(
    'old-msg',
    ['git', 'jq', 'msg'],
    'echo "error: unknown command \\`guard\\`" >&2; exit 2',
  );
  searchPath('broken-msg', ['git', 'jq', 'msg'], 'echo "TypeError: broken" >&2; exit 1');
  // What node writes before msg's own line: a warning, the notice of a debugger.
  searchPath(
    'noisy-msg',
    ['git', 'jq', 'msg'],
    'echo "(node:1) Warning: noise" >&2; echo "error: on the target branch" >&2; exit 1',
  );
  env = {
    PATH: join(root, 'all'),
    HOME: join(root, 'user'),
    MSG_HOMES: join(root, 'homes'),
    GIT_CONFIG_GLOBAL: join(root, 'gitconfig'),
    GIT_CONFIG_NOSYSTEM: '1',
    TMPDIR: join(root, 'tmp'),
    NPM_CONFIG_UPDATE_NOTIFIER: 'false',
    NPM_CONFIG_OFFLINE: 'true',
  };
  home = join(root, 'homes', 'work');
  msg(root, 'init', 'work', '--git-name', 'Ada', '--git-email', EMAIL, '-y');
  // The home is on the branch every target here has, so only where it is lets its files through.
  git(home, 'branch', '--move', 'trunk');
  shop = repository('shop', true);
});

afterAll(() => rmSync(root, { recursive: true, force: true }));

afterEach(() => git(shop, 'checkout', '--quiet', 'trunk'));

describe('the branch guard', () => {
  it('refuses a code edit on the target branch with the sentence of msg guard', () => {
    const file = join(shop, 'src/core/foo.ts');
    const asked = ask(shop, 'guard', file);
    expect(asked).toMatchObject({ status: 1, stdout: '' });
    expect(asked.stderr).toMatch(/^error: .+\n$/);

    expect(edit(shop, file)).toEqual({
      status: 2,
      stdout: '',
      stderr: asked.stderr.slice('error: '.length),
    });
  });

  it.each([
    ['updates', '*** Update File: src/app.ts'],
    ['adds', '*** Add File: src/new/app.ts'],
    ['deletes', '*** Delete File: src/app.ts'],
    ['moves a file to', '*** Update File: notes/app.ts', '*** Move to: src/app.ts'],
    ['changes docs and', '*** Update File: README.md', '+text', '*** Add File: lib/util.js'],
  ])('refuses a patch that %s code, named from the folder of the session', (_, ...lines) => {
    expect(patch(shop, ...lines).status).toBe(2);
  });

  it('lets a patch through that changes no code, whatever its body says', () => {
    const body = ['+See src/app.ts.', '+ *** Update File: src/app.ts', '-*** Add File: lib/a.js'];

    expect(patch(shop, '*** Update File: README.md', '@@', ...body)).toEqual(silent);
  });

  it('ignores a payload that names no file', () => {
    expect(runHook({ cwd: shop, tool_input: {} })).toEqual(silent);
  });

  it.each([
    ['is not JSON', 'not json'],
    ['is no object', '[1]'],
    ['holds a tool_input that is no object', JSON.stringify({ tool_input: 'src/foo.ts' })],
  ])('says nothing when the input %s', (_, input) => {
    expect(runHook(input, 'all', shop)).toEqual(silent);
  });

  it('hands on a path with a line break or a backslash as it is', () => {
    expect(edit(shop, join(shop, 'docs/a\nsrc/b.md'))).toEqual(silent);
    expect(edit(shop, join(shop, 'docs\\nsrc/b.md'))).toEqual(silent);
    expect(edit(shop, join(shop, 'src/a\\nb.ts')).status).toBe(2);
  });

  it('takes the folder it runs in when the payload names none', () => {
    const payload = { tool_input: { file_path: 'src/foo.ts' } };

    expect(runHook(payload, 'all', shop).status).toBe(2);
    expect(runHook(payload, 'all', root)).toEqual(silent);
  });

  it('lets a code edit through on another branch, and refuses it again back on the target', () => {
    const file = join(shop, 'src/foo.ts');
    expect(edit(shop, file).status).toBe(2);

    git(shop, 'checkout', '--quiet', '-b', 'feat/01-first');
    expect(edit(shop, file)).toEqual(silent);

    git(shop, 'checkout', '--quiet', 'trunk');
    expect(edit(shop, file).status).toBe(2);
  });

  it('does nothing in a repository no home has registered', () => {
    const other = repository('unregistered', false);

    expect(edit(other, join(other, 'src/foo.ts'))).toEqual(silent);
  });

  it('refuses with the sentence of msg guard when node writes lines of its own before it', () => {
    expect(edit(shop, join(shop, 'src/foo.ts'), 'noisy-msg')).toEqual({
      status: 2,
      stdout: '',
      stderr: 'on the target branch\n',
    });
  });

  it.each(['no-jq', 'no-git', 'no-msg', 'old-msg', 'broken-msg'])(
    'says nothing with %s',
    (path) => {
      expect(edit(shop, join(shop, 'src/foo.ts'), path)).toEqual(silent);
    },
  );
});
