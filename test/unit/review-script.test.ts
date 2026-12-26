import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { DEFAULT_AUTOPILOT, readAutopilot } from '../../src/core/autopilot';
import { SKILLS_DIR } from '../../src/core/templates';
import {
  buildReview,
  checkPlaces,
  commandList,
  countSentences,
  diffAnchor,
  findProject,
  isTest,
  looksSecret,
  parseAnswers,
  parsePicks,
  parsePlace,
  parseReview,
  parseTarget,
  readManifest,
  reportText,
  sortFindings,
  splitText,
} from '../../plugin/skills/code-review/review.mjs';
import { reviewEnv } from '../tools/review-env';

const folder = join(SKILLS_DIR, 'code-review');
const file = (name: string) => readFileSync(join(folder, name), 'utf8');

const finding = (over = {}) => ({
  id: 'F1',
  group: 'must-fix',
  kind: 'bug',
  place: 'a.txt:1',
  problem: 'It breaks.',
  solution: 'Mend it.',
  affects: 'All of it.',
  evidence: 'seen',
  ...over,
});

describe('/msg:code-review', () => {
  it('names the tier of each agent', () => {
    const text = file('SKILL.md');
    for (const [agent, tier] of [
      ['scout', 'light'],
      ['reviewer', 'heavy'],
      ['validator', 'standard'],
    ] as const) {
      expect(text).toContain(`**Spawn the ${agent}** at the \`${tier}\` tier`);
    }
  });

  it('accepts the example of each brief', () => {
    const example = (name: string) =>
      /```\n((?:Feature|F1 {2}confirmed|rule {2})[\s\S]*?)```/.exec(file(name))![1]!;
    expect(parseReview(example('reviewer-brief.md')).errors).toEqual([]);
    expect(parsePicks(example('scout-brief.md'))).toMatchObject({ dropped: 0 });
    expect(
      parseAnswers(example('validator-brief.md'), ['F1', 'F2', 'F3', 'F4', 'F5']).errors,
    ).toEqual([]);
  });
});

describe('parseTarget', () => {
  it.each([
    [undefined, { kind: 'worktree' }],
    ['#12', { kind: 'pull', ask: '12', number: 12 }],
    ['https://github.com/a/b/pull/12/files', { kind: 'pull', number: 12 }],
    ['feat/04-x', { kind: 'branch', name: 'feat/04-x' }],
    ['a..b', { kind: 'range', base: 'a', head: 'b', fromMergeBase: false }],
    ['v1.2...', { kind: 'range', base: 'v1.2', head: 'HEAD', fromMergeBase: true }],
  ])('reads %s', (text, expected) => {
    expect(parseTarget(text)).toMatchObject(expected);
  });
});

describe('findProject', () => {
  let root: string;
  let bin: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'msg-find-project-'));
    bin = join(root, 'bin');
    mkdirSync(bin);
    for (const [name, value] of Object.entries(reviewEnv(root, bin))) vi.stubEnv(name, value);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(root, { recursive: true, force: true });
  });

  it('gives the reason when `msg` is missing', () => {
    expect(findProject(root)).toEqual({ folder: null, reason: '`msg` is not on the `PATH`' });
  });

  it('gives the first line of what `msg` says when it refuses', () => {
    const refuse = '#!/bin/sh\nprintf "error: not here\\nmore\\n" >&2\nexit 1\n';
    writeFileSync(join(bin, 'msg'), refuse, { mode: 0o755 });
    expect(findProject(root)).toEqual({ folder: null, reason: 'not here' });
  });
});

describe('reportText', () => {
  it('gives why no project was found when round one failed twice', () => {
    const state = {
      changed: [],
      leftOut: [],
      noProject: 'not here',
      review: { status: 'failed', found: ['no report'] },
      validate: { status: 'waiting', found: [] },
    } as unknown as Parameters<typeof reportText>[0];

    expect(reportText(state, false)).toContain(
      '**No msg project was found:** not here. The review used no project rules.',
    );
  });
});

describe('the manifest', () => {
  it.each([
    'checks: [npm test, npm run typecheck] # both',
    'checks: [npm test, "node -e \'a, b\'"]',
    'checks: make check',
    'ending: leave-branches',
  ])('reads `%s` as msg check does', (line) => {
    const text = `areas:\n  Naming: docs/naming.md\n\nautopilot:\n  ${line}\n`;
    const read = readAutopilot(text);
    const expected = read.ok ? read.settings.checks : DEFAULT_AUTOPILOT.checks;
    const manifest = readManifest(text);
    expect(commandList(manifest.autopilot!.checks ?? '')).toEqual(expected);
    expect(manifest.areas).toEqual({ Naming: 'docs/naming.md' });
  });

  it('refuses a list it cannot read', () => {
    expect(() => commandList('[npm test')).toThrow(/not a list/);
  });
});

describe('parseReview', () => {
  const report = (block: string) => `Feature  x\nRan  nothing\n${block}`;
  const block = (group: string, kind: string, affects = 'a −1 line', id = 'F1') =>
    `${id}  ${group}  ${kind}  a.txt:1\nproblem  p\nsolution  s\naffects  ${affects}\nevidence  e\n`;
  const good = block('remove', 'mvp');

  it.each([
    ['F1  optional  mvp  a.txt:1\nproblem  p\nsolution  s\naffects  a\nevidence  e', /group/],
    ['F1  remove  style  a.txt:1\nproblem  p\nsolution  s\naffects  a\nevidence  e', /kind/],
    ['F1  remove  mvp  a.txt\nproblem  p\nsolution  s\naffects  a\nevidence  e', /place/],
    ['F2  remove  mvp  a.txt:1\nproblem  p\nsolution  s\naffects  a\nevidence  e', /numbered/],
    ['F1  remove  mvp  a.txt:1\nproblem  p\nsolution  s\naffects  a', /no `evidence`/],
    [
      'F1  remove  mvp  a.txt:1\nproblem  One. Two.\nsolution  s\naffects  a\nevidence  e',
      /one sentence/,
    ],
    [
      'F1  remove  mvp  a.txt:1\nproblem  p\nwrapped\nsolution  s\naffects  a\nevidence  e',
      /no field/,
    ],
    ['F1  remove  mvp  a.txt:1\nproblem  p\naffects  a\nevidence  e', /no `solution`/],
    [good.replace('solution  s', 'solution  One. Two.'), /`solution` is more than one/],
    [good.replace('solution  s', 'solution  `s'), /never closed/],
    [`${good}findings none`, /both/],
    [block('should-fix', 'bug'), /`should-fix` finding has another kind/],
    [block('must-fix', 'duplication'), /outside the group `should-fix`/],
    [block('remove', 'docs-accuracy'), /outside the group `should-fix`/],
    [block('remove', 'mvp', 'a'), /lines its fix saves/],
    [block('should-fix', 'duplication', '−106 lines in `a.txt`'), /lines its fix saves/],
    [block('remove', 'mvp', 'a, lines 1-106 lines'), /lines its fix saves/],
    ['', /neither/],
  ])('refuses %j', (block, message) => {
    const { errors } = parseReview(report(block));
    expect(errors.map(({ text }) => text).join('\n')).toMatch(message);
  });

  it.each([
    [
      'the two kinds of `should-fix`',
      block('should-fix', 'duplication') + block('should-fix', 'docs-accuracy', 'a', 'F2'),
    ],
    [
      '`type-safety` and `edge-case`',
      block('must-fix', 'type-safety', 'a') + block('must-fix', 'edge-case', 'a', 'F2'),
    ],
    ...['−106 lines', '-106 lines', '1 line', '−0 lines', '−106 lines.'].map((saved) => [
      `the count \`${saved}\``,
      block('remove', 'mvp', `a ${saved}`),
    ]),
  ])('accepts %s', (_what, blocks) => {
    expect(parseReview(report(blocks!)).errors).toEqual([]);
  });

  it('counts sentences without tripping on names and abbreviations', () => {
    expect(countSentences('When `a. B` fails, e.g. On retry, it stops.')).toBe(1);
    expect(countSentences('It fails at 1.5 seconds.')).toBe(1);
    expect(countSentences('It fails. Then it hangs.')).toBe(2);
  });
});

describe('parseAnswers', () => {
  it.each([
    ['F1  confirmed\nproof  p', /no group/],
    ['F1  refuted', /no `proof`/],
    ['F1  refuted\nproof  p\nF1  refuted\nproof  p', /twice/],
    ['F1  refuted\nproof  p\nF9  refuted\nproof  p', /no finding has/],
    ['F1  refuted\nproof  p\nsolution  s', /only a `confirmed` answer has a `solution`/],
    ['F1  confirmed  remove\nproof  p\nsolution  One. Two.', /more than one sentence/],
    ['F1  confirmed  remove\nproof  p\nsolution  `s', /never closed/],
    ['', /no answer/],
  ])('refuses %j', (text, message) => {
    expect(
      parseAnswers(text, ['F1'])
        .errors.map((error) => error.text)
        .join('\n'),
    ).toMatch(message);
  });
});

it('takes a `proof` of two sentences and refuses one of three', () => {
  const errors = (proof: string) =>
    parseAnswers(`F1  refuted\nproof  ${proof}`, ['F1']).errors.map((error) => error.text);
  expect(errors('I removed it. All 3 tests pass.')).toEqual([]);
  expect(errors('I removed it. I ran the tests. All 3 pass.')).toEqual([
    'a `proof` is more than two sentences',
  ]);
});

it('takes one `evidence` line for an answer and refuses two', () => {
  const errors = (lines: string) =>
    parseAnswers(`F1  refuted\nproof  p\n${lines}`, ['F1']).errors.map((error) => error.text);
  expect(errors('evidence  the trace')).toEqual([]);
  expect(errors('evidence  the trace\nevidence  more of it')).toEqual([
    'an answer has two `evidence` lines',
  ]);
});

it('accepts `should-fix` as the group of an answer', () => {
  const { errors, answers } = parseAnswers('F1  confirmed  should-fix\nproof  p', ['F1']);
  expect(errors).toEqual([]);
  expect(answers).toMatchObject([{ group: 'should-fix' }]);
});

describe('sortFindings', () => {
  it.each([
    ['must-fix', 'confirmed', 'must-fix', 'confirmed'],
    ['remove', 'confirmed', 'remove', 'confirmed'],
    ['must-fix', 'confirmed', 'optional', 'divergence'],
    ['must-fix', 'confirmed', 'remove', 'divergence'],
    ['must-fix', 'refuted', '', 'divergence'],
    ['must-fix', 'unproven', '', 'divergence'],
    ['remove', 'confirmed', 'must-fix', 'divergence'],
    ['remove', 'confirmed', 'optional', 'nowhere'],
    ['remove', 'refuted', '', 'nowhere'],
    ['remove', 'unproven', '', 'nowhere'],
  ])('%s, then %s %s → %s', (group, answer, second, where) => {
    const sorted = sortFindings(
      [finding({ group })],
      [{ id: 'F1', answer, group: second, proof: 'p' }],
    );
    expect(sorted.confirmed).toEqual(where === 'confirmed' ? ['F1'] : []);
    expect(sorted.divergence).toEqual(where === 'divergence' ? ['F1'] : []);
  });

  it('drops a reported `should-fix` that the validator does not stand behind', () => {
    const verdicts = ['confirmed  optional', 'refuted', 'unproven'];
    const blocks = verdicts.map(
      (_verdict, at) =>
        `F${at + 1}  should-fix  docs-accuracy  a.txt:1\nproblem  p\nsolution  s\naffects  a\nevidence  e\n`,
    );
    const { errors, findings } = parseReview(`Feature  x\nRan  nothing\n${blocks.join('')}`);
    expect(errors).toEqual([]);
    const { answers } = parseAnswers(
      verdicts.map((verdict, at) => `F${at + 1}  ${verdict}\nproof  p\n`).join(''),
      findings.map(({ id }) => id),
    );
    expect(sortFindings(findings, answers)).toEqual({ confirmed: [], divergence: [] });
  });
});

describe('splitText', () => {
  it('cuts at line ends, loses nothing and keeps every part within the limit', () => {
    const text = `${'short line\n'.repeat(30)}${'é🎉'.repeat(100)}\nlast`;
    const parts = splitText(text, 100);
    expect(parts.join('')).toBe(text);
    expect(parts[0]).toMatch(/line\n$/);
    for (const part of parts) expect(Buffer.byteLength(part)).toBeLessThanOrEqual(100);
  });
});

it('drops a line of the scout that is no place', () => {
  const { picks, dropped } = parsePicks(
    'rule  `code/a.md:3-9`\nlooks fine to me\ncode  /etc/passwd:1\n',
  );
  expect(picks).toEqual([{ label: 'rule', path: 'code/a.md', start: 3, end: 9, base: false }]);
  expect(dropped).toBe(2);
});

it('tells a test from the code it tests', () => {
  for (const path of [
    'test/a.ts',
    'src/a.test.tsx',
    'pkg/__tests__/a.js',
    'x/test_a.py',
    'a_test.go',
  ]) {
    expect(isTest(path), path).toBe(true);
  }
  for (const path of ['src/latest.ts', 'src/contest/a.ts', 'src/testing.ts']) {
    expect(isTest(path), path).toBe(false);
  }
});

it('knows a file that looks like a secret', () => {
  for (const path of ['.env', 'a/.env.local', 'key.pem', 'id_ed25519', 'credentials.json']) {
    expect(looksSecret(path), path).toBe(true);
  }
  for (const path of ['.env.example', '.envrc.md', 'src/secrets.ts', 'monkey.ts']) {
    expect(looksSecret(path), path).toBe(false);
  }
});

describe('places in a real diff', () => {
  let dir: string;
  let code: { dir: string; env: Record<string, string>; base: string; head: string };
  const numbered = (from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, index) => `line ${from + index}\n`).join('');

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'msg-review-places-'));
    const git = (...args: string[]) => {
      const who = [
        '-c',
        'user.name=t',
        '-c',
        'user.email=t@localhost',
        '-c',
        'commit.gpgsign=false',
      ];
      const result = spawnSync('git', [...who, ...args], { cwd: dir, encoding: 'utf8' });
      if (result.status !== 0) throw new Error(result.stderr);
      return result.stdout.trim();
    };
    const commit = () => {
      git('add', '-A');
      git('commit', '-q', '-m', 'x');
      return git('rev-parse', 'HEAD');
    };
    git('init', '-q');
    writeFileSync(join(dir, 'a.txt'), numbered(1, 40));
    writeFileSync(join(dir, 'moved.txt'), numbered(1, 40));
    writeFileSync(join(dir, 'gone.txt'), numbered(1, 3));
    const base = commit();
    // Line 20 changes, lines 30 and 31 go.
    writeFileSync(
      join(dir, 'a.txt'),
      `${numbered(1, 19)}changed\n${numbered(21, 29)}${numbered(32, 40)}`,
    );
    renameSync(join(dir, 'moved.txt'), join(dir, 'new name.txt'));
    writeFileSync(join(dir, 'new name.txt'), `${numbered(1, 40)}tail\n`);
    rmSync(join(dir, 'gone.txt'));
    code = { dir, env: {}, base, head: commit() };
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it.each([
    ['a changed line', 'a.txt:20', { path: 'a.txt', line: 20, side: 'RIGHT' }],
    ['a line beside one', 'a.txt:22', { path: 'a.txt', line: 22, side: 'RIGHT' }],
    ['a line far from any', 'a.txt:5', null],
    ['a range that leaves the diff', 'a.txt:1-20', { start_line: 17, line: 20, side: 'RIGHT' }],
    ['a removed range', 'base:a.txt:30-31', { start_line: 30, line: 31, side: 'LEFT' }],
    ['a kept line of the old version', 'base:a.txt:29', null],
    ['a removed file', 'gone.txt:2', { path: 'gone.txt', line: 2, side: 'LEFT' }],
    ['a renamed file', 'new name.txt:41', { path: 'new name.txt', line: 41, side: 'RIGHT' }],
  ])('anchors %s', (_what, place, expected) => {
    const anchor = diffAnchor(code, parsePlace(place)!);
    if (expected) expect(anchor).toMatchObject(expected);
    else expect(anchor).toBeNull();
  });

  it('puts a finding outside the diff in the body, with its place in front', () => {
    const built = buildReview(code, [{ finding: finding({ place: 'a.txt:5' }), proof: 'p' }]);
    expect(built.comments).toEqual([]);
    expect(built.body).toMatch(
      /^\*\*`a\.txt:5`\*\*\n\n<!-- msg-code-review -->\n\n## Problem Statement/,
    );
  });

  it('looks up each place and each name', () => {
    const wrong = (over: object) => checkPlaces(code, [finding(over)]).map(({ text }) => text);
    expect(wrong({ place: 'a.txt:38' })).toEqual([]);
    expect(wrong({ place: 'a.txt:41' })).toHaveLength(1);
    expect(wrong({ place: 'none.txt:1' })).toHaveLength(1);
    expect(wrong({ affects: '`a.txt:20-22`, `gone.txt`, `changed`, `line 30`' })).toEqual([]);
    expect(wrong({ affects: '`a.txt:1-99`' })).toHaveLength(1);
    expect(wrong({ solution: 'Call `addedByTheFix`.' })).toHaveLength(1);
    expect(wrong({ problem: '`Changed` is not how it is spelled.' })).toHaveLength(1);
  });
});
