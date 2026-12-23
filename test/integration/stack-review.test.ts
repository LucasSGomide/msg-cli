import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { getHarness, HARNESSES } from '../../src/core/harness';
import { scaffoldSkills } from '../../src/core/scaffold';

/** The skill as a project gets it, installed alone. */
let home: string;
let script: string;
let root: string;
let repo: string;
let calls: string;

const SHOP = 'https://github.com/acme/shop';
const MINE = '<!-- msg-stack-review -->\n\n## Problem\n\nold';

interface Pull {
  number: number;
  head: string;
  baseRef: string;
  title?: string;
  body?: string;
  merged?: boolean;
  state?: string;
}
interface Stub {
  pulls: Pull[];
  inStack?: boolean;
  inline?: Record<number, unknown[]>;
  reviews?: Record<number, unknown[]>;
  failOn?: number;
  moved?: number;
}

beforeAll(() => {
  home = realpathSync(mkdtempSync(join(tmpdir(), 'msg-stack-home-')));
  scaffoldSkills(home, ['msg-stack-review'], HARNESSES);
  script = join(home, getHarness('claude').skillDirectory, 'msg-stack-review/review.mjs');
});
afterAll(() => rmSync(home, { recursive: true, force: true }));

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'msg-stack-test-')));
  repo = join(root, 'work');
  calls = join(root, 'calls.log');
  for (const name of ['work', 'bin', 'out']) mkdirSync(join(root, name));
  const remote = join(root, 'acme/shop.git');
  mkdirSync(remote, { recursive: true });
  git('init', '-q', '--bare', remote);
  git('init', '-q', '-b', 'main');
  git('remote', 'add', 'origin', remote);
  write('src/queue.js', 'export function retry(n) {\n  return n < 5;\n}\n');
  write('src/old.js', 'export const legacy = 1;\nexport const unused = 2;\n');
  commit('first');
  git('push', '-q', 'origin', 'main');
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

function git(...args: string[]): string {
  const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null' };
  const who = ['-c', 'user.name=t', '-c', 'user.email=t@localhost'];
  const result = spawnSync('git', [...who, ...args], { cwd: repo, encoding: 'utf8', env });
  if (result.status !== 0) throw new Error(`git ${args.join(' ')}: ${result.stderr}`);
  return result.stdout.trim();
}

function write(path: string, text: string): void {
  mkdirSync(dirname(join(repo, path)), { recursive: true });
  writeFileSync(join(repo, path), text);
}

function commit(message: string): string {
  git('add', '-A');
  git('commit', '-q', '-m', message);
  return git('rev-parse', 'HEAD');
}

/** A `gh` that knows one stack, 30, and logs each call that would write. */
function stubGh(stub: Stub): void {
  const data = join(root, 'gh.json');
  writeFileSync(data, JSON.stringify(stub));
  writeFileSync(
    join(root, 'bin/gh'),
    `#!${process.execPath}
const fs = require('node:fs');
const stub = JSON.parse(fs.readFileSync(${JSON.stringify(data)}, 'utf8'));
const args = process.argv.slice(2);
const fail = (why) => { process.stderr.write(why); process.exit(1); };
const say = (value) => process.stdout.write(JSON.stringify(value));
const method = args.includes('-X') ? args[args.indexOf('-X') + 1] : 'GET';
const path = args.find((arg) => arg.startsWith('repos/')) ?? '';
if (args[0] === 'pr') {
  const number = Number(/(\\d+)$/.exec(args[2])[1]);
  const pull = stub.pulls.find((one) => one.number === number);
  if (!pull) fail('no pull request ' + number);
  say({
    number, url: '${SHOP}/pull/' + number, title: pull.title ?? 'Part ' + number,
    body: pull.body ?? '', state: 'OPEN', baseRefName: pull.baseRef, baseRefOid: 'f'.repeat(40),
    headRefName: 'part-' + number, headRefOid: stub.moved === number ? 'e'.repeat(40) : pull.head,
  });
} else if (args[0] !== 'api') fail('unexpected gh ' + args.join(' '));
else if (method !== 'GET') {
  const input = args[args.indexOf('--input') + 1];
  const body = args.includes('--input') ? fs.readFileSync(input === '-' ? 0 : input, 'utf8') : '';
  const number = Number(/pulls\\/(\\d+)\\//.exec(path)?.[1]);
  if (method === 'POST' && stub.failOn === number) fail('HTTP 422');
  fs.appendFileSync(${JSON.stringify(calls)}, JSON.stringify({ call: method + ' ' + path, body }) + '\\n');
  say({ html_url: '${SHOP}/pull/' + number + '#new' });
} else if (args[1] === 'user') process.stdout.write('me\\n');
else if (/\\/stacks/.test(path)) {
  if (!/stacks\\/30$|stacks\\?pull_request=\\d+$/.test(path)) fail('HTTP 404');
  const pulls = stub.pulls.map(({ number, state, merged, head }) => ({
    number, head, merged: merged ?? false, state: state ?? (merged ? 'closed' : 'open'),
  }));
  say(stub.inStack === false ? [] : [{ number: 30, pulls }]);
} else {
  const [, kind, number, what] = /(pulls|issues)\\/(\\d+)\\/(\\w+)/.exec(path);
  const items = kind === 'issues' ? [] : (what === 'reviews' ? stub.reviews : stub.inline)?.[number];
  process.stdout.write((items ?? []).map((item) => JSON.stringify(item) + '\\n').join(''));
}
`,
  );
  chmodSync(join(root, 'bin/gh'), 0o755);
}

function review(args: string[], input = '') {
  const result = spawnSync(process.execPath, [script, ...args], {
    cwd: repo,
    encoding: 'utf8',
    input,
    env: {
      ...process.env,
      GIT_CONFIG_GLOBAL: '/dev/null',
      GIT_CONFIG_SYSTEM: '/dev/null',
      PATH: `${join(root, 'bin')}:${process.env.PATH}`,
    },
  });
  return { code: result.status, out: result.stdout, err: result.stderr };
}

const sent = (): Array<{ call: string; body: string }> =>
  existsSync(calls)
    ? readFileSync(calls, 'utf8')
        .trim()
        .split('\n')
        .map((line) => JSON.parse(line))
    : [];

/** Push the checked-out commit as pull request `number`, the way GitHub keeps one. */
function push(number: number): string {
  const refs = [`HEAD:refs/pull/${number}/head`, `HEAD:refs/heads/part-${number}`];
  git('push', '-q', '-f', 'origin', ...refs);
  return git('rev-parse', 'HEAD');
}

/**
 * Three pull requests: 5 writes the limit, 6 rewrites it, 7 adds a file. After
 * that the base branch moves on.
 */
function threePulls(more: Partial<Stub> = {}): Stub {
  git('switch', '-q', '--detach');
  write('src/queue.js', 'export function retry(n) {\n  return n < 40;\n}\n');
  commit('feat: retry more');
  const five = push(5);
  write('src/queue.js', '// Retries.\nexport function retry(n) {\n  return n < 50;\n}\n');
  commit('feat: retry even more');
  const six = push(6);
  write('src/extra.js', 'export const flag = true;\n');
  commit('feat: flag');
  const seven = push(7);
  git('switch', '-q', 'main');
  write('theirs.js', 'x\n');
  commit('somebody else');
  git('push', '-q', 'origin', 'main');
  const stub: Stub = {
    pulls: [
      { number: 5, head: five, baseRef: 'main', title: 'Retry more', body: 'The API is flaky.' },
      { number: 6, head: six, baseRef: 'part-5' },
      { number: 7, head: seven, baseRef: 'part-6' },
    ],
    ...more,
  };
  stubGh(stub);
  return stub;
}

const GOAL = 'Uploads survive an outage.\n- A failed upload is tried again.\n';
const reportFile = (text: string) => /^Report file\s+(\S+)$/m.exec(text)![1]!;
const packOf = (prompt: string) =>
  [...prompt.matchAll(/^(\/\S+\/read-\S+\.md)$/gm)]
    .map(([, path]) => readFileSync(path!, 'utf8'))
    .join('');

function prepare(target = '6') {
  const args = ['prepare', target, '--stack', '--goal', '-', '--out', join(root, 'out')];
  const result = review(args, GOAL);
  expect(result.err).toBe('');
  return {
    record: /^Record\s+(\S+)$/m.exec(result.out)![1]!,
    folder: /^Run folder\s+(\S+)$/m.exec(result.out)![1]!,
    text: result.out,
  };
}

const FINDINGS = `Feature  Retries fifty times.
Ran      nothing

F1  must-fix  bug  src/queue.js:3
problem   When the API is down, \`retry\` goes on fifty times, so the worker hangs.
solution  Lower the limit of \`retry\` to five.
affects   \`src/queue.js:2-4\`.
fix       src/queue.js:3
evidence  read it

F2  remove  mvp  src/extra.js:1
problem   Nothing reads \`flag\`.
solution  Delete \`flag\`.
affects   \`src/extra.js:1\`. −1 lines
fix       src/extra.js:1
evidence  searched
`;
const ANSWERS = `F1  confirmed  must-fix
proof  Called it with 49.

F2  confirmed  remove
proof  No match.

Ran  nothing
`;

/** All the rounds, to the point where `post` can run. */
function rounds(record: string, first: string, findings = FINDINGS, answers = ANSWERS) {
  writeFileSync(reportFile(first), 'code  code/src/queue.js:1-3\n');
  const scout = review(['check-scout', record]);
  writeFileSync(reportFile(scout.out), findings);
  const one = review(['check-review', record]);
  expect(one.err).toBe('');
  if (/Skip round two/.test(one.out)) return { scout, one, two: one };
  writeFileSync(reportFile(one.out), answers);
  const two = review(['check-validate', record]);
  expect(two.err).toBe('');
  return { scout, one, two };
}

describe('msg-stack-review installed alone', () => {
  it.each(HARNESSES)('has the shared script and briefs of msg-code-review for %s', (harness) => {
    const adapter = getHarness(harness);
    const folder = join(home, adapter.skillDirectory, 'msg-stack-review');
    const shared = new URL('../../templates/skills/msg-code-review/', import.meta.url);
    for (const name of [
      'review.mjs',
      'scout-brief.md',
      'reviewer-brief.md',
      'validator-brief.md',
    ]) {
      const source = readFileSync(new URL(name, shared), 'utf8');
      expect(readFileSync(join(folder, name), 'utf8')).toBe(adapter.renderText(source));
    }
    expect(existsSync(join(folder, '../msg-code-review'))).toBe(false);
  });
});

describe('reading a stack', () => {
  it.each(['6', `${SHOP}/pull/7`, `${SHOP}/stack/30`])(
    'finds it from %s, and prints it',
    (target) => {
      threePulls();
      const { out } = review(['stack', target]);
      expect(out).toContain('Stack 30, 3 open pull request(s), bottom first.');
      expect(out).toContain('======== #5 Retry more ========\n\nThe API is flaky.');
      expect(out.indexOf('#5')).toBeLessThan(out.indexOf('#7'));
    },
  );

  it('reviews from where the stack left the base branch to the top, with every text', () => {
    threePulls();
    const { folder, text } = prepare(`${SHOP}/stack/30`);
    const diff = readFileSync(join(folder, 'change.diff'), 'utf8');
    expect(diff).toContain('-  return n < 5;');
    expect(diff).toContain('+  return n < 50;');
    expect(diff).toContain('src/extra.js');
    expect(diff).not.toContain('theirs.js');
    expect(readFileSync(join(folder, 'pr-5.md'), 'utf8')).toContain('The API is flaky.');
    expect(text).toContain('- A failed upload is tried again.');
  });

  it('leaves out a merged pull request, also when its own commits are still below', () => {
    const stub = threePulls();
    // Merged by squashing: `main` has the change, and not the commit.
    git('merge', '-q', '--squash', stub.pulls[0]!.head);
    commit('Retry more (#5)');
    git('push', '-q', 'origin', 'main');
    stub.pulls[0]!.merged = true;
    stub.pulls[1]!.baseRef = 'main';
    stubGh(stub);
    const { folder, text } = prepare();
    expect(text).toContain('Merged      #5, left out');
    expect(readFileSync(join(folder, 'change.diff'), 'utf8')).toContain('-  return n < 40;');
    expect(existsSync(join(folder, 'pr-5.md'))).toBe(false);
  });

  it('stops, and leaves nothing behind, when the stack cannot be reviewed', () => {
    const stub = threePulls();
    const stops = (message: string, change: Partial<Stub>) => {
      stubGh({ ...stub, ...change });
      const { code, err } = review(['stack', '6']);
      expect(code).toBe(1);
      expect(err).toContain(message);
    };
    stops('#6 is in no stack: review it with the msg-code-review skill', { inStack: false });
    const [five, six, seven] = stub.pulls as [Pull, Pull, Pull];
    stops('every pull request of the stack is merged', {
      pulls: stub.pulls.map((pull) => ({ ...pull, merged: true })),
    });
    stops('#6 is closed and not merged', { pulls: [five, { ...six, state: 'closed' }, seven] });

    git('switch', '-q', '--detach', five.head);
    write('src/late.js', 'x\n');
    commit('a fix the ones above do not have');
    stops('#6 does not contain the commits of #5', {
      pulls: [{ ...five, head: push(5) }, six, seven],
    });
    const out = join(root, 'out');
    const late = review(['prepare', '6', '--stack', '--goal', 'x', '--out', out]);
    expect(late.err).toContain('rebase #6 first');
    const bare = review(['prepare', '6', '--stack', '--out', out]);
    expect(bare.err).toContain('--stack needs --goal');
    expect(spawnSync('ls', [out], { encoding: 'utf8' }).stdout).toBe('');
  });
});

describe('the rounds of a stack', () => {
  it('tells the reviewer and the validator that it is one, and asks for the fix places', () => {
    threePulls();
    const { record, text } = prepare();
    expect(packOf(text)).not.toContain('# This change is a stack');
    writeFileSync(reportFile(text), '');
    const scout = review(['check-scout', record]);
    const pack = packOf(scout.out);
    expect(pack).toContain('# This change is a stack of pull requests');
    expect(pack).toContain('- #5 Retry more\n- #6 Part 6\n- #7 Part 7');

    const draft = reportFile(scout.out);
    const check = (from: string, to: string) => {
      writeFileSync(draft, FINDINGS.replace(from, to));
      return review(['check-draft', draft]).err;
    };
    expect(check('fix       src/queue.js:3\n', '')).toContain('no `fix` line');
    expect(check('fix       src/queue.js:3', 'fix  lower the limit')).toContain('more than places');
    expect(check('fix       src/queue.js:3', 'fix  src/queue.js:3, src/queue.js:99')).toContain(
      'F1: there is no `src/queue.js:99`',
    );
    expect(check('', '')).toBe('');
    const one = review(['check-review', record]);
    expect(packOf(one.out)).toContain('fix  src/queue.js:3');
    expect(packOf(one.out)).toContain('# This change is a stack of pull requests');
  });

  it('accepts the example of its brief', () => {
    threePulls();
    const { record, text } = prepare();
    writeFileSync(reportFile(text), '');
    const draft = reportFile(review(['check-scout', record]).out);
    const brief = readFileSync(join(dirname(script), 'stack-brief.md'), 'utf8');
    const example = /```\n([\s\S]*?)```/.exec(brief)![1]!;
    writeFileSync(draft, `Feature  x\nRan  nothing\n${example}`);
    // Its places are not in this code, and that is all that is wrong with it.
    const problems = review(['check-draft', draft]).err.match(/^- .*/gm)!;
    for (const line of problems) expect(line).toMatch(/^- F1: /);
  });
});

describe('posting a stack', () => {
  const old = (number: number, id: number, body = MINE, more = {}) => ({
    id,
    user: { login: 'me' },
    body,
    html_url: `${SHOP}/pull/${number}#r${id}`,
    path: 'src/far.js',
    line: 400,
    ...more,
  });

  it('sends each finding once, where its fix causes no conflict, and cleans the whole stack', () => {
    const stub = threePulls({
      inline: { 5: [old(5, 1), old(5, 2, '<!-- msg-code-review -->\nsingle')], 7: [old(7, 3)] },
      reviews: { 5: [old(5, 9)] },
    });
    const { record, text } = prepare();
    rounds(record, text);
    const dry = review(['post', record, '--dry-run']);
    expect(dry.out).toContain(`${SHOP}/pull/5 would get no review.`);
    expect(sent()).toEqual([]);

    expect(review(['post', record]).err).toBe('');
    expect(sent().map(({ call }) => call)).toEqual([
      'POST repos/acme/shop/pulls/6/reviews',
      'POST repos/acme/shop/pulls/7/reviews',
      'DELETE repos/acme/shop/pulls/comments/3',
      'DELETE repos/acme/shop/pulls/comments/1',
      'PUT repos/acme/shop/pulls/5/reviews/9',
    ]);
    const [six, seven] = sent().map(({ body }) => (body ? JSON.parse(body) : null));
    expect(six).toMatchObject({ commit_id: stub.pulls[1]!.head, event: 'COMMENT' });
    expect(six.comments).toHaveLength(1);
    expect(six.comments[0]).toMatchObject({ path: 'src/queue.js', line: 3, side: 'RIGHT' });
    expect(six.comments[0].body).toMatch(/^<!-- msg-stack-review -->\n/);
    expect(six.comments[0].body).toContain(
      'so the worker hangs.\n\n## Proposed Solution\n\nLower the limit of `retry` to five.\n\n**Where to fix:** the issue comes from #5, but fixing it here, in #6, avoids conflicts: this pull request changes the same lines.\n\n<details>',
    );
    expect(six.comments[0].body).toContain('Line numbers are those of #7, the top of the stack.');
    expect(seven.comments[0]).toMatchObject({ path: 'src/extra.js', line: 1 });
    expect(seven.comments[0].body).not.toMatch(/Where to fix|Line numbers/);

    expect(review(['report', record]).out).toBe(`**Posted:** 1 must-fix, 1 remove

**#6** — ${SHOP}/pull/6#new

- **F1 · must-fix · bug · \`src/queue.js:3\`** — When the API is down, \`retry\` goes on fifty times, so the worker hangs. Comes from #5.

**#7** — ${SHOP}/pull/7#new

- **F2 · remove · mvp · \`src/extra.js:1\`** — Nothing reads \`flag\`.

**Divergence:** none
`);
  });

  it('puts a line outside the diff of its pull request in the body', () => {
    threePulls();
    const { record, text } = prepare();
    const findings = FINDINGS.replace('bug  src/queue.js:3', 'bug  src/old.js:1');
    rounds(record, text, findings);
    review(['post', record]);
    const body = JSON.parse(sent()[0]!.body);
    expect(sent()[0]!.call).toContain('pulls/6/');
    expect(body.comments).toEqual([]);
    expect(body.body).toMatch(/^\*\*`src\/old\.js:1`\*\*/);
  });

  it('removes what an earlier run left when there is nothing to report any more', () => {
    threePulls({ inline: { 6: [old(6, 4)] } });
    const { record, text } = prepare();
    rounds(record, text, 'Feature  x\nRan  nothing\nfindings none\n');
    expect(review(['post', record]).err).toBe('');
    expect(sent().map(({ call }) => call)).toEqual(['DELETE repos/acme/shop/pulls/comments/4']);
    expect(review(['report', record]).out).toContain('**Posted:** nothing — no confirmed finding');
  });

  it('posts nothing anywhere when any head moved, also of one without a finding', () => {
    const stub = threePulls();
    const { record, text } = prepare();
    rounds(record, text);
    stubGh({ ...stub, moved: 5 });
    expect(review(['post', record]).err).toContain('/pull/5 has new commits');
    expect(sent()).toEqual([]);
  });

  it('stops when a review cannot be sent, and the report says which one got through', () => {
    threePulls({ failOn: 7, inline: { 5: [old(5, 1)] } });
    const { record, text } = prepare();
    rounds(record, text);
    expect(review(['post', record]).err).toContain('the posting stopped part way');
    expect(sent().map(({ call }) => call)).toEqual(['POST repos/acme/shop/pulls/6/reviews']);
    const { out } = review(['report', record]);
    expect(out).toMatch(/^\*\*Posted:\*\* only a part — sending to \S+\/pull\/7 failed/);
    expect(out).toContain(`**#6** — ${SHOP}/pull/6#new`);
    expect(out).toContain('**#7** — not posted');
  });

  it('asks about the comments of every pull request, by their own line numbers', () => {
    const ana = { user: { login: 'ana' }, path: 'src/queue.js', line: 2 };
    threePulls({
      inline: {
        5: [old(5, 1, 'Forty is a lot.', ana)],
        6: [old(6, 2, 'And fifty more so.', ana)],
      },
    });
    const { record, text } = prepare();
    const { two } = rounds(record, text);
    expect(two.out).toContain('C1  ana in #5 on src/queue.js:2');
    expect(two.out).toContain('C2  ana in #6 on src/queue.js:2');
    expect(review(['post', record, '--said', 'F1=C1']).err).toBe('');
    expect(sent().map(({ call }) => call)).toEqual(['POST repos/acme/shop/pulls/7/reviews']);
    expect(review(['report', record]).out).toContain(`Already said: F1 — ${SHOP}/pull/5#r1`);
  });
});
