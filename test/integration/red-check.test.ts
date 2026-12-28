import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Refusal } from '../../src/core/git';
import { recover, redCheck, testFiles, type RedCheck } from '../../src/core/red-check';
import { quoted } from '../../src/core/run';
import { fingerprint } from '../../src/core/tree';

const STASH = 'msg red check 03/02';
const NEW_FILE = 'src/new dir/with space.js';

let root: string;
let repo: string;

const git = (...args: string[]) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' });
const write = (path: string, text: string) => {
  mkdirSync(dirname(join(repo, path)), { recursive: true });
  writeFileSync(join(repo, path), text);
};

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'msg-red-')));
  vi.stubEnv('HOME', join(root, 'user'));
  vi.stubEnv('MSG_HOMES', join(root, 'homes'));
  vi.stubEnv('GIT_CONFIG_GLOBAL', join(root, 'gitconfig'));
  vi.stubEnv('GIT_CONFIG_NOSYSTEM', '1');
  writeFileSync(join(root, 'gitconfig'), '[user]\n\tname = Machine\n\temail = m@me.example\n');

  repo = join(root, 'shop');
  mkdirSync(repo);
  git('init', '--quiet', '--initial-branch', 'main');
  write('src/links.js', 'old\n');
  write('src/old.js', 'old\n');
  write('src/moved.js', 'moved\n');
  write('test/links.test.js', 'old test\n');
  git('add', '--all');
  git('commit', '--quiet', '--message', 'chore: start');
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(root, { recursive: true, force: true });
});

/**
 * A test command that passes only when the new file of the change is there. Each
 * run adds one line to `seen`: the files it was given, and what the tree held.
 */
function runner(noise = 0): string {
  const script = join(root, 'runner.js');
  writeFileSync(
    script,
    `const { appendFileSync, existsSync, readFileSync } = require('node:fs');
const has = (path) => existsSync(path);
appendFileSync(${JSON.stringify(join(root, 'seen'))}, JSON.stringify({
  given: process.argv.slice(2),
  links: readFileSync('src/links.js', 'utf8'),
  old: has('src/old.js'), moved: has('src/moved.js'), renamed: has('src/renamed.js'),
  fixture: has('test/fixtures/list.json'), added: has(${JSON.stringify(NEW_FILE)}),
}) + '\\n');
process.stdout.write('x'.repeat(${noise}) + '\\n');
if (!has(${JSON.stringify(NEW_FILE)})) { console.log('FAIL the new file is missing'); process.exit(1); }
`,
  );
  return `node ${quoted(script)}`;
}

const seen = () =>
  readFileSync(join(root, 'seen'), 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line) as Record<string, unknown>);

const check = (test: string, more: Partial<RedCheck> = {}) =>
  redCheck({ repo, test, stash: STASH, log: join(root, 'red.log'), ...more });

/** A change of every kind: an edit, a deletion, a staged rename, new files, a test and its fixture. */
function change(): void {
  write('src/links.js', 'new\n');
  rmSync(join(repo, 'src/old.js'));
  git('mv', 'src/moved.js', 'src/renamed.js');
  write(NEW_FILE, 'new\n');
  write('test/links.test.js', 'new test\n');
  write('test/fixtures/list.json', '[]\n');
}

describe('redCheck', () => {
  it('runs the tests with the change set aside, then puts every part of it back as it was', () => {
    // A stash of the person's own, which is never touched.
    write('src/links.js', 'mine\n');
    git('stash', 'push', '--quiet', '--message', 'mine');
    change();
    const before = { status: git('status', '--porcelain'), print: fingerprint(repo) };
    const marks: unknown[] = [];

    const megabytes = 3 * 1024 * 1024;
    const result = check(runner(megabytes), { mark: (aside) => marks.push(aside?.stash) });

    expect(result).toEqual({
      red: { files: ['test/links.test.js'], evidence: 'FAIL the new file is missing' },
    });
    const kept = { given: ['test/links.test.js'], fixture: true };
    expect(seen()).toEqual([
      { ...kept, links: 'old\n', old: true, moved: true, renamed: false, added: false },
      { ...kept, links: 'new\n', old: false, moved: false, renamed: true, added: true },
    ]);
    expect({ status: git('status', '--porcelain'), print: fingerprint(repo) }).toEqual(before);
    expect(git('stash', 'list', '--format=%gs').trim()).toBe('On main: mine');
    expect(marks).toEqual([STASH, undefined]);
  });

  it('sets aside a new file that git was only told of', () => {
    write(NEW_FILE, 'new\n');
    write('test/links.test.js', 'new test\n');
    git('add', '--intent-to-add', NEW_FILE);

    expect(check(runner())).toMatchObject({ red: { files: ['test/links.test.js'] } });

    expect(seen().map(({ added }) => added)).toEqual([false, true]);
    expect(readFileSync(join(repo, NEW_FILE), 'utf8')).toBe('new\n');
  });

  it('refuses while a stash with its name is there, and leaves that stash and the tree alone', () => {
    write('src/links.js', 'left\n');
    git('stash', 'push', '--quiet', '--message', STASH);
    change();
    const before = fingerprint(repo);

    expect(() => check(runner())).toThrow(Refusal);

    expect(fingerprint(repo)).toBe(before);
    expect(git('stash', 'list', '--format=%gs').trim()).toBe(`On main: ${STASH}`);
  });

  it('puts the change back when the test run is stopped, and takes that as no proof', () => {
    change();
    const before = fingerprint(repo);
    const stopped = `node -e ${quoted("process.kill(process.pid, 'SIGTERM')")}`;

    expect(() => check(stopped)).toThrow(Refusal);
    expect(fingerprint(repo)).toBe(before);
    expect(git('stash', 'list')).toBe('');
  });

  it('puts back the change and what was staged after a check that was cut short', () => {
    change();
    const before = { status: git('status', '--porcelain'), print: fingerprint(repo) };
    // Where a check stands while its tests run.
    const index = git('write-tree').trim();
    git('reset', '--quiet');
    git('stash', 'push', '--quiet', '--include-untracked', '--message', STASH, '--', 'src');

    expect(recover(repo, { stash: STASH, index })).toBeUndefined();

    expect({ status: git('status', '--porcelain'), print: fingerprint(repo) }).toEqual(before);
    expect(git('stash', 'list')).toBe('');
  });

  it('sets nothing aside for a change of tests alone, which only a hotfix must show failing', () => {
    write('test/links.test.js', 'new test\n');
    write(NEW_FILE.replace('src/', 'test/'), 'new\n');
    const passes = `node -e ${quoted('process.exit(0)')}`;
    const marks: unknown[] = [];

    expect(check(passes, { mark: (aside) => marks.push(aside) })).toEqual({
      red: { skipped: 'the task changes tests only' },
    });
    expect(check(passes, { strict: true })).toMatchObject({ failed: 'not red' });
    expect(marks).toEqual([]);
  });
});

describe('testFiles', () => {
  const there = (path: string) => !path.includes('gone');

  it('keeps every changed path of a test folder in the tree, and runs the files named as tests', () => {
    const files = testFiles(
      [
        'src/links.js',
        'src/links.test.js',
        'src/gone.spec.ts',
        'test/fixtures/list.json',
        'packages/api/__tests__/helper.ts',
      ],
      there,
    );

    expect(files).toEqual({
      run: ['src/links.test.js'],
      aside: ['src/links.js'],
    });
  });

  it('neither runs nor sets aside an installed package, in a repository that does not ignore them', () => {
    const paths = ['node_modules/dep/index.js', 'packages/api/node_modules/dep/test/dep.test.js'];

    expect(testFiles([...paths, 'src/links.js', 'src/links.test.js'], there)).toEqual({
      run: ['src/links.test.js'],
      aside: ['src/links.js'],
    });
  });

  it('runs every changed file of a test folder when none is named as a test', () => {
    expect(testFiles(['src/links.js', 'tests/links.js', 'tests/gone.js'], there)).toEqual({
      run: ['tests/links.js'],
      aside: ['src/links.js'],
    });
  });
});
