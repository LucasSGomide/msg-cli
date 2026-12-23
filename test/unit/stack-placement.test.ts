import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { placeFinding } from '../../templates/skills/msg-code-review/review.mjs';

let dir: string;
let commits: string[];

const git = (...args: string[]) => {
  const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null' };
  const who = ['-c', 'user.name=t', '-c', 'user.email=t@localhost'];
  const result = spawnSync('git', [...who, ...args], { cwd: dir, encoding: 'utf8', env });
  if (result.status !== 0) throw new Error(result.stderr);
  return result.stdout.trim();
};

/** Forty lines that share no word, so that none passes for a rewrite of another. */
const lines = Array.from({ length: 40 }, (_, at) => `alpha${at + 1} beta${at + 1}`);
/** The file with some lines replaced: null removes one, a line break adds one. */
const edited = (changes: Record<number, string | null>) =>
  lines
    .flatMap((line, at) => {
      const change = changes[at + 1];
      return change === undefined ? [line] : change === null ? [] : change.split('\n');
    })
    .map((line) => `${line}\n`)
    .join('');

function write(path: string, text: string): void {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), text);
}

/** One more pull request on top: its files, or something to do in the folder. */
function pull(change: Record<string, string> | (() => void)): void {
  if (typeof change === 'function') change();
  else for (const [path, text] of Object.entries(change)) write(path, text);
  git('add', '-A');
  git('commit', '-q', '--allow-empty', '-m', 'x');
  commits.push(git('rev-parse', 'HEAD'));
}

/** Where a finding goes. The pull requests are numbered 1, 2, 3, bottom first. */
function placed(place: string, fix = place, kind = 'bug') {
  const layers = commits.slice(1).map((head, at) => ({
    dir,
    env: {},
    number: at + 1,
    base: commits[at]!,
    head,
  }));
  const finding = { id: 'F1', group: 'must-fix', kind, place, fix };
  const rest = { problem: 'p', solution: 's', affects: 'a', evidence: 'e' };
  const result = placeFinding(layers, { ...finding, ...rest });
  expect(placeFinding(layers, { ...finding, ...rest })).toEqual(result);
  return result;
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'msg-stack-place-'));
  commits = [];
  git('init', '-q');
  pull({ 'a.txt': edited({}), 'b.txt': edited({}) });
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('the pull request a finding is posted on', () => {
  it('is the one that wrote the line, with its line number there', () => {
    pull({ 'a.txt': edited({ 20: 'timeout is five seconds' }) });
    pull({ 'a.txt': edited({ 2: 'one\ntwo\nthree', 20: 'timeout is five seconds' }) });
    pull({ 'b.txt': edited({ 5: 'other' }) });
    expect(placed('a.txt:22')).toEqual({ fix: 1, origin: 1, place: 'a.txt:20' });
  });

  it('is the higher one that rewrites the line, and the first is named as the origin', () => {
    pull({ 'a.txt': edited({ 20: 'timeout is five seconds' }) });
    pull({ 'a.txt': edited({ 20: 'timeout is fifty seconds' }) });
    pull({ 'a.txt': edited({ 2: null, 20: 'timeout is fifty seconds' }) });
    expect(placed('a.txt:19')).toEqual({ fix: 2, origin: 1, place: 'a.txt:20' });
  });

  it('does not name an origin for a line that only replaced another one', () => {
    pull({ 'a.txt': edited({ 20: 'timeout is five seconds' }) });
    pull({ 'a.txt': edited({ 20: 'retry(queue, forever)' }) });
    expect(placed('a.txt:20')).toEqual({ fix: 2, origin: 2, place: 'a.txt:20' });
  });

  it.each([
    [22, 2],
    [23, 1],
  ])('counts a change of line %i beside line 20 as pull request %i', (near, fix) => {
    pull({ 'a.txt': edited({ 20: 'timeout is five seconds' }) });
    pull({ 'a.txt': edited({ 20: 'timeout is five seconds', [near]: 'other' }) });
    expect(placed('a.txt:20')).toMatchObject({ fix, origin: 1 });
  });

  it('sees a neighbouring line that a higher one removes', () => {
    pull({ 'a.txt': edited({ 20: 'timeout is five seconds' }) });
    pull({ 'a.txt': edited({ 19: null, 20: 'timeout is five seconds' }) });
    expect(placed('a.txt:19')).toEqual({ fix: 2, origin: 1, place: 'a.txt:19' });
  });

  it('is the highest one a fix in several places needs', () => {
    pull({ 'a.txt': edited({ 20: 'timeout is five seconds' }) });
    pull({ 'b.txt': edited({ 8: 'uses the timeout' }) });
    pull({ 'c.txt': 'unrelated\n' });
    expect(placed('a.txt:20', 'a.txt:20, b.txt:8')).toEqual({
      fix: 2,
      origin: 1,
      place: 'a.txt:20',
    });
  });

  it('is never below the one the problem comes from', () => {
    pull({ 'a.txt': edited({ 20: 'timeout is five seconds' }) });
    pull({ 'b.txt': edited({ 8: 'uses the timeout' }) });
    expect(placed('b.txt:8', 'a.txt:20')).toEqual({ fix: 2, origin: 2, place: 'b.txt:8' });
  });

  it('is the one that removed a line, on the old side of its diff', () => {
    pull({ 'a.txt': edited({ 2: 'one\ntwo' }) });
    pull({ 'a.txt': edited({ 2: 'one\ntwo', 20: null }) });
    pull({ 'b.txt': edited({ 5: 'other' }) });
    expect(placed('base:a.txt:20')).toEqual({ fix: 2, origin: 2, place: 'base:a.txt:21' });
  });

  it('is a higher one that changes the spot a removed line left', () => {
    pull({ 'a.txt': edited({ 20: null }) });
    pull({ 'a.txt': edited({ 20: null, 21: 'other' }) });
    expect(placed('base:a.txt:20')).toEqual({ fix: 2, origin: 1, place: 'a.txt:19' });
  });

  it('is the one that deleted the file', () => {
    pull({ 'b.txt': edited({ 5: 'other' }) });
    pull(() => rmSync(join(dir, 'a.txt')));
    pull({ 'b.txt': edited({ 5: 'again' }) });
    expect(placed('a.txt:20')).toEqual({ fix: 2, origin: 2, place: 'base:a.txt:20' });
  });

  it('follows a file that a higher one renames', () => {
    pull({ 'a.txt': edited({ 20: 'timeout is five seconds' }) });
    pull(() => renameSync(join(dir, 'a.txt'), join(dir, 'new name.txt')));
    expect(placed('new name.txt:20')).toEqual({ fix: 1, origin: 1, place: 'a.txt:20' });
  });

  it('is the top one, with no origin, when the stack never touched the lines', () => {
    pull({ 'a.txt': edited({ 20: 'x' }) });
    pull({ 'b.txt': edited({ 20: 'y' }) });
    expect(placed('a.txt:5')).toEqual({ fix: 2, origin: null, place: 'a.txt:5' });
    // The lines are old, and still the fix changes something the first one wrote.
    expect(placed('b.txt:5', 'a.txt:20')).toEqual({ fix: 1, origin: null, place: 'b.txt:5' });
  });

  describe('for a doc no pull request touches', () => {
    beforeEach(() => {
      pull({ 'c.txt': 'unrelated\n' });
      pull({ 'a.txt': edited({ 20: 'timeout is five seconds' }) });
      pull({ 'a.txt': edited({ 20: 'timeout is fifty seconds' }) });
      pull({ 'c.txt': 'still unrelated\n' });
    });

    it.each([
      ['lowest', 'docs-accuracy', 2],
      ['highest', 'bug', 3],
    ])('is the %s one that touched the code line, for the kind %s', (_, kind, fix) => {
      expect(placed('b.txt:5', 'b.txt:5, a.txt:20', kind)).toEqual({
        fix,
        origin: null,
        place: 'b.txt:5',
      });
    });
  });

  it('does not take the bracket that closes a block for the origin', () => {
    pull({ 'c.txt': 'first {\n}\n' });
    pull({ 'c.txt': 'first {\n}\nsecond {\n  body\n}\n' });
    expect(placed('c.txt:3-5')).toMatchObject({ fix: 2, origin: 2 });
  });
});
