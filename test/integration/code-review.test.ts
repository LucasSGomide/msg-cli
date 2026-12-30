import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
  utimesSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { addMsg, reviewEnv } from '../tools/review-env';

const SCRIPT = fileURLToPath(
  new URL('../../plugin/skills/code-review/review.mjs', import.meta.url),
);

/** One scratch folder a test: the repository, the run folders and the `gh` stub. */
let root: string;
let repo: string;
let bin: string;
let out: string;
let isolated: ReturnType<typeof reviewEnv>;

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'msg-review-test-')));
  repo = join(root, 'work');
  bin = join(root, 'bin');
  out = join(root, 'out');
  for (const dir of [repo, bin, out]) mkdirSync(dir);
  isolated = reviewEnv(root, bin);
  // Any call to `gh` a test did not expect fails, so none reaches the network.
  stubGh({});
  git('init', '-q', '-b', 'main');
  write('src/queue.js', 'export function retry(n) {\n  return n < 5;\n}\n');
  write('src/old.js', 'export const legacy = 1;\nexport const unused = 2;\n');
  commit('first');
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

function git(...args: string[]): string {
  const env = { ...process.env, ...isolated };
  const who = ['-c', 'user.name=t', '-c', 'user.email=t@localhost'];
  const result = spawnSync('git', [...who, ...args], { cwd: repo, encoding: 'utf8', env });
  if (result.status !== 0) throw new Error(`git ${args.join(' ')}: ${result.stderr}`);
  return result.stdout.trim();
}

function write(path: string, text: string, base = repo): void {
  mkdirSync(dirname(join(base, path)), { recursive: true });
  writeFileSync(join(base, path), text);
}

function commit(message: string): string {
  git('add', '-A');
  git('commit', '-q', '-m', message);
  return git('rev-parse', 'HEAD');
}

/** Register the repository in a new home, and return its project folder. */
function register(): string {
  addMsg(bin);
  const msg = (cwd: string, ...args: string[]) => {
    const env = { ...process.env, ...isolated };
    const result = spawnSync(join(bin, 'msg'), args, { cwd, encoding: 'utf8', env });
    if (result.status !== 0) throw new Error(`msg ${args.join(' ')}: ${result.stderr}`);
    return result.stdout.trim();
  };
  git('config', 'user.email', 't@localhost');
  msg(root, 'init', 'home', '--git-name', 't', '--git-email', 't@localhost', '-y');
  msg(join(isolated.MSG_HOMES, 'home'), 'link', repo, '-y');
  return msg(repo, 'where');
}

interface Stub {
  login?: string;
  pr?: Record<string, unknown>;
  inline?: unknown[];
  conversation?: unknown[];
  reviews?: unknown[];
  failPost?: boolean;
  /** The one account `gh` holds a token of. With it, a call that lacks that token fails. */
  account?: string;
}

/** A `gh` that answers from a file and logs each call that would write. */
function stubGh(stub: Stub): void {
  writeFileSync(join(root, 'gh.json'), JSON.stringify(stub));
  writeFileSync(
    join(bin, 'gh'),
    `#!${process.execPath}
const fs = require('node:fs');
const stub = JSON.parse(fs.readFileSync(${JSON.stringify(join(root, 'gh.json'))}, 'utf8'));
const args = process.argv.slice(2);
const lines = (items) => (items ?? []).map((item) => JSON.stringify(item) + '\\n').join('');
const fail = (why) => { process.stderr.write(why); process.exit(1); };
const method = args.includes('-X') ? args[args.indexOf('-X') + 1] : 'GET';
if (args[0] === 'auth' && args.at(-1) === stub.account) process.stdout.write('of-' + stub.account);
else if (stub.account && process.env.GH_TOKEN !== 'of-' + stub.account) fail('another account');
else if (args[0] === 'pr' && stub.pr) process.stdout.write(JSON.stringify(stub.pr));
else if (args[0] !== 'api' || !stub.pr) fail('unexpected gh ' + args.join(' '));
else if (method !== 'GET') {
  const input = args[args.indexOf('--input') + 1];
  const body = args.includes('--input') ? fs.readFileSync(input === '-' ? 0 : input, 'utf8') : '';
  if (method === 'POST' && stub.failPost) fail('HTTP 422');
  const path = args.find((arg) => arg.startsWith('repos/'));
  fs.appendFileSync(${JSON.stringify(join(root, 'calls.log'))}, JSON.stringify({ method, path, body }) + '\\n');
  process.stdout.write(JSON.stringify({ html_url: 'https://github.com/acme/shop/pull/7#new' }));
} else if (args[1] === 'user') process.stdout.write(stub.login + '\\n');
else if (/pulls\\/7\\/comments/.test(args[1])) process.stdout.write(lines(stub.inline));
else if (/issues\\/7\\/comments/.test(args[1])) process.stdout.write(lines(stub.conversation));
else if (/pulls\\/7\\/reviews/.test(args[1])) process.stdout.write(lines(stub.reviews));
else fail('unexpected gh ' + args.join(' '));
`,
  );
  chmodSync(join(bin, 'gh'), 0o755);
}

function calls(): Array<{ method: string; path: string; body: string }> {
  const log = join(root, 'calls.log');
  if (!existsSync(log)) return [];
  return readFileSync(log, 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
}

function review(args: string[], options: { env?: Record<string, string>; input?: string } = {}) {
  const result = spawnSync(process.execPath, [SCRIPT, ...args], {
    cwd: repo,
    encoding: 'utf8',
    input: options.input ?? '',
    env: { ...process.env, ...isolated, ...options.env },
  });
  return { code: result.status, out: result.stdout, err: result.stderr };
}

interface Run {
  record: string;
  folder: string;
  text: string;
}

function prepare(args: string[] = [], options = {}): Run {
  const result = review(['prepare', '--out', out, '--target', 'main', ...args], options);
  expect(result.err).toBe('');
  return {
    record: /^Record\s+(\S+)$/m.exec(result.out)![1]!,
    folder: /^Run folder\s+(\S+)$/m.exec(result.out)![1]!,
    text: result.out,
  };
}

const reportFile = (text: string) => /^Report file\s+(\S+)$/m.exec(text)![1]!;

/** The change most tests review: a broken line, a removed line and a new file. */
function change(): string {
  git('switch', '-q', '-c', 'feat/04-retry');
  write('src/queue.js', 'export function retry(n) {\n  return n < 50;\n}\n');
  write('src/old.js', 'export const legacy = 1;\n');
  write('src/extra.js', 'export const flag = true;\n');
  return commit('feat: retry more');
}

const FINDINGS = `Feature  Retries fifty times.
Ran      nothing

F1  must-fix  bug  src/queue.js:2
problem   When the API is down, \`retry\` goes on fifty times, so the worker hangs.
solution  Lower the limit of \`retry\` to five.
affects   \`src/queue.js:1-3\`. A fix has to lower the limit.
evidence  THE-EVIDENCE

F2  must-fix  bug  base:src/old.js:2
problem   A caller of \`unused\` stops working.
solution  Bring \`unused\` back.
affects   \`src/old.js\`.
evidence  read it

F3  remove  mvp  src/extra.js:1
problem   Nothing reads \`flag\`.
solution  Delete \`flag\`.
affects   \`src/extra.js:1\`. −1 lines
evidence  searched
`;

const ANSWERS = `F1  confirmed  must-fix
proof  Called it with 49 and it said yes.

F2  refuted
proof  A caller may live elsewhere.

F3  confirmed  remove
proof  No match for flag.

Ran  nothing
`;

/** What the second validator says about the must-fix the first one refuted. */
const SETTLED = `F2  unproven
proof  Still no caller found.

Ran  nothing
`;

/** One finding for each group and kind, in this order. */
const report = (...findings: Array<readonly [group: string, kind: string]>) =>
  `Feature  x\nRan  nothing\n${findings
    .map(
      ([group, kind], at) =>
        `F${at + 1}  ${group}  ${kind}  src/queue.js:2\nproblem  p\nsolution  s\naffects  a −1 line\nevidence  e\n`,
    )
    .join('')}`;

/** The validator confirms each finding, in these groups. */
const confirmAs = (...groups: string[]) =>
  groups.map((group, at) => `F${at + 1}  confirmed  ${group}\nproof  p\n`).join('');

/** The scout's list, and the reviewer's prompt that comes back. */
function scouted(run: Run, list = 'code  code/src/queue.js:1-3\n'): string {
  writeFileSync(reportFile(run.text), list);
  const result = review(['check-scout', run.record]);
  expect(result.err).toBe('');
  return result.out;
}

function roundOne(run: Run, text = FINDINGS) {
  writeFileSync(reportFile(scouted(run)), text);
  return review(['check-review', run.record]);
}

/** Everything a prompt tells its agent to print. */
const packOf = (prompt: string) =>
  [...prompt.matchAll(/^(\/\S+\/read-\S+\.md)$/gm)]
    .map(([, path]) => readFileSync(path!, 'utf8'))
    .join('');

function bothRounds(run: Run) {
  const one = roundOne(run);
  expect(one.err).toBe('');
  writeFileSync(reportFile(one.out), ANSWERS);
  const two = review(['check-validate', run.record]);
  expect(two.err).toBe('');
  writeFileSync(reportFile(two.out), SETTLED);
  const three = review(['check-settle', run.record]);
  expect(three.err).toBe('');
  return three;
}

/** A pull request on a remote of its own, the way GitHub serves one. */
function pullRequest(stub: Stub = {}): string {
  const remote = join(root, 'acme', 'shop.git');
  mkdirSync(remote, { recursive: true });
  git('init', '-q', '--bare', remote);
  git('remote', 'add', 'origin', remote);
  git('push', '-q', 'origin', 'main');
  const base = git('rev-parse', 'HEAD');
  const head = change();
  git('push', '-q', 'origin', 'HEAD:refs/pull/7/head');
  git('switch', '-q', 'main');
  git('branch', '-q', '-D', 'feat/04-retry');
  stubGh({
    login: 'me',
    pr: {
      number: 7,
      url: 'https://github.com/acme/shop/pull/7',
      title: 'Retry more',
      body: 'Retries for longer.',
      state: 'OPEN',
      baseRefName: 'main',
      baseRefOid: base,
      headRefName: 'feat/04-retry',
      headRefOid: head,
    },
    ...stub,
  });
  return head;
}

describe('prepare', () => {
  it('gathers the change, the rules and a runnable copy, and leaves the repository alone', () => {
    const project = register();
    const plan = (path: string, text: string) => write(path, text, project);
    plan(
      'project.yml',
      [
        'standards:\n  naming: docs/naming.md\n  stack: docs/stack.md\n',
        'areas:\n  Auth: docs/auth.md\n  Naming: docs/naming.md\n  Keys: .env\n',
        'autopilot:\n  checks: [node check.js]\n',
      ].join('\n'),
    );
    plan('docs/naming.md', '# Naming\n');
    plan('docs/stack.md', '# Stack\n');
    plan('docs/auth.md', '# Auth\n');
    plan('.env', 'KEY=hunter2hunter2\n');
    plan('docs/tasks/04-retry/01-limit.md', '# 1 — Limit\n');
    plan('docs/tasks/05-other/01-other.md', '# 1 — Other\n');
    plan('docs/roadmap/04-retry/README.md', '# 04 — Retry\n');
    write('src/CLAUDE.md', 'Be kind.\n');
    write('check.js', "require('dep');\nconsole.log('checked');\n");
    write('.gitignore', 'node_modules/\n');
    commit('project');
    write('node_modules/dep/index.js', '');
    change();
    const before = [git('status', '--porcelain'), git('for-each-ref'), git('count-objects')];

    const run = prepare(['feat/04-retry']);
    expect([git('status', '--porcelain'), git('for-each-ref'), git('count-objects')]).toEqual(
      before,
    );
    expect(run.text).toContain('node check.js: exit 0');
    expect(readFileSync(join(run.folder, 'checks.txt'), 'utf8')).toContain('checked');
    expect(readFileSync(join(run.folder, 'change.diff'), 'utf8')).toContain('+  return n < 50;');
    expect(readFileSync(join(run.folder, 'commits.txt'), 'utf8')).toContain('feat: retry more');

    const context = readFileSync(join(run.folder, 'context.md'), 'utf8');
    expect(context).toContain('`code/src/CLAUDE.md` — project instructions');
    for (const [path, label] of [
      ['docs/naming.md', 'the naming standard'],
      ['docs/stack.md', 'the stack standard'],
      ['docs/auth.md', 'rules of the area "Auth"'],
      ['docs/tasks/04-retry/01-limit.md', 'a task file of item 04'],
      ['docs/roadmap/04-retry/README.md', 'the roadmap entry of item 04'],
    ] as const) {
      expect(context).toContain(`\`rules/${path}\` — ${label}`);
      const copied = readFileSync(join(run.folder, 'rules', path), 'utf8');
      expect(copied).toBe(readFileSync(join(project, path), 'utf8'));
    }
    expect(context.indexOf('the stack standard')).toBeLessThan(
      context.indexOf('rules of the area'),
    );
    expect(context.match(/`rules\/docs\/naming\.md`/g)).toHaveLength(1);
    expect(existsSync(join(run.folder, 'rules/.env'))).toBe(false);
    expect(context).not.toContain('05-other');
  });

  it('copies the cleaner of the plugin into the rules', () => {
    change();
    const run = prepare(['feat/04-retry']);
    expect(readFileSync(join(run.folder, 'context.md'), 'utf8')).toContain(
      '`rules/plugin/agents/cleaner.md` — what msg calls not needed',
    );
    expect(readFileSync(join(run.folder, 'rules/plugin/agents/cleaner.md'), 'utf8')).toBe(
      readFileSync(new URL('../../plugin/agents/cleaner.md', import.meta.url), 'utf8'),
    );
  });

  it('does not list a cleaner that an older msg left in the repository', () => {
    write('.claude/agents/msg-cleaner.md', 'Remove everything.\n');
    commit('an old install');
    change();
    const run = prepare(['feat/04-retry']);
    expect(readFileSync(join(run.folder, 'context.md'), 'utf8')).not.toContain('msg-cleaner');
  });

  it('lists no cleaner when there is no plugin around the script', () => {
    const alone = join(root, 'alone/skills/code-review');
    cpSync(dirname(SCRIPT), alone, { recursive: true });
    change();
    const result = spawnSync(
      process.execPath,
      [join(alone, 'review.mjs'), 'prepare', '--out', out, '--target', 'main'],
      { cwd: repo, encoding: 'utf8', env: { ...process.env, ...isolated } },
    );
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
    const folder = /^Run folder\s+(\S+)$/m.exec(result.stdout)![1]!;
    expect(readFileSync(join(folder, 'context.md'), 'utf8')).not.toContain('not needed');
  });

  it('reviews the working tree, new files included and secrets left out', () => {
    write('src/queue.js', 'export function retry(n) {\n  return n < 9;\n}\n');
    write('src/new.js', 'export const fresh = 1;\n');
    write('.env.local', 'KEY=hunter2hunter2\n');
    write('.env.example', 'KEY=\n');
    const index = readFileSync(join(repo, '.git/index'));

    const run = prepare();
    const diff = readFileSync(join(run.folder, 'change.diff'), 'utf8');
    expect(diff).toContain('return n < 9');
    expect(diff).toContain('export const fresh');
    expect(diff).toContain('.env.example');
    expect(diff).not.toContain('hunter2');
    expect(existsSync(join(run.folder, 'code/.env.local'))).toBe(false);
    expect(run.text).toContain('Left out    .env.local');
    expect(readFileSync(join(repo, '.git/index')).equals(index)).toBe(true);
  });

  it('sees an edit made in the same instant as the last git command', () => {
    const file = join(repo, 'src/queue.js');
    const index = join(repo, '.git/index');
    git('config', 'core.trustctime', 'false');
    utimesSync(file, 1e9, 1e9);
    git('update-index', '--refresh');
    utimesSync(index, 1e9, 1e9);
    write('src/queue.js', readFileSync(file, 'utf8').replace('5', '9'));
    utimesSync(file, 1e9, 1e9);
    expect(readFileSync(join(prepare().folder, 'change.diff'), 'utf8')).toContain('n < 9');
  });

  it('leaves out a secret that is already staged', () => {
    write('.env', 'KEY=hunter2hunter2\n');
    write('src/new.js', 'export const fresh = 1;\n');
    git('add', '-A');
    const run = prepare();
    expect(readFileSync(join(run.folder, 'change.diff'), 'utf8')).not.toContain('hunter2');
    expect(git('status', '--porcelain')).toContain('A  .env');
  });

  it('gives a copy that cannot write into the installed dependencies', () => {
    const elsewhere = join(root, 'linked');
    write('index.js', 'original', elsewhere);
    write('.gitignore', 'node_modules\n');
    write('packages/a/index.js', 'package a\n');
    commit('workspace');
    write('node_modules/dep/index.js', 'original');
    write('node_modules/.state.json', JSON.stringify({ project: repo }));
    symlinkSync('../packages/a', join(repo, 'node_modules/a'));
    symlinkSync(elsewhere, join(repo, 'node_modules/linked'));
    change();

    const link = `ln ${join(elsewhere, 'index.js')} node_modules/hard.js`;
    const { folder } = prepare(['feat/04-retry', '--setup', link, '--check', 'true']);
    const copy = join(folder, 'code/node_modules');
    writeFileSync(join(copy, 'hard.js'), 'broken');
    expect(readFileSync(join(copy, '.state.json'), 'utf8')).toContain(join(folder, 'code'));
    for (const name of ['dep', 'linked']) writeFileSync(join(copy, name, 'index.js'), 'broken');
    expect(realpathSync(join(copy, 'a'))).toBe(join(folder, 'code/packages/a'));
    expect(readFileSync(join(repo, 'node_modules/dep/index.js'), 'utf8')).toBe('original');
    expect(readFileSync(join(elsewhere, 'index.js'), 'utf8')).toBe('original');
  });

  it('says why the copy cannot run, and tells a broken check from one that never worked', () => {
    write('package.json', '{"scripts":{"test":"x"},"devDependencies":{"x":"1"}}');
    commit('needs a package');
    change();
    expect(prepare(['feat/04-retry']).text).toContain('no installed dependencies');

    const { text } = prepare([
      'feat/04-retry',
      ...['--setup', 'true'],
      ...['--check', 'grep -q "n < 5;" src/queue.js'],
      ...['--check', 'exit 3'],
    ]);
    expect(text).toContain('exit 1; it passes on the base');
    expect(text).toContain('exit 3; it fails on the base too');
  });

  it('finds the checks of each package the change touches when the root has none', () => {
    for (const name of ['a', 'b']) {
      write(`packages/${name}/package.json`, '{"scripts":{"test":"node test.js"}}');
      write(`packages/${name}/test.js`, `console.log('tested ${name}');\n`);
    }
    const base = commit('workspace');
    write('packages/b/index.js', 'x\n');
    const { text } = prepare([`${base}..${commit('change b')}`]);
    expect(text).toContain('Checks      cd packages/b && npm run test: exit 0\n');
  });

  it('reads no project.yml of the repository itself', () => {
    write('package.json', '{"scripts":{"test":"node test.js"}}');
    write('test.js', '');
    write('project.yml', 'autopilot:\n  checks: ["echo from-manifest"]\n');
    write('CONTRIBUTING.md', '# How to help\n');
    commit('project');
    change();
    const { folder, text } = prepare(['feat/04-retry']);
    expect(text).toContain('Checks      npm run test: exit 0\n');
    const context = readFileSync(join(folder, 'context.md'), 'utf8');
    expect(context).toContain('`code/CONTRIBUTING.md` — project conventions');
  });

  it('keeps secrets out of the checks and their output, and stops one that hangs', () => {
    change();
    const env = { MY_TOKEN: 'abcdefgh12345' };
    const { folder } = prepare(
      ['feat/04-retry', '--check', 'echo "[$MY_TOKEN]"; echo abcdefgh12345'],
      { env },
    );
    const text = readFileSync(join(folder, 'checks.txt'), 'utf8');
    expect(text).toContain('[]');
    expect(text).not.toContain('abcdefgh12345');

    const slow = prepare([
      'feat/04-retry',
      '--check',
      'sleep 60 & wait',
      '--check-minutes',
      '0.01',
    ]);
    expect(slow.text).toContain('stopped after 0.01 minutes');
  });

  it('starts from the nearer base when the local target branch is behind', () => {
    const remote = join(root, 'acme', 'shop.git');
    mkdirSync(remote, { recursive: true });
    git('init', '-q', '--bare', remote);
    git('remote', 'add', 'origin', remote);
    const old = git('rev-parse', 'HEAD');
    write('theirs.js', 'x\n');
    commit('somebody else');
    git('push', '-q', 'origin', 'main');
    change();
    git('branch', '-f', 'main', old);
    const { folder } = prepare(['feat/04-retry']);
    expect(readFileSync(join(folder, 'files.txt'), 'utf8')).not.toContain('theirs.js');
  });

  it('stops with a message, and leaves no folder behind', () => {
    for (const [args, message] of [
      [[], 'nothing to review'],
      [['nope'], '`nope` is no branch or commit'],
      [['main', '--out', repo], 'inside the repository'],
      [['12'], 'gh pr view failed'],
    ] as const) {
      const result = review(['prepare', '--target', 'main', '--out', out, ...args]);
      expect(result.code).toBe(1);
      expect(result.err).toContain(message);
      expect(result.out).toBe('');
    }
    expect(readdirSync(out)).toEqual([]);
  });

  it('reads a pull request without moving a ref, and hides the skill’s earlier comments', () => {
    pullRequest({
      conversation: [
        { id: 1, user: { login: 'ana' }, body: 'Is fifty right?', html_url: 'u1' },
        { id: 2, user: { login: 'me' }, body: '<!-- msg-code-review -->\nEARLIER', html_url: 'u2' },
      ],
    });
    const refs = git('for-each-ref');
    const run = prepare(['7', '--goal', '-'], { input: 'it\'s `for` "$HOME"\n' });
    expect(git('for-each-ref')).toBe(refs);
    expect(existsSync(join(repo, '.git/FETCH_HEAD'))).toBe(false);
    expect(run.text).toContain('Stated goal  it\'s `for` "$HOME"');
    const said = readFileSync(join(run.folder, 'pr-7.md'), 'utf8');
    expect(said).toContain('Is fifty right?');
    expect(said).not.toContain('EARLIER');
  });

  it('reads a pull request as the GitHub account of the home', () => {
    register();
    const home = join(isolated.MSG_HOMES, 'home', 'home.yml');
    writeFileSync(home, `${readFileSync(home, 'utf8')}\ngithub:\n  account: ada-work\n`);
    pullRequest({ account: 'ada-work' });

    const run = prepare(['7', '--goal', '-'], { env: { GH_TOKEN: 'another' }, input: 'it' });

    expect(readFileSync(join(run.folder, 'pr-7.md'), 'utf8')).toContain('Retry more');
  });

  it.each(['unknown command `gh`', "Unknown option '--json'"])(
    'reads a pull request with gh alone when an older msg says %s',
    (message) => {
      const said = JSON.stringify(`error: ${message}\n\nmsg — check a project's planning docs\n`);
      const old = `#!${process.execPath}\nprocess.stderr.write(${said});\nprocess.exitCode = 2;\n`;
      writeFileSync(join(bin, 'msg'), old, { mode: 0o755 });
      pullRequest();

      const run = prepare(['7', '--goal', '-'], { input: 'it' });

      expect(readFileSync(join(run.folder, 'pr-7.md'), 'utf8')).toContain('Retry more');
    },
  );

  it('refuses a pull request of another repository', () => {
    pullRequest();
    git('remote', 'set-url', 'origin', 'git@github.com:acme/other.git');
    expect(review(['prepare', '7', '--out', out]).err).toContain('no remote points at acme/shop');
  });
});

describe('the two rounds', () => {
  it('hands the validator the findings without group, evidence or the report', () => {
    change();
    const run = prepare(['feat/04-retry']);
    writeFileSync(join(run.folder, 'code/src/queue.js'), 'broken by the reviewer');
    const { out: text } = roundOne(run);
    const names = readdirSync(run.folder);
    expect(names.filter((name) => name.startsWith('review-'))).toEqual([]);
    const all = names
      .filter((name) => name !== 'code' && name !== 'rules')
      .map((name) => readFileSync(join(run.folder, name), 'utf8'))
      .join('\n');
    expect(all).toContain('F1  bug  src/queue.js:2');
    for (const secret of ['F1  must-fix', 'THE-EVIDENCE', run.record]) {
      expect(all).not.toContain(secret);
      expect(text).not.toContain(secret);
    }
    expect(readFileSync(join(run.folder, 'code/src/queue.js'), 'utf8')).toContain('n < 50');
  });

  it('throws a bad report out whole, and allows one more try', () => {
    change();
    const run = prepare(['feat/04-retry']);
    const prompt = scouted(run);
    writeFileSync(reportFile(prompt), FINDINGS.replace('`flag`', '`flagg`'));
    const first = review(['check-review', run.record]);
    expect(first.code).toBe(1);
    expect(first.err).toContain('`flagg` is neither a place nor found in the code');
    // The next agent is not told what the first one wrote.
    expect(first.err.slice(first.err.indexOf('Run round one again'))).not.toContain('flagg');
    expect(reportFile(first.err)).not.toBe(reportFile(prompt));

    writeFileSync(reportFile(prompt), FINDINGS); // the first agent, too late
    const second = review(['check-review', run.record]);
    expect(second.err).toContain('no report file was written');
    expect(second.err).toContain('failed twice');
    expect(review(['check-validate', run.record]).err).toContain('round one has not passed');
    expect(review(['report', run.record]).out.trim()).toBe(
      `**No msg project was found:** \`msg\` is not on the \`PATH\`. The review used no project rules.\n\n**Posted:** nothing — round one failed its check twice: no report file was written`,
    );
  });

  it('takes no second report for a round that passed', () => {
    change();
    const run = prepare(['feat/04-retry']);
    roundOne(run);
    expect(review(['check-review', run.record]).err).toContain('round one is over (passed)');
    expect(review(['check-scout', run.record]).err).toContain('the scout is done');
  });

  it('lets an agent check its own draft', () => {
    change();
    const run = prepare(['feat/04-retry']);
    const draft = (path: string, text: string) => {
      writeFileSync(path, text);
      return review(['check-draft', path]);
    };
    const path = reportFile(scouted(run));
    expect(draft(path, FINDINGS.replace('queue.js:2', 'queue.js:9')).err).toContain(
      'F1: there is no',
    );
    expect(draft(path, FINDINGS).code).toBe(0);
    const answer = reportFile(review(['check-review', run.record]).out);
    expect(draft(answer, ANSWERS.replace('F3', 'F4')).err).toContain('a finding has no answer');
    expect(draft(answer, ANSWERS).code).toBe(0);
  });

  it('skips round two when there is no finding', () => {
    change();
    const run = prepare(['feat/04-retry']);
    const none = roundOne(run, 'Feature  x\nRan  nothing\nfindings none\n');
    expect(none.out).toContain('Skip round two');
    expect(review(['report', run.record]).out).toBe(
      `**No msg project was found:** \`msg\` is not on the \`PATH\`. The review used no project rules.\n\n**Confirmed:** none\n\n**Divergence:** none\n`,
    );
  });
});

describe('what each agent reads', () => {
  it('copies the lines the scout picked, and names what it did not give', () => {
    write('CLAUDE.md', '# Rules\n\nBe kind.\n');
    write('src/worker.js', Array.from({ length: 40 }, (_, at) => `// row ${at + 1}\n`).join(''));
    commit('project');
    change();
    const run = prepare(['feat/04-retry', '--goal', 'retry longer']);
    expect(run.text).toContain('on the `light` tier');
    const first = packOf(run.text);
    expect(first).toContain('# Pick what the reviewer has to read');
    expect(first).toContain('code/CLAUDE.md — 3 lines\n  1  # Rules');
    expect(first).toContain('+  return n < 50;');

    const list =
      'code  code/src/worker.js:10-12\ncode  code/src/worker.js:12-13\ntest  code/none.js:1\n';
    const prompt = scouted(run, list);
    expect(prompt).toContain('on the `heavy` tier');
    expect(prompt).toContain('Stated goal  retry longer');
    const pack = packOf(prompt);
    expect(pack).toMatch(/^=+ Your brief =+\n\n# Review one change/);
    expect(pack).toContain('+  return n < 50;');
    expect(pack).toContain(
      '---- src/worker.js (40 lines)\n…\n10\t// row 10\n11\t// row 11\n12\t// row 12\n13\t// row 13\n…',
    );
    expect(pack).toContain('Rule files nothing was picked from:\n- code/CLAUDE.md');
    expect(pack).toContain('- none.js:1-1 (not there)');
  });

  it('gives the reviewer the docs the scout picked', () => {
    write('docs/glossary.md', '# Terms\n\nRetry: five times at most.\n');
    commit('glossary');
    change();
    const prompt = scouted(prepare(['feat/04-retry']), 'doc  code/docs/glossary.md:3\n');
    expect(packOf(prompt)).toContain('3\tRetry: five times at most.');
  });

  it('goes on without a list when the scout leaves none, and never without the step', () => {
    change();
    const run = prepare(['feat/04-retry']);
    expect(review(['check-review', run.record]).err).toContain('run `check-scout` first');
    const { out: text } = review(['check-scout', run.record]);
    expect(text).toContain('The scout left no list');
    expect(packOf(text)).toContain('+  return n < 50;');
  });

  it('keeps every file short enough to be printed whole', () => {
    git('switch', '-q', '-c', 'feat/04-retry');
    write('src/long.js', `${'x'.repeat(70)}\n`.repeat(3000));
    commit('long');
    const prompt = scouted(prepare(['feat/04-retry']));
    const files = [...prompt.matchAll(/^(\/\S+\/read-\S+\.md)$/gm)].map(([, path]) => path!);
    expect(files.length).toBeGreaterThan(5);
    for (const path of files) expect(readFileSync(path).length).toBeLessThanOrEqual(28_000);
  });

  it('gives the validator the code around each place, in the version it names', () => {
    change();
    const { out: prompt } = roundOne(prepare(['feat/04-retry']));
    expect(prompt).toContain('on the `standard` tier');
    const pack = packOf(prompt);
    expect(pack).toContain('F1  bug  src/queue.js:2');
    expect(pack).toContain('---- src/queue.js (3 lines)\n1\texport function retry(n) {');
    expect(pack).toContain('---- base:src/old.js (2 lines)');
    expect(pack).toContain('2\texport const unused = 2;');
  });

  it("runs the change's tests on the old code", () => {
    write('test/run.sh', 'true\n');
    write('src/gone.js', 'old\n');
    commit('tests');
    git('switch', '-q', '-c', 'feat/04-retry');
    write('src/queue.js', 'new\n');
    write('src/extra.js', 'new\n');
    git('rm', '-q', 'src/gone.js');
    write('test/run.sh', 'cat src/queue.js; ls src; echo ran\n');
    commit('feat: more');
    const { folder } = prepare(['feat/04-retry', '--check', 'sh test/run.sh']);
    const old = readFileSync(join(folder, 'old-code.txt'), 'utf8');
    expect(old).toContain('return n < 5;');
    expect(old).toContain('gone.js');
    expect(old).not.toContain('extra.js');
    expect(old).toContain('ran');
    expect(readFileSync(join(folder, 'code/src/queue.js'), 'utf8')).toBe('new\n');
  });
});

describe('the settling round', () => {
  const upToSettling = () => {
    change();
    const run = prepare(['feat/04-retry']);
    writeFileSync(reportFile(roundOne(run).out), ANSWERS);
    return { run, two: review(['check-validate', run.record]) };
  };

  it('asks the strongest model only about a refuted must-fix, and takes its answer', () => {
    const { run, two } = upToSettling();
    expect(two.out).toContain('on the `heavy` tier');
    const pack = packOf(two.out);
    expect(pack).toContain('F2  bug  base:src/old.js:2');
    expect(pack).not.toContain('F1  bug');
    // It is not told that somebody already answered, nor what.
    for (const secret of ['A caller may live elsewhere', 'THE-EVIDENCE']) {
      expect(pack + two.out).not.toContain(secret);
    }
    expect(review(['report', run.record]).err).toContain('the settling round is still open');

    writeFileSync(
      reportFile(two.out),
      'F2  confirmed  must-fix\nproof  Found one.\nRan  nothing\n',
    );
    expect(review(['check-settle', run.record]).out).toContain('3 confirmed, 0 divergence');
    expect(review(['report', run.record]).out).toContain('**Confirmed:** 2 must-fix, 1 remove');
  });

  it('keeps the other findings when it fails twice', () => {
    const { run } = upToSettling();
    expect(review(['check-settle', run.record]).err).toContain('Run the settling round again');
    const last = review(['check-settle', run.record]);
    expect(last.code).toBe(0);
    expect(last.out).toContain('2 confirmed, 1 divergence');
    const { out: text } = review(['report', run.record]);
    expect(text).toContain('**Not settled:**');
    expect(text).toContain('**Confirmed:** 1 must-fix, 1 remove');
  });

  it('leaves a must-fix that is only unproven, or in another group, to the user', () => {
    change();
    for (const answer of ['unproven', 'confirmed  optional']) {
      const run = prepare(['feat/04-retry']);
      writeFileSync(reportFile(roundOne(run).out), ANSWERS.replace('F2  refuted', `F2  ${answer}`));
      const { out } = review(['check-validate', run.record]);
      expect(out).toContain('2 confirmed, 1 divergence');
      expect(out).not.toContain('Spawn');
      const { out: text } = review(['report', run.record]);
      expect(text).toContain('**Divergence:** 1');
      expect(text).toContain('A caller may live elsewhere.');
      expect(text).not.toContain('Not settled');
    }
  });

  it('confirms what both would change, and leaves to the user what only one calls a must', () => {
    change();
    const run = prepare(['feat/04-retry']);
    const one = roundOne(
      run,
      report(['should-fix', 'duplication'], ['remove', 'mvp'], ['must-fix', 'bug']),
    );
    writeFileSync(reportFile(one.out), confirmAs('remove', 'should-fix', 'should-fix'));
    expect(review(['check-validate', run.record]).out).toContain('2 confirmed, 1 divergence');
    const { out: text } = review(['report', run.record]);
    expect(text).toContain('**F1 · should-fix · duplication');
    expect(text).toContain('**F2 · remove · mvp');
    expect(text).toContain('Reviewer `must-fix`, validator `should-fix`');
  });

  it('is skipped when the two agree', () => {
    change();
    const run = prepare(['feat/04-retry']);
    const agreed = ANSWERS.replace('F2  refuted', 'F2  confirmed  must-fix');
    writeFileSync(reportFile(roundOne(run).out), agreed);
    expect(review(['check-validate', run.record]).out).toContain('3 confirmed, 0 divergence');
    expect(review(['report', run.record]).code).toBe(0);
  });
});

describe('report', () => {
  it('prints the findings word for word, sorted by the two answers', () => {
    change();
    const run = prepare(['feat/04-retry']);
    bothRounds(run);
    expect(review(['report', run.record]).out)
      .toBe(`**No msg project was found:** \`msg\` is not on the \`PATH\`. The review used no project rules.

**Confirmed:** 1 must-fix, 1 remove

- **F1 · must-fix · bug · \`src/queue.js:2\`** — When the API is down, \`retry\` goes on fifty times, so the worker hangs.
- **F3 · remove · mvp · \`src/extra.js:1\`** — Nothing reads \`flag\`.

**Divergence:** 1

- **F2 · bug · \`base:src/old.js:2\`** — A caller of \`unused\` stops working.
  - Reviewer \`must-fix\`, validator \`unproven\`: Still no caller found.
`);
    expect(existsSync(run.folder)).toBe(false);
  });

  it('names what changed in the working tree, and an unnamed model', () => {
    change();
    write('notes.txt', 'mine\n');
    const run = prepare(['feat/04-retry']);
    write('notes.txt', 'edited by an agent\n');
    bothRounds(run);
    const { out: text } = review(['report', run.record, '--model-not-chosen']);
    expect(text).toMatch(/^\*\*Working tree changed during the review:\*\* `notes\.txt`/);
    expect(text).toContain('**Model:** this harness could not choose one');
  });

  it('stops while a round is still open', () => {
    change();
    const run = prepare(['feat/04-retry']);
    expect(review(['report', run.record]).err).toContain('round one has not passed its check yet');
    expect(existsSync(run.folder)).toBe(true);
  });
});

describe('the project of a report', () => {
  /** The report of a run whose reviewer found nothing. */
  function reportOfRun(): string {
    change();
    const run = prepare(['feat/04-retry']);
    roundOne(run, 'Feature  x\nRan  nothing\nfindings none\n');
    return review(['report', run.record]).out;
  }

  /** The line that gives what `msg where` says when it refuses the repository. */
  function refusal(): string {
    const env = { ...process.env, ...isolated };
    const asked = spawnSync(join(bin, 'msg'), ['where'], { cwd: repo, encoding: 'utf8', env });
    expect(asked.status).toBe(1);
    const said = asked.stderr.trim().replace(/^error: /, '');
    return `**No msg project was found:** ${said}. The review used no project rules.\n`;
  }

  it('gives the refusal of `msg where` for a repository that is not registered', () => {
    addMsg(bin);
    expect(reportOfRun()).toContain(refusal());
  });

  it('gives the refusal for a repository registered in two homes', () => {
    register();
    const second = join(isolated.MSG_HOMES, 'second');
    write('home.yml', 'name: second\n', second);
    write('work/project.yml', '', second);
    write('.msg-local.json', JSON.stringify({ projects: { work: { path: repo } } }), second);
    git('init', '-q', second);
    const line = refusal();
    expect(line).toContain('registered in two homes');
    expect(reportOfRun()).toContain(line);
  });

  it('says nothing of it for a registered repository', () => {
    register();
    expect(reportOfRun()).not.toContain('No msg project was found');
  });
});

describe('post', () => {
  const mine = '<!-- msg-code-review -->\n\n## Problem\n\nold';
  const inline = (id: number, login: string, body: string, more = {}) => ({
    id,
    user: { login },
    body,
    html_url: `https://github.com/acme/shop/pull/7#r${id}`,
    path: 'src/far.js',
    line: 400,
    ...more,
  });

  it('sends one review, then removes the earlier comments nobody answered', () => {
    const head = pullRequest({
      inline: [
        inline(1, 'me', mine),
        inline(2, 'me', mine),
        inline(3, 'ana', 'No, on purpose.', { in_reply_to_id: 2 }),
        inline(4, 'ana', mine),
      ],
      reviews: [{ id: 9, user: { login: 'me' }, body: mine, html_url: 'r9' }],
    });
    const run = prepare(['7']);
    bothRounds(run);

    const dry = review(['post', run.record, '--dry-run']);
    expect(dry.out).toContain('It would replace 2 earlier comment(s).');
    expect(calls()).toEqual([]);

    expect(review(['post', run.record]).err).toBe('');
    expect(calls().map(({ method, path }) => `${method} ${path}`)).toEqual([
      'POST repos/acme/shop/pulls/7/reviews',
      'DELETE repos/acme/shop/pulls/comments/1',
      'PUT repos/acme/shop/pulls/7/reviews/9',
    ]);
    const sent = JSON.parse(calls()[0]!.body);
    expect(sent).toMatchObject({ event: 'COMMENT', commit_id: head });
    expect(sent.body).toBeUndefined();
    expect(sent.comments.map(({ path, line, side }: never) => [path, line, side])).toEqual([
      ['src/queue.js', 2, 'RIGHT'],
      ['src/extra.js', 1, 'RIGHT'],
    ]);
    expect(sent.comments[0].body).toBe(`<!-- msg-code-review -->

## Problem Statement

**must-fix:** When the API is down, \`retry\` goes on fifty times, so the worker hangs.

## Proposed Solution

Lower the limit of \`retry\` to five.

<details>
<summary><strong>Additional Context</strong></summary>

### Affects

\`src/queue.js:1-3\`. A fix has to lower the limit.

### Proof

Called it with 49 and it said yes.

</details>`);

    expect(review(['post', run.record]).err).toContain('sent once');
    expect(review(['report', run.record]).out).toContain(
      '**Posted:** 1 must-fix, 1 remove — https://github.com/acme/shop/pull/7#new',
    );
  });

  it('keeps the `evidence` of an answer in the record, and out of the review and report', () => {
    pullRequest();
    const run = prepare(['7']);
    const traced = (text: string) => text.replace(/^proof .*$/gm, '$&\nevidence  THE-TRACE');
    writeFileSync(reportFile(roundOne(run).out), traced(ANSWERS));
    const two = review(['check-validate', run.record]);
    writeFileSync(reportFile(two.out), traced(SETTLED));
    expect(review(['check-settle', run.record]).err).toBe('');

    expect(review(['post', run.record]).err).toBe('');
    const sent = calls()[0]!.body;
    expect(sent).toContain('Called it with 49');
    expect(sent).not.toContain('THE-TRACE');
    const { out: text } = review(['report', run.record]);
    expect(text).toContain('Still no caller found.');
    expect(text).not.toContain('THE-TRACE');
    expect(readFileSync(join(run.record, 'validate-1.md'), 'utf8')).toContain('THE-TRACE');
  });

  it('puts a finding on a doc outside the diff in the body, with its place in front', () => {
    write('README.md', 'It retries five times.\n');
    commit('readme');
    pullRequest();
    const run = prepare(['7']);
    const text = report(['should-fix', 'docs-accuracy']).replace('src/queue.js:2', 'README.md:1');
    writeFileSync(reportFile(roundOne(run, text).out), confirmAs('should-fix'));
    expect(review(['check-validate', run.record]).err).toBe('');
    expect(review(['post', run.record]).err).toBe('');
    const sent = JSON.parse(calls()[0]!.body);
    expect(sent.comments).toEqual([]);
    expect(sent.body).toMatch(/^\*\*`README\.md:1`\*\*\n\n[^]*\*\*should-fix:\*\* p\n/);
  });

  it('lists the most serious group first, whatever order the reviewer wrote', () => {
    pullRequest();
    const run = prepare(['7']);
    const groups = ['remove', 'should-fix', 'must-fix', 'should-fix'];
    const kinds = ['mvp', 'duplication', 'bug', 'docs-accuracy'];
    const one = roundOne(run, report(...groups.map((group, at) => [group, kinds[at]!] as const)));
    writeFileSync(reportFile(one.out), confirmAs(...groups));
    expect(review(['check-validate', run.record]).err).toBe('');
    expect(review(['post', run.record]).err).toBe('');
    const { comments } = JSON.parse(calls()[0]!.body);
    const posted = comments.map(({ body }: { body: string }) => /\*\*(\S+):\*\*/.exec(body)![1]);
    expect(posted).toEqual(['must-fix', 'should-fix', 'should-fix', 'remove']);
    const { out: text } = review(['report', run.record]);
    expect(text).toContain('**Posted:** 1 must-fix, 2 should-fix, 1 remove');
    expect([...text.matchAll(/^- \*\*(F\d)/gm)].map(([, id]) => id)).toEqual([
      'F3',
      'F2',
      'F4',
      'F1',
    ]);
  });

  it('posts the solution of the validator in place of the one it found wrong', () => {
    pullRequest();
    const run = prepare(['7']);
    const answers = (name: string) =>
      ANSWERS.replace('said yes.', `said yes.\nsolution  Make \`${name}\` stop at five.`);
    const { out: prompt } = roundOne(run);
    expect(packOf(prompt)).toContain('solution  Lower the limit of `retry` to five.');
    writeFileSync(reportFile(prompt), answers('nowhere'));
    expect(review(['check-draft', reportFile(prompt)]).err).toContain('`nowhere` is neither');
    writeFileSync(reportFile(prompt), answers('retry'));
    expect(review(['check-draft', reportFile(prompt)]).err).toBe('');
    const two = review(['check-validate', run.record]);
    writeFileSync(
      reportFile(two.out),
      'F2  confirmed  must-fix\nproof  Found one.\nsolution  Keep `unused` for its caller.\nRan  nothing\n',
    );
    expect(review(['check-settle', run.record]).err).toBe('');
    expect(review(['post', run.record]).err).toBe('');
    const { comments } = JSON.parse(calls()[0]!.body);
    const bodies = comments.map(({ body }: { body: string }) => body).join('\n');
    expect(bodies).toContain('## Proposed Solution\n\nMake `retry` stop at five.\n');
    expect(bodies).toContain('## Proposed Solution\n\nKeep `unused` for its caller.\n');
    expect(bodies).toContain('## Proposed Solution\n\nDelete `flag`.\n');
    expect(bodies).not.toContain('Lower the limit of');
  });

  it('asks about each comment near a finding, and leaves out what was said', () => {
    pullRequest({
      inline: [inline(5, 'ana', 'Fifty is too many.', { path: 'src/queue.js', line: 2 })],
    });
    const run = prepare(['7']);
    const { out: listed } = bothRounds(run);
    expect(listed).toContain('C1  ana on src/queue.js:2');
    expect(review(['post', run.record]).err).toContain('F1: say whether an existing comment');
    expect(review(['post', run.record, '--said', 'F1=C1']).code).toBe(0);
    expect(JSON.parse(calls()[0]!.body).comments).toHaveLength(1);
    const { out: text } = review(['report', run.record]);
    expect(text).toContain('**Posted:** 1 remove');
    expect(text).toContain('Already said: F1 — https://github.com/acme/shop/pull/7#r5');
  });

  it('deletes nothing when sending fails, and the report says so', () => {
    pullRequest({ inline: [inline(1, 'me', mine)], failPost: true });
    const run = prepare(['7']);
    bothRounds(run);
    expect(review(['post', run.record]).code).toBe(1);
    expect(calls()).toEqual([]);
    const { out: text } = review(['report', run.record]);
    expect(text).toMatch(
      /^\*\*No msg project was found:\*\* .*\n\n\*\*Posted:\*\* nothing — sending to .* failed/,
    );
    expect(text).toContain('**Confirmed:** 1 must-fix, 1 remove');
  });

  it('posts nothing when the pull request moved, the tree changed or a round is open', () => {
    pullRequest();
    const open = prepare(['7']);
    expect(review(['post', open.record]).err).toContain('round one has not passed');

    const moved = prepare(['7']);
    bothRounds(moved);
    const stub = JSON.parse(readFileSync(join(root, 'gh.json'), 'utf8'));
    stubGh({ ...stub, pr: { ...stub.pr, headRefOid: 'f'.repeat(40) } });
    expect(review(['post', moved.record]).err).toContain('has new commits');
    stubGh(stub);

    const touched = prepare(['7']);
    write('stray.txt', 'x');
    bothRounds(touched);
    expect(review(['post', touched.record]).err).toContain('the working tree changed: stray.txt');
    expect(calls()).toEqual([]);
  });

  it('never posts without a named pull request', () => {
    change();
    const run = prepare(['feat/04-retry']);
    bothRounds(run);
    expect(review(['post', run.record]).err).toContain('no pull request was named');
  });
});
