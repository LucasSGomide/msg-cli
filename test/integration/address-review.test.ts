import { execFileSync, spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SKILLS_DIR } from '../../src/core/templates';

let root: string;
let repo: string;
let calls: string;
let session: string;

const script = join(SKILLS_DIR, 'code-review', 'review.mjs');
const SHOP = 'https://github.com/acme/shop';
const HOOKS = join(import.meta.dirname, '../../plugin/hooks');
const CLI = join(import.meta.dirname, '../../dist/cli.js');
const FLAGS = '/tmp/claude-branch-guard';

interface Stub {
  pulls: Array<{ number: number; head: string; baseRef: string }>;
  inStack?: boolean;
  fork?: boolean;
  noResolve?: boolean;
  threads?: Record<number, unknown[]>;
  conversation?: Record<number, unknown[]>;
  reviews?: Record<number, unknown[]>;
}

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'msg-address-test-')));
  repo = join(root, 'work');
  calls = join(root, 'calls.log');
  session = `address-test-${root.slice(-6)}`;
  for (const name of ['work', 'bin', 'out']) mkdirSync(join(root, name));
  const remote = join(root, 'acme/shop.git');
  mkdirSync(remote, { recursive: true });
  git('init', '-q', '--bare', remote);
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 't');
  git('config', 'user.email', 't@localhost');
  git('remote', 'add', 'origin', remote);
  write('src/queue.js', 'export const limit = 5;\n');
  commit('first');
  git('push', '-q', 'origin', 'main');
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
  for (const kind of ['repo', 'created', 'feedback'])
    rmSync(join(FLAGS, `${session}.${kind}`), { force: true });
});

function git(...args: string[]): string {
  const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null' };
  const result = spawnSync('git', args, { cwd: repo, encoding: 'utf8', env });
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

/** A `gh` that serves the stub, and logs each call that would write. */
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
const lines = (items) => process.stdout.write((items ?? []).map((one) => JSON.stringify(one) + '\\n').join(''));
const path = args.find((arg) => arg.startsWith('repos/')) ?? '';
if (args[0] === 'pr') {
  const number = Number(/(\\d+)$/.exec(args[2])[1]);
  const pull = stub.pulls.find((one) => one.number === number) ?? fail('no pull request');
  say({
    number, url: '${SHOP}/pull/' + number, title: 'Part ' + number, body: '', state: 'OPEN',
    baseRefName: pull.baseRef, baseRefOid: 'f'.repeat(40), headRefName: 'part-' + number,
    headRefOid: pull.head, isCrossRepository: stub.fork ?? false,
  });
} else if (args.includes('-X')) {
  const body = JSON.parse(fs.readFileSync(0, 'utf8')).body;
  fs.appendFileSync(${JSON.stringify(calls)}, JSON.stringify({ path, body }) + '\\n');
  say({ html_url: '${SHOP}/new' });
} else if (args[1] === 'user') process.stdout.write('me\\n');
else if (args[1] === 'graphql' && args.some((arg) => arg.startsWith('query=mutation'))) {
  if (stub.noResolve) fail('no permission');
  const thread = args.find((arg) => arg.startsWith('thread=')).slice(7);
  fs.appendFileSync(${JSON.stringify(calls)}, JSON.stringify({ path: 'resolve', body: thread }) + '\\n');
} else if (args[1] === 'graphql') {
  lines(stub.threads?.[args.find((arg) => arg.startsWith('number=')).slice(7)]);
} else if (/\\/stacks/.test(path)) {
  const pulls = stub.pulls.map(({ number, head }) => ({ number, head, merged: false, state: 'open' }));
  if (stub.inStack === undefined) fail('gh: Not Found (HTTP 404)');
  say(stub.inStack ? [{ number: 30, pulls }] : []);
} else {
  const [, kind, number, what] = /(pulls|issues)\\/(\\d+)\\/(\\w+)/.exec(path);
  lines(kind === 'issues' ? stub.conversation?.[number] : what === 'reviews' ? stub.reviews?.[number] : []);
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
      GIT_EDITOR: 'true',
      PATH: `${join(root, 'bin')}:${process.env.PATH}`,
    },
  });
  return { code: result.status, out: result.stdout, err: result.stderr };
}

const sent = (): Array<{ path: string; body: string }> =>
  existsSync(calls)
    ? readFileSync(calls, 'utf8')
        .trim()
        .split('\n')
        .map((line) => JSON.parse(line))
    : [];

const replies = () => sent().filter(({ path }) => path !== 'resolve');

/** Push the checked-out commit as pull request `number`, the way GitHub keeps one. */
function push(number: number): string {
  git('push', '-q', 'origin', `HEAD:refs/pull/${number}/head`, `HEAD:refs/heads/part-${number}`);
  return git('rev-parse', 'HEAD');
}

interface Said {
  author: string;
  body: string;
  state?: string;
}
let nextId = 100;
const thread = (line: number | null, said: Said[], more: Record<string, unknown> = {}) => {
  const id = nextId++;
  return {
    id: `T${id}`,
    isResolved: false,
    path: 'src/queue.js',
    line,
    startLine: null,
    originalLine: 1,
    diffSide: 'RIGHT',
    comments: {
      nodes: said.map(({ author, body, state = 'SUBMITTED' }, at) => ({
        databaseId: id * 10 + at,
        state,
        body,
        url: `${SHOP}/c/${id}`,
        diffHunk: '@@ -1 +1 @@\n+old code',
        author: { login: author },
      })),
    },
    ...more,
  };
};
const plain = (id: number, author: string, body: string) => ({
  id,
  body,
  user: { login: author },
  html_url: `${SHOP}/n/${id}`,
});

/** One pull request, 5. */
function onePull(more: Partial<Stub> = {}): void {
  git('switch', '-q', '--detach');
  write('src/queue.js', 'export const limit = 40;\n');
  const head = commit('feat: five');
  push(5);
  git('switch', '-q', 'main');
  stubGh({ pulls: [{ number: 5, head, baseRef: 'main' }], inStack: false, ...more });
}

/** 5 writes the limit, 6 adds a file, and 7 rewrites the limit when asked to. */
function threePulls(more: Partial<Stub> = {}, rewrite = false): void {
  git('switch', '-q', '--detach');
  write('src/queue.js', 'export const limit = 40;\n');
  commit('feat: five');
  const five = push(5);
  write('src/six.js', 'export const six = 6;\n');
  commit('feat: six');
  const six = push(6);
  if (rewrite) write('src/queue.js', 'export const limit = 50;\n');
  write('src/seven.js', 'export const seven = 7;\n');
  commit('feat: seven');
  const seven = push(7);
  git('switch', '-q', 'main');
  stubGh({
    pulls: [
      { number: 5, head: five, baseRef: 'main' },
      { number: 6, head: six, baseRef: 'part-5' },
      { number: 7, head: seven, baseRef: 'part-6' },
    ],
    inStack: true,
    ...more,
  });
}

function start(...args: string[]) {
  const result = review(['feedback', ...args, '--out', join(root, 'out')]);
  expect(result.err).toBe('');
  return { record: /^Record\s+(\S+)$/m.exec(result.out)![1]!, text: result.out };
}

function ok(args: string[], input = ''): string {
  const result = review(args, input);
  expect(result.err).toBe('');
  return result.out;
}

const ASK = [{ author: 'ana', body: 'Too many tries.' }];

describe('feedback', () => {
  it('lists what is open, and leaves out what the author answered or somebody resolved', () => {
    onePull({
      threads: {
        5: [
          thread(1, ASK),
          thread(1, [...ASK, { author: 'me', body: 'No.' }, { author: 'ana', body: 'Why?' }]),
          thread(1, [{ author: 'ana', body: 'Settled.' }], { isResolved: true }),
          thread(null, [{ author: 'ana', body: 'On old code.' }]),
          thread(1, [{ author: 'me', body: 'A draft.', state: 'PENDING' }]),
          // A finding of a review skill, which posts as the author.
          thread(1, [{ author: 'me', body: '<!-- msg-code-review -->\n\nFinding.' }]),
        ],
      },
    });
    const { text } = start('5');
    expect(text.match(/^## C\d+.*$/gm)).toEqual([
      '## C1 · ana · src/queue.js:1',
      '## C2 · ana · src/queue.js:1 (outdated)',
      '## C3 · me · src/queue.js:1',
    ]);
    expect(text).toMatch(/you already replied:\n- \S+ — ana wrote after your reply/);
    expect(text).toContain('Left out: 1 resolved.');
    expect(text).toContain('+old code');
    expect(text).not.toContain('A draft.');
  });

  it('knows an answered conversation comment by the marker or by a quote', () => {
    onePull({
      conversation: {
        5: [
          plain(1, 'ana', 'Please add docs.'),
          plain(2, 'ana', 'What about the cache?'),
          plain(3, 'ana', 'And the logs?'),
          plain(4, 'me', '<!-- msg-address-review conversation-1 -->\n**Status:** Addressed'),
          plain(5, 'me', '> What about the cache?\n\nNot now.'),
          plain(6, 'me', 'Rebased.'),
          plain(7, 'ci[bot]', 'Coverage 90%'),
        ],
      },
    });
    const { text } = start('5');
    expect(text.match(/^## C\d+/gm)).toHaveLength(1);
    expect(text).toContain('| And the logs?');
    expect(text).toContain('| Rebased.');
    expect(text).toContain('1 from bots');
  });

  it('splits the body of a review skill into its findings', () => {
    const finding = (place: string) =>
      `**\`${place}\`**\n\n<!-- msg-code-review -->\n\n## Problem Statement\n\nBad.`;
    onePull({
      reviews: { 5: [plain(9, 'me', `${finding('a.js:1')}\n\n${finding('b.js:2')}`)] },
    });
    expect(start('5').text.match(/^## C\d+.*$/gm)).toEqual([
      '## C1 · me · a.js:1',
      '## C2 · me · b.js:2',
    ]);
  });

  it('takes one pull request, or the whole stack when asked', () => {
    threePulls({ threads: { 5: [thread(1, ASK)], 7: [thread(1, ASK)] } });
    expect(start('5').text.match(/^## C\d+/gm)).toHaveLength(1);
    expect(start('5', '--stack').text.match(/^## C\d+/gm)).toHaveLength(2);
  });

  it('points at the higher pull request that rewrites the same lines', () => {
    threePulls({ threads: { 5: [thread(1, ASK)] } }, true);
    expect(start('5').text).toContain('Fix on #7: it changes the same lines.');
  });

  it('works on a server without stacks, and refuses a fork', () => {
    onePull({ inStack: undefined, threads: { 5: [thread(1, ASK)] } });
    expect(start('5').text).toContain('## C1');
    onePullFork();
    expect(review(['feedback', '5']).err).toContain('comes from a fork');
  });
  const onePullFork = () => {
    const stub = JSON.parse(readFileSync(join(root, 'gh.json'), 'utf8'));
    stubGh({ ...stub, fork: true });
  };
});

describe('checkout', () => {
  it('goes to the branch as it is on GitHub', () => {
    onePull();
    const { record } = start('5');
    expect(ok(['checkout', record, '#5'])).toBe('Feedback branch: part-5\n');
    expect(git('branch', '--show-current')).toBe('part-5');
    expect(readFileSync(join(repo, 'src/queue.js'), 'utf8')).toContain('40');
  });

  it('brings a local branch that is behind up to date', () => {
    onePull();
    git('branch', 'part-5', 'main');
    const { record } = start('5');
    ok(['checkout', record, '5']);
    expect(git('rev-parse', 'HEAD')).toBe(git('rev-parse', 'origin/part-5'));
  });

  it("stops before the user's own uncommitted or unpushed work", () => {
    onePull();
    const { record } = start('5');
    write('src/queue.js', 'mine\n');
    expect(review(['checkout', record, '5']).err).toContain('uncommitted changes');
    git('switch', '-q', '-c', 'part-5');
    commit('mine');
    expect(review(['checkout', record, '5']).err).toContain('does not have on GitHub');
    expect(readFileSync(join(repo, 'src/queue.js'), 'utf8')).toBe('mine\n');
  });
});

describe('carry and push', () => {
  it('merges a fix up the stack and pushes every branch', () => {
    threePulls({ threads: { 5: [thread(1, ASK)] } });
    const { record } = start('5');
    ok(['checkout', record, '5']);
    write('src/queue.js', 'export const limit = 5;\n');
    commit('fix: limit');
    expect(review(['push', record]).err).toContain('run carry');
    expect(ok(['carry', record])).toContain('Merged #6 into #7\nFeedback branch: part-7');
    expect(ok(['push', record])).toContain('Pushed #5, #6, #7');
    expect(git('ls-remote', 'origin', 'refs/heads/part-7')).toContain(git('rev-parse', 'part-7'));
    expect(git('show', 'part-7:src/queue.js')).toContain('5;');
    expect(ok(['push', record])).toBe('Nothing to push.\n');
  });

  it('leaves a conflict open, and goes on once it is resolved', () => {
    threePulls({ threads: { 5: [thread(1, ASK)] } }, true);
    const { record } = start('5');
    ok(['checkout', record, '5']);
    write('src/queue.js', 'export const limit = 5;\n');
    commit('fix: limit');
    const stopped = ok(['carry', record]);
    expect(stopped).toContain('Conflict: merging #6 into #7.\n- src/queue.js');
    expect(stopped).toContain('Feedback branch: part-7');
    expect(review(['carry', record]).err).toContain('a merge is not finished');
    write('src/queue.js', 'export const limit = 6;\n');
    commit('merge');
    expect(ok(['carry', record])).toBe('Nothing to carry.\n');
    expect(ok(['push', record])).toContain('#7');
  });

  it('never forces a rewritten branch', () => {
    onePull();
    const { record } = start('5');
    ok(['checkout', record, '5']);
    git('commit', '-q', '--amend', '-m', 'other');
    expect(review(['push', record]).err).toContain('only a force-push');
  });
});

describe('reply', () => {
  const threads = () => ({ 5: [thread(1, ASK), thread(1, ASK), thread(1, ASK)] });

  it('posts each template in its thread', () => {
    onePull({ threads: threads() });
    const { record } = start('5');
    const answers =
      'C1 addressed\nIt stops after five.\nC2 not-addressed\nIt goes next month.\nC3 not-a-problem\nIt is never empty.\n';
    expect(ok(['reply', record, '--dry-run'], answers)).toContain('Nothing was sent.');
    expect(sent()).toEqual([]);
    ok(['reply', record], answers);
    expect(replies().map(({ body }) => body.split('\n').slice(1).join('\n'))).toEqual([
      '**Status:** Addressed\n**Solution:** It stops after five.',
      '**Status:** Not Addressed\n**Reason:** It goes next month.',
      '**Status:** Not Addressed\n**Reason:** It is never empty.',
    ]);
    expect(sent()[0]!.path).toMatch(/^repos\/acme\/shop\/pulls\/5\/comments\/\d+\/replies$/);
  });

  it('resolves the thread of an addressed comment, and no other', () => {
    const list = threads();
    onePull({ threads: list });
    const { record } = start('5');
    const out = ok(
      ['reply', record],
      'C1 not-addressed\nLater.\nC2 addressed\nDone.\nC3 not-a-problem\nFine.\n',
    );
    expect(sent().filter(({ path }) => path === 'resolve')).toEqual([
      { path: 'resolve', body: list[5][1]!.id },
    ]);
    expect(out).toContain('C1: replied —');
    expect(out).toContain('C2: replied and resolved —');
  });

  it('says so when the reply went out and the thread stayed open', () => {
    onePull({ threads: threads(), noResolve: true });
    const { record } = start('5');
    expect(ok(['reply', record], 'C1 addressed\nDone.')).toContain('C1: replied, but NOT resolved');
    expect(replies()).toHaveLength(1);
  });

  it('says Addressed only once the fix is pushed', () => {
    onePull({ threads: threads() });
    const { record } = start('5');
    ok(['checkout', record, '5']);
    write('src/queue.js', 'export const limit = 5;\n');
    expect(review(['reply', record], 'C1 addressed\nDone.').err).toContain('uncommitted');
    commit('fix: limit');
    expect(review(['reply', record], 'C1 addressed\nDone.').err).toContain('run push first');
    expect(sent()).toEqual([]);
    ok(['push', record]);
    expect(ok(['reply', record], 'C1 addressed\nDone.')).toContain('No answer given for C2, C3');
    expect(replies()).toHaveLength(1);
  });

  it('leaves alone a comment that was answered since the list was made', () => {
    const open = thread(1, ASK);
    onePull({ threads: { 5: [open] } });
    const { record } = start('5');
    const stub = JSON.parse(readFileSync(join(root, 'gh.json'), 'utf8'));
    stub.threads[5][0].comments.nodes.push({ body: 'By hand.', author: { login: 'me' } });
    stubGh(stub);
    expect(ok(['reply', record], 'C1 not-a-problem\nFine.')).toContain('C1: left alone');
    expect(sent()).toEqual([]);
  });

  it('answers a conversation comment with a link to it, and names another pull request', () => {
    threePulls({ conversation: { 5: [plain(1, 'ana', 'Please add docs.')] } });
    const { record } = start('5');
    ok(['reply', record], 'C1 addressed #7\nThe docs are there.');
    expect(sent()).toEqual([
      {
        path: 'repos/acme/shop/issues/5/comments',
        body: `<!-- msg-address-review conversation-1 -->\n> [Comment by ana](${SHOP}/n/1)\n\n**Status:** Addressed\n**Solution:** The docs are there.\n**Fixed in:** #7`,
      },
    ]);
  });

  it('refuses answers that break the template', () => {
    onePull({ threads: threads() });
    const { record } = start('5');
    const bad = 'C1 addressed\nOne. Two.\nC2 not-addressed\nC9 not-a-problem\nFine.\n';
    const { err } = review(['reply', record], bad);
    expect(err).toContain('C1 has to be one sentence');
    expect(err).toContain('C2 has no sentence');
    expect(err).toContain('C9 is not in the list');
    expect(review(['reply', record], 'Hello').err).toContain('not an answer: Hello');
  });
});

describe('the branch guard', () => {
  let env: Record<string, string>;

  beforeEach(() => {
    const path = join(root, 'hook-bin');
    mkdirSync(path);
    for (const program of [
      ...['bash', 'basename', 'cat', 'dirname', 'grep', 'mkdir', 'sed', 'tail', 'touch'],
      ...['git', 'jq', 'node'],
    ]) {
      const found = execFileSync('bash', ['-c', `command -v ${program}`], { encoding: 'utf8' });
      symlinkSync(program === 'node' ? process.execPath : found.trim(), join(path, program));
    }
    writeFileSync(join(path, 'msg'), `#!/usr/bin/env bash\nexec node '${CLI}' "$@"\n`);
    chmodSync(join(path, 'msg'), 0o755);
    env = {
      PATH: path,
      HOME: join(root, 'user'),
      MSG_HOMES: join(root, 'homes'),
      GIT_CONFIG_GLOBAL: join(root, 'gitconfig'),
      GIT_CONFIG_NOSYSTEM: '1',
      NPM_CONFIG_UPDATE_NOTIFIER: 'false',
      NPM_CONFIG_OFFLINE: 'true',
    };
    const msg = (cwd: string, ...args: string[]) =>
      execFileSync(process.execPath, [CLI, ...args, '-y'], { cwd, env, stdio: 'pipe' });
    msg(root, 'init', 'home', '--git-name', 't', '--git-email', 't@localhost');
    msg(join(root, 'homes/home'), 'add-repo', repo);
  });

  const hook = (name: string, more: object) =>
    spawnSync('bash', [join(HOOKS, name)], {
      input: JSON.stringify({ session_id: session, cwd: repo, ...more }),
      encoding: 'utf8',
      env,
    }).status;
  const edit = () =>
    hook('branch-guard-pre.sh', { tool_input: { file_path: join(repo, 'src/queue.js') } });
  const ran = (command: string, stdout: string) =>
    hook('branch-guard-post.sh', { tool_input: { command }, tool_response: { stdout } });

  it('opens the branch of the pull request, and no other', () => {
    onePull();
    const { record } = start('5');
    expect(edit()).toBe(2);
    const out = ok(['checkout', record, '5']);
    expect(edit()).toBe(2);
    expect(ran(`node "${script}" checkout ${record} 5`, out)).toBe(0);
    expect(edit()).toBe(0);
    git('switch', '-q', 'main');
    expect(edit()).toBe(2);
  });

  it('opens nothing when the checkout failed or another command printed the line', () => {
    onePull();
    expect(ran(`node ${script} checkout r 5`, 'error')).toBe(0);
    expect(ran(`node ${script} checkout r 5`, 'Feedback branch: part-5\n')).toBe(0);
    expect(ran('cat notes', 'Feedback branch: main\n')).toBe(0);
    expect(edit()).toBe(2);
  });
});
