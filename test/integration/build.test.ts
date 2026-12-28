import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { slugOf } from '../../src/core/item';
import { readState, writeState, type BuildTask, type ItemState } from '../../src/core/state';
import {
  ADA,
  NOW,
  planningProject,
  type PlanningProject,
  type Result,
} from '../tools/planning-project';

const CLI = fileURLToPath(new URL('../../dist/cli.js', import.meta.url));

const TITLE = 'Share a list by link';
const SLUG = '01-share-a-list-by-link';
const DOC = `docs/roadmap/${SLUG}/README.md`;
const STATE = `shop/docs/roadmap/${SLUG}/state.json`;
const TASKS = `docs/tasks/${SLUG}`;
const BRANCH = `feat/${SLUG}`;
const RED_STASH = 'msg red check 01/01';

const IDEA = {
  Problem: 'Nobody can read a list without an account.',
  'User needs': '- **UN1** As a list owner, I need to share a list, so that others can read it.',
  Requirements:
    '- **FR1** (UN1) The owner can create a link to a list.\n- **FR2** (UN1) Anyone with the link can read the list.',
  'Out of scope': '- Editing through a link.',
};
const ITEM = {
  Rules: '- A-12: the link is created by a command handler.',
  Work: 'A new module, `src/links.js`.\n\nAfter the build:\n\n- Open a link on a real phone.',
};

interface TaskSpec {
  readonly title: string;
  readonly criteria: string;
  readonly flags?: readonly string[];
}

/** A task with one criterion a test proves and one that is read. */
const STORE: TaskSpec = {
  title: 'Store the link',
  criteria:
    '- [ ] (FR1) Creating a link stores a token that cannot be guessed.\n- [ ] (FR2) (read) The token never appears in a log line.',
};

/** A task that is added to an item once it is built. */
const FIX: TaskSpec = {
  title: 'Refuse an empty list',
  criteria: '- [ ] An empty list gets no link.',
  flags: ['--kind', 'fix'],
};

/** What `msg build --json` prints. */
interface Action {
  readonly item: string;
  readonly action: string;
  readonly task: string | null;
  readonly attempt: number | null;
  readonly agent: string | null;
  readonly model: string | null;
  readonly prompt: string | null;
  readonly then: string | null;
  readonly reason: string | null;
  readonly report: string | null;
}

let p: PlanningProject;

afterEach(() => p.remove());

const refusal = { code: 1, out: [], err: expect.stringMatching(/^error: .*\n$/) };

const must = (result: Result): Result => {
  expect(result, `${result.out.join('\n')}${result.err}`).toMatchObject({ code: 0 });
  return result;
};

function fill(path: string, sections: Record<string, string>): void {
  for (const [title, text] of Object.entries(sections)) {
    p.edit(path, `## ${title}\n`, `## ${title}\n\n${text}\n`);
  }
}

const tools = (name: string) => join(p.root, 'tools', name);
const linesOf = (name: string) =>
  existsSync(tools(name)) ? readFileSync(tools(name), 'utf8').trim().split('\n') : [];
/** The test files each run of the test command was given. */
const runs = () => linesOf('runs').map((line) => JSON.parse(line) as string[]);
/** The checks that ran, in order. */
const checks = () => linesOf('checks');
/** Makes a check fail, or pass again. */
const failCheck = (name: string, fail = true) =>
  fail ? writeFileSync(tools(`fail-${name}`), '') : rmSync(tools(`fail-${name}`));

/**
 * The commands of the project, as scripts the test controls. The test command
 * loads each file it is given, so a test fails by throwing. A check fails while a
 * file named after it is there, and outside the root of the repository. Each
 * writes what it ran outside the repository.
 */
function writeTools(): void {
  mkdirSync(tools(''), { recursive: true });
  writeFileSync(
    tools('run.js'),
    `const files = process.argv.slice(2);
require('node:fs').appendFileSync(${JSON.stringify(tools('runs'))}, JSON.stringify(files) + '\\n');
for (const file of files) require(require('node:path').resolve(file));
`,
  );
  writeFileSync(
    tools('check.js'),
    `const fs = require('node:fs');
const name = process.argv[2];
fs.appendFileSync(${JSON.stringify(tools('checks'))}, name + '\\n');
if (fs.existsSync(${JSON.stringify(tools('fail-'))} + name)) { console.log(name + ' found a problem'); process.exit(1); }
if (process.cwd() !== ${JSON.stringify(p.repo)}) { console.log('it ran in ' + process.cwd()); process.exit(1); }
`,
  );
}

const CHECKS = ['types', 'lint', 'bundle'];

interface Options {
  readonly kind?: string;
  /** The script the `test` of the build block runs. Null leaves `test` out. */
  readonly test?: string | null;
  /** Null leaves the checks out. */
  readonly checks?: null;
  /** Stop before the review is recorded. */
  readonly review?: false;
}

/** The temporary folder of the session that calls msg. Another session may have another. */
function useTemporary(name: string): void {
  mkdirSync(join(p.root, name));
  vi.stubEnv('TMPDIR', join(p.root, name));
}

/** A project with one item whose tasks are written and reviewed, and a build block of scripts. */
async function ready(tasks: readonly TaskSpec[] = [STORE], options: Options = {}): Promise<void> {
  p = await planningProject('api');
  useTemporary('tmp');
  p.write(
    'docs/architecture.md',
    '# Architecture\n\n- **A-12** A command handler changes state.\n- **A-13** A query changes nothing.\n',
  );
  writeTools();
  const lines = [
    ...(options.checks === null
      ? []
      : [`  checks: ${CHECKS.map((name) => `node ${tools('check.js')} ${name}`).join(', ')}`]),
    ...(options.test === null ? [] : [`  test: node ${tools(options.test ?? 'run.js')}`]),
  ];
  // An empty start ends the manifest with a `build` block that has no key yet.
  p.write('project.yml', `${p.read('project.yml')}${lines.map((line) => `${line}\n`).join('')}`);

  const kind = options.kind === undefined ? [] : ['--kind', options.kind];
  must(await p.msg(p.repo, 'item', 'new', TITLE, ...kind));
  fill(DOC, IDEA);
  must(await p.msg(p.repo, 'done', '01', 'idea'));
  fill(DOC, ITEM);
  must(await p.msg(p.repo, 'done', '01', 'item'));
  for (const [index, task] of tasks.entries()) await addTask(index + 1, task);
  must(await p.msg(p.repo, 'done', '01', 'tasks'));
  if (options.review !== false) {
    must(await p.msg(p.repo, 'done', '01', 'review', '--summary', 'no gap found'));
  }
}

const taskFile = (number: number, { title }: TaskSpec) =>
  `${TASKS}/${String(number).padStart(2, '0')}-${slugOf(title)}.md`;

async function addTask(number: number, task: TaskSpec): Promise<void> {
  must(await p.msg(p.repo, 'task', 'new', '01', task.title, ...(task.flags ?? [])));
  fill(taskFile(number, task), {
    Context: 'What the task is for.',
    'Acceptance criteria': task.criteria,
    References: '- The item, Rules and Work. A-12.',
  });
}

const build = (...args: string[]) => p.msg(p.repo, 'build', '01', ...args);
const state = () => readState(join(p.project, dirname(DOC)))!;
const task = (number = '01'): BuildTask => state().build!.tasks[number]!;
const head = () => p.git(p.repo, 'rev-parse', 'HEAD');
const changed = () => p.git(p.repo, 'status', '--porcelain');
const stashes = () => p.git(p.repo, 'stash', 'list', '--format=%gs').split('\n').filter(Boolean);

/** The action that is due. Asking a second time gives the same answer. */
async function due(): Promise<Action> {
  const first = must(await build('--json'));
  expect((await build('--json')).out).toEqual(first.out);
  return JSON.parse(first.out.join('\n')) as Action;
}

/** The file a prompt sends its agent to. */
const promptFile = (action: Action) =>
  /^Read (.+) and do what it says\.$/.exec(action.prompt!)![1]!;
const promptOf = (action: Action) => readFileSync(promptFile(action), 'utf8');

function code(path: string, text: string): void {
  mkdirSync(dirname(join(p.repo, path)), { recursive: true });
  writeFileSync(join(p.repo, path), text);
}

const MODULE = "exports.token = () => 'x'.repeat(32);\n";
const TEST =
  "require('node:assert').equal(require('../src/links.js').token().length, 32, 'the token is short');\n";

/** What an implementer does for the first task: the test, then the code it fails without. */
function implement(): void {
  code('test/links.test.js', TEST);
  code('src/links.js', MODULE);
}

/** A commit of a person, on whatever branch is checked out. */
function commit(path: string, text: string): void {
  code(path, text);
  p.git(p.repo, 'add', '--all');
  p.git(p.repo, 'commit', '--quiet', '--message', `chore: ${path}`);
}

/** The files every prompt of the item sends its agent to, and those of its first task. */
const ITEM_PATHS = () => [
  join(p.project, DOC),
  ...['naming', 'architecture', 'stack', 'design'].map((name) =>
    join(p.project, `docs/${name}.md`),
  ),
];
const TASK_PATHS = () => [join(p.project, taskFile(1, STORE)), ...ITEM_PATHS()];

const met = (n: number) => ({ n, verdict: 'met', evidence: `test/links.test.js:1, ran it: ${n}` });

/** What a verifier does: reports its verdict to msg. */
function report(verdict: object): Promise<Result> {
  writeFileSync(join(p.root, 'verdict.json'), JSON.stringify(verdict));
  return build('--verdict', join(p.root, 'verdict.json'));
}

/** Builds the task that is due through to its acceptance, with a verdict that rejects nothing. */
async function accept(
  change: () => void,
  criteria: number,
  extras: string[] = [],
): Promise<Result> {
  expect(await due()).toMatchObject({ action: 'implement' });
  change();
  must(await build('--done', 'implement'));
  expect(await due()).toMatchObject({ action: 'verify' });
  must(await report({ criteria: Array.from({ length: criteria }, (_, n) => met(n + 1)), extras }));
  return must(await build('--done', 'verify'));
}

describe('the start of a build', () => {
  it('creates the branch of the item from the target branch, records it, and prints the first action', async () => {
    await ready();
    const main = head();
    // The repository may be on another branch, which is no part of the item.
    p.git(p.repo, 'checkout', '--quiet', '-b', 'other');
    commit('other.txt', 'other\n');

    const action = await due();

    expect(p.git(p.repo, 'branch', '--show-current')).toBe(BRANCH);
    expect(head()).toBe(main);
    expect(state().build).toEqual({
      branch: BRANCH,
      base: main,
      started: NOW,
      tasks: { '01': { status: 'implement', base: main, attempts: [{ n: 1, tier: 'standard' }] } },
    });
    // The prompts are in a folder of this project alone, which nobody else can open.
    const file = promptFile(action);
    expect(file.slice(join(p.root, 'tmp').length)).toMatch(
      /^\/msg-[0-9a-f]{8}\/shop\/01\/task-01-implement-1\.md$/,
    );
    expect(statSync(join(file, '../../..')).mode & 0o077).toBe(0);
    expect(action).toEqual({
      item: '01',
      action: 'implement',
      task: '01',
      attempt: 1,
      agent: 'msg:implementer',
      model: 'sonnet',
      prompt: `Read ${file} and do what it says.`,
      then: 'msg build 01 --done implement',
      reason: null,
      report: null,
    });
    expect((await build()).out).toEqual([
      `01 — ${TITLE} · task 01 of 01 — Store the link · attempt 1`,
      'do     spawn the agent msg:implementer on the model sonnet, with this as its whole prompt:',
      `       Read ${file} and do what it says.`,
      'then   msg build 01 --done implement',
    ]);
    // From here on the item is listed by the task its build is at.
    expect((await p.msg(p.repo, 'status')).out).toEqual([
      `01 — ${TITLE}  ·  build · task 01 of 01  ·  /msg:build 01`,
    ]);
  });

  it('hands the implementer the paths of what it reads, and the checks, on the model of its tier', async () => {
    await ready([{ ...STORE, flags: ['--tier', 'light'] }]);
    p.edit('project.yml', 'build:\n', 'build:\n  light: a-small-model\n');

    const action = await due();

    expect(action.model).toBe('a-small-model');
    const prompt = promptOf(action);
    for (const path of [
      ...TASK_PATHS(),
      p.repo,
      ...CHECKS.map((name) => `node ${tools('check.js')} ${name}`),
    ]) {
      expect(prompt).toContain(path);
    }
    // A path, never the document: nothing of the task's own text is pasted.
    expect(prompt).not.toContain('cannot be guessed');
  });

  it('refuses a project with no checks, then a repository with uncommitted changes', async () => {
    await ready([STORE], { checks: null });

    expect(await build()).toEqual({
      ...refusal,
      err: 'error: project.yml has no build.checks — name the commands that must pass before a task is accepted\n',
    });

    p.edit('project.yml', 'build:\n', 'build:\n  checks: sh -c "npm test\n');
    expect(await build()).toEqual({ ...refusal, err: expect.stringContaining('build.checks') });

    p.edit('project.yml', /^  checks: .*$/m, `  checks: node ${tools('check.js')} types`);
    code('notes.txt', 'mine\n');

    expect(await build()).toEqual({
      ...refusal,
      err: `error: ${p.repo} has uncommitted changes — commit or stash them before a build\n`,
    });
    expect(state().build).toBeUndefined();
    expect(p.git(p.repo, 'branch', '--show-current')).toBe('main');
  });

  it('refuses an item whose review is not recorded, and names the step that is due', async () => {
    await ready([STORE], { review: false });

    const result = await build();

    expect(result).toEqual(refusal);
    expect(result.err).toContain('the step review');
  });

  it('refuses a hotfix that could skip the red check, with what would lift it, and takes no change of tests alone', async () => {
    await ready([STORE], { kind: 'hotfix', test: null });
    expect(await build()).toEqual({ ...refusal, err: expect.stringContaining('build.test') });

    p.edit('project.yml', 'build:\n', `build:\n  test: node ${tools('run.js')}\n`);
    p.edit(taskFile(1, STORE), '(FR1) Creating', '(FR1) (read) Creating');
    expect(await build()).toEqual({ ...refusal, err: expect.stringContaining('criterion') });

    p.edit(taskFile(1, STORE), '(FR1) (read) Creating', '(FR1) Creating');
    p.edit(taskFile(1, STORE), '**Kind:** code', '**Kind:** docs');
    expect(await build()).toEqual({ ...refusal, err: expect.stringMatching(/ its kind to code/) });
    expect(state().build).toBeUndefined();

    p.edit(taskFile(1, STORE), '**Kind:** docs', '**Kind:** code');
    await due();
    code('test/links.test.js', '// passes\n');
    must(await build('--done', 'implement'));
    expect(task().attempts[0]).toMatchObject({ outcome: 'not red' });
  });

  it('starts no task the tasks gate refuses, and lists its problems', async () => {
    await ready();
    // The first task was changed after the review: nothing is started for it.
    p.edit(taskFile(1, STORE), 'What the task is for.', '');
    expect(await build()).toMatchObject({ code: 1, out: [expect.stringContaining('## Context')] });
    expect(state().build).toBeUndefined();
    expect(p.git(p.repo, 'branch', '--show-current')).toBe('main');

    p.edit(taskFile(1, STORE), '## Context\n', '## Context\n\nWhat the task is for.\n');
    await accept(implement, 2);
    must(await p.msg(p.repo, 'task', 'new', '01', FIX.title));

    const refused = await build();

    expect(refused).toMatchObject({ code: 1, err: expect.stringMatching(/^error: .*\n$/) });
    expect(refused.out.length).toBeGreaterThan(0);
    for (const line of refused.out)
      expect(line).toMatch(/^ {2}problem {2}.*02-refuse-an-empty-list/);
    expect(state().build!.tasks['02']).toBeUndefined();
  });

  it('refuses a report of what is not due, and changes nothing', async () => {
    await ready();
    expect(await build('--done', 'everything')).toMatchObject({ code: 2, out: [] });
    expect(await build('--done', 'implement')).toEqual(refusal);
    expect(state().build).toBeUndefined();
    expect(p.git(p.repo, 'branch', '--show-current')).toBe('main');

    await due();
    implement();
    expect(await build('--done', 'cleanup')).toEqual(refusal);
    expect(changed()).toBe('?? src/\n?? test/');
    expect(stashes()).toEqual([]);

    must(await build('--done', 'implement'));
    expect(await build('--done', 'implement')).toEqual(refusal);
    expect(checks()).toEqual(CHECKS);
  });

  it('goes back to the branch of the build on a later run, and refuses when it cannot', async () => {
    await ready();
    await due();

    p.git(p.repo, 'checkout', '--quiet', 'main');
    await due();
    expect(p.git(p.repo, 'branch', '--show-current')).toBe(BRANCH);

    p.git(p.repo, 'checkout', '--quiet', 'main');
    code('notes.txt', 'mine\n');
    expect(await build()).toEqual(refusal);
    expect(p.git(p.repo, 'branch', '--show-current')).toBe('main');
  });

  describe('on a branch that is not as the build left it', () => {
    /** An item with its first task accepted and a second one due. The commit of the first. */
    async function oneAccepted(): Promise<string> {
      await ready();
      // An item of another home with the same number, built before this one.
      const other = ['-m', 'feat: another item', '-m', 'Task: 01/01'];
      p.git(p.repo, 'commit', '--quiet', '--allow-empty', ...other);
      await accept(implement, 2);
      const accepted = head();
      await addTask(2, FIX);
      return accepted;
    }
    const leave = () => {
      p.git(p.repo, 'checkout', '--quiet', 'main');
      p.git(p.repo, 'branch', '--quiet', '-D', BRANCH);
    };

    it('goes on from the branch of the remote, and refuses one that lacks an accepted task', async () => {
      const accepted = await oneAccepted();
      // A second machine: its clone knows the branch by the remote only.
      p.git(p.repo, 'remote', 'add', 'origin', join(p.root, 'origin.git'));
      p.git(p.repo, 'update-ref', `refs/remotes/origin/${BRANCH}`, accepted);
      leave();

      expect(await due()).toMatchObject({ action: 'implement', task: '02' });
      expect(p.git(p.repo, 'branch', '--show-current')).toBe(BRANCH);
      expect(head()).toBe(accepted);

      p.git(p.repo, 'reset', '--quiet', '--hard', 'main');
      expect(await build()).toEqual({ ...refusal, err: expect.stringContaining('task 01') });
    });

    it('starts it again from the target only when the target holds every accepted task', async () => {
      const accepted = await oneAccepted();
      leave();

      expect(await build()).toEqual({ ...refusal, err: expect.stringContaining(BRANCH) });
      expect(p.git(p.repo, 'branch', '--format=%(refname:short)')).toBe('main');

      // The item shipped as one commit, which names the task and is not the commit msg made.
      p.git(p.repo, 'merge', '--quiet', '--squash', accepted);
      p.git(p.repo, 'commit', '--quiet', '-m', 'feat: share a list', '-m', 'Task: 01/01');
      const shipped = head();

      expect(await due()).toMatchObject({ action: 'implement', task: '02' });
      expect(p.git(p.repo, 'branch', '--show-current')).toBe(BRANCH);
      expect(head()).toBe(shipped);
    });
  });
});

describe('msg build --done implement', () => {
  it('shows the tests fail without the change and pass with it, runs each check once, and hands over to the verifier', async () => {
    await ready();
    commit('README.md', '# Shop\n');
    await due();
    implement();
    code('README.md', '# Shop\n\nLists have links.\n');

    must(await build('--done', 'implement'));

    expect(runs()).toEqual([['test/links.test.js'], ['test/links.test.js']]);
    expect(checks()).toEqual(CHECKS);
    expect(task()).toMatchObject({
      status: 'verify',
      red: {
        files: ['test/links.test.js'],
        evidence: expect.stringContaining("Cannot find module '../src/links.js'"),
      },
      fingerprint: expect.stringMatching(/^[0-9a-f]{64}$/),
    });
    // The tree is as the implementer left it.
    expect(changed()).toBe('M README.md\n?? src/\n?? test/');

    const action = await due();
    expect(action).toMatchObject({
      action: 'verify',
      task: '01',
      attempt: 1,
      agent: 'msg:verifier',
      model: 'sonnet',
      then: 'msg build 01 --done verify',
    });
    const prompt = promptOf(action);
    const diff = readFileSync(/\S+\.diff/.exec(prompt)![0], 'utf8');
    expect(diff).toContain(`+${MODULE}`);
    expect(diff).toContain('+Lists have links.');
    for (const path of TASK_PATHS()) expect(prompt).toContain(path);
    expect(prompt).toContain(task().red!.evidence);
    expect(prompt).toContain('msg build 01 --verdict ');
  });

  it('ends an attempt that changed nothing, that has no test, or whose tests pass without the change; stops after three; and --retry gives three more', async () => {
    await ready();
    await due();

    must(await build('--done', 'implement'));
    expect(await due()).toMatchObject({ action: 'implement', attempt: 2, model: 'sonnet' });

    code('src/links.js', MODULE);
    must(await build('--done', 'implement'));
    // The third attempt runs one tier above the task's own.
    expect(await due()).toMatchObject({ action: 'implement', attempt: 3, model: 'opus' });

    code('test/links.test.js', '// proves nothing\n');
    must(await build('--done', 'implement'));

    expect(task().attempts.map((attempt) => attempt.outcome)).toEqual([
      'no change',
      'no test',
      'not red',
    ]);
    expect(task().status).toBe('failed');
    const stop = await due();
    expect(stop).toMatchObject({
      action: 'stop',
      task: '01',
      agent: null,
      prompt: null,
      then: null,
    });
    for (const outcome of ['no change', 'no test', 'not red']) {
      expect(stop.reason).toContain(outcome);
    }
    // Nothing the attempts wrote is taken away.
    expect(readFileSync(join(p.repo, 'src/links.js'), 'utf8')).toBe(MODULE);
    expect(stashes()).toEqual([]);
    expect(await build('--done', 'implement')).toEqual(refusal);

    const again = JSON.parse(must(await build('--retry', '--json')).out.join('\n')) as Action;
    expect(again).toMatchObject({ action: 'implement', attempt: 4, model: 'sonnet' });
    expect(await due()).toEqual(again);
    expect(await build('--retry')).toEqual(refusal);

    must(await build('--done', 'implement'));
    expect(await due()).toMatchObject({ action: 'implement', attempt: 5 });
  });

  it('ends the attempt at the first check that fails, with the command and the log, and reports it once the task is accepted', async () => {
    await ready();
    await due();
    implement();
    failCheck('lint');

    must(await build('--done', 'implement'));

    expect(checks()).toEqual(['types', 'lint']);
    const [attempt] = task().attempts;
    expect(attempt).toMatchObject({
      outcome: 'checks failed',
      detail: expect.stringContaining(`node ${tools('check.js')} lint`),
    });
    expect(readFileSync(attempt!.log!, 'utf8')).toContain('lint found a problem');
    expect(await due()).toMatchObject({ action: 'implement', attempt: 2 });

    // What fails may be outside the repository, so a tree with no new change is checked again.
    failCheck('lint', false);
    must(await build('--done', 'implement'));
    // Only a task that was rejected gets a verifier of the tier above.
    expect(await due()).toMatchObject({ action: 'verify', attempt: 2, model: 'sonnet' });
    must(await report({ criteria: [met(1), met(2)] }));
    must(await build('--done', 'verify'));
    expect((await due()).report).toContain(attempt!.detail);
  });

  it('ends the attempt when the tests fail with the change in place, also when they are all that changed', async () => {
    await ready();
    await due();
    code('test/links.test.js', `${TEST}throw new Error('it always fails');\n`);
    must(await build('--done', 'implement'));

    await due();
    code('src/links.js', MODULE);
    must(await build('--done', 'implement'));

    const [first, second] = task().attempts;
    expect([first!.outcome, second!.outcome]).toEqual(['checks failed', 'checks failed']);
    expect(checks()).toEqual([]);
  });

  it('skips the red check of a documentation task, of a task that is only read and of a project with no test command, and says which', async () => {
    const docs: TaskSpec = {
      title: 'Document links',
      criteria: '- [ ] (FR1) The README says how to create a link.',
      flags: ['--kind', 'docs'],
    };
    const read: TaskSpec = {
      title: 'Name the table',
      criteria: '- [ ] (FR2) (read) The table is named links.',
    };
    await ready([docs, read, STORE]);

    await accept(() => code('README.md', '# Shop\n\nCreate a link with `links`.\n'), 1);
    await accept(() => code('src/schema.js', "exports.table = 'links';\n"), 1);
    p.edit('project.yml', /^  test: .*\n/m, '');
    await accept(implement, 2);

    expect(runs()).toEqual([]);
    const { report: said } = await due();
    for (const [number, why] of [
      ['01', 'docs'],
      ['02', '(read)'],
      ['03', 'build.test'],
    ] as const) {
      expect(task(number).red!.skipped).toContain(why);
      expect(said).toContain(task(number).red!.skipped);
    }
    expect(p.git(p.repo, 'log', '-3', '--format=%s').split('\n')).toEqual([
      'feat: Store the link',
      'feat: Name the table',
      'docs: Document links',
    ]);
  });

  it('stops when the change cannot be put back, says where it is, and pops no stash but its own', async () => {
    // A test run that writes a file where the change, set aside, has one.
    await ready([STORE], { test: 'clash.js' });
    writeFileSync(
      tools('clash.js'),
      "const fs = require('node:fs');\nif (!fs.existsSync('src/links.js')) { fs.mkdirSync('src', { recursive: true }); fs.writeFileSync('src/links.js', 'left by the run'); process.exit(1); }\n",
    );
    await due();
    // A stash of the person's own.
    code('notes.txt', 'mine\n');
    p.git(p.repo, 'stash', 'push', '--quiet', '--include-untracked', '--message', 'mine');
    implement();

    must(await build('--done', 'implement'));

    expect(task().attempts[0]).toMatchObject({ outcome: 'red check broke' });
    expect(stashes()).toEqual([`On ${BRANCH}: ${RED_STASH}`, `On ${BRANCH}: mine`]);
    const stop = await due();
    expect(stop).toMatchObject({ action: 'stop', task: '01' });
    expect(stop.reason).toContain(RED_STASH);
    // While the stash still holds the change, a retry would start without it.
    expect(await build('--retry')).toEqual(refusal);

    rmSync(join(p.repo, 'src/links.js'));
    p.git(p.repo, 'stash', 'pop', '--quiet', 'stash@{0}');
    expect(readFileSync(join(p.repo, 'src/links.js'), 'utf8')).toBe(MODULE);
    const again = JSON.parse(must(await build('--retry', '--json')).out.join('\n')) as Action;
    expect(again).toMatchObject({ action: 'implement', attempt: 2 });
    // The implementer may touch no stash, and has nothing to fix for a check msg could not run.
    expect(promptOf(again)).toContain('Attempt 1');
    expect(promptOf(again)).not.toContain(RED_STASH);
  });

  it('puts back first what a red check that was cut short left aside', async () => {
    await ready();
    await due();
    implement();
    // What a check leaves when it is killed while the tests run: the stash, and its name in the state.
    const cut = state();
    p.git(p.repo, 'stash', 'push', '--quiet', '-u', '--message', RED_STASH, '--', 'src');
    writeState(join(p.project, dirname(DOC)), {
      ...cut,
      build: {
        ...cut.build!,
        tasks: { '01': { ...cut.build!.tasks['01']!, aside: { stash: RED_STASH } } },
      },
    });
    // A person made a stash since then, so the one of the check is no longer the last.
    code('notes.txt', 'mine\n');
    p.git(p.repo, 'stash', 'push', '--quiet', '-u', '--message', 'mine', '--', 'notes.txt');

    must(await build('--done', 'implement'));

    expect(task()).toMatchObject({ status: 'verify', red: { files: ['test/links.test.js'] } });
    expect(task().aside).toBeUndefined();
    expect(readFileSync(join(p.repo, 'src/links.js'), 'utf8')).toBe(MODULE);
    expect(stashes()).toEqual([`On ${BRANCH}: mine`]);
  });

  it('keeps in the state what is aside while the tests run, and lets no second msg build in', async () => {
    // A test command that looks at the state, and asks msg what is due as a second session would.
    await ready([STORE], { test: 'peek.js' });
    writeFileSync(
      tools('peek.js'),
      `const fs = require('node:fs');
const { status, stderr } = require('node:child_process').spawnSync('node', [${JSON.stringify(CLI)}, 'build', '01'], { encoding: 'utf8' });
const { aside } = JSON.parse(fs.readFileSync(${JSON.stringify(join(p.home, STATE))}, 'utf8')).build.tasks['01'];
fs.appendFileSync(${JSON.stringify(tools('peeks'))}, JSON.stringify({ aside, status, stderr }) + '\\n');
for (const file of process.argv.slice(2)) require(require('node:path').resolve(file));
`,
    );
    await due();
    implement();
    // What a call that was killed leaves behind: the number of a process that has ended.
    writeFileSync(join(p.repo, '.git/msg-build.lock'), String(spawnSync('true').pid));

    must(await build('--done', 'implement'));

    expect(JSON.parse(linesOf('peeks')[0]!)).toEqual({
      aside: { stash: RED_STASH },
      status: 1,
      stderr: expect.stringMatching(/^error: .*\n$/),
    });
    expect(task()).toMatchObject({ status: 'verify' });
    expect(changed()).toBe('?? src/\n?? test/');
  });
});

describe('msg build --verdict', () => {
  it('refuses a verdict that leaves a criterion out, with what is wrong, and takes the corrected one as the argument itself', async () => {
    await ready();
    await due();
    implement();
    must(await build('--done', 'implement'));
    const send = (from: string, input = '') =>
      spawnSync('node', [CLI, 'build', '01', '--verdict', from], {
        cwd: p.repo,
        input,
        encoding: 'utf8',
      });

    const refused = send('-', JSON.stringify({ criteria: [met(1)] }));

    expect(refused.status).toBe(1);
    expect(refused.stdout).toMatch(/^ {2}problem {2}criterion 2 /m);
    expect(refused.stderr).toMatch(/^error: .*\n$/);
    expect(task().attempts[0]!.verdict).toBeUndefined();

    expect(send(JSON.stringify({ criteria: [met(1), met(2)] }, null, 2)).status).toBe(0);
    expect(task().attempts[0]!.verdict).toBeDefined();
  });
});

describe('msg build --done verify', () => {
  it('accepts a task no verdict rejects: ticks its boxes, commits the code, then the home, and ends the build with a report', async () => {
    await ready();
    await due();
    implement();
    must(await build('--done', 'implement'));
    expect(await build('--done', 'verify')).toEqual(refusal);
    must(await report({ criteria: [met(1), met(2)] }));

    const accepted = must(await build('--done', 'verify'));

    // The tree did not change after the checks passed, so no check ran twice.
    expect(checks()).toEqual(CHECKS);
    expect(p.read(taskFile(1, STORE))).toContain('- [x] (FR1) Creating');
    expect(p.read(taskFile(1, STORE))).toContain('- [x] (FR2) (read) The token');
    expect(task().attempts.map((attempt) => attempt.outcome)).toEqual(['accepted']);
    expect(p.git(p.repo, 'log', '-1', '--format=%B').trim()).toBe(
      'feat: Store the link\n\nTask: 01/01',
    );
    expect(changed()).toBe('');
    expect(p.commits().slice(0, 2)).toEqual([
      `${ADA}|docs: item 01, build done`,
      `${ADA}|docs: item 01, task 01 accepted`,
    ]);
    // The home was committed after the code: its commit names the commit of the code.
    const recorded = JSON.parse(p.git(p.home, 'show', `HEAD~1:${STATE}`)) as ItemState;
    expect(recorded.build!.tasks['01']).toMatchObject({ status: 'accepted', commit: head() });
    expect(recorded.build!.done).toBeUndefined();
    expect(
      p.git(p.home, 'status', '--porcelain', '--', 'shop/docs/roadmap', 'shop/docs/tasks'),
    ).toBe('');
    // The engine ran before that commit: the status it derives from the boxes is in it.
    expect(p.git(p.home, 'show', `HEAD:shop/${DOC}`)).toContain('**Status:** done');

    // The report is only read: the end is recorded once, and the repository stays where it is.
    vi.stubEnv('MSG_NOW', '2027-01-01T00:00:00.000Z');
    p.git(p.repo, 'checkout', '--quiet', 'main');
    code('notes.txt', 'mine\n');
    const done = await due();
    expect(p.git(p.repo, 'branch', '--show-current')).toBe('main');
    expect(state()).toMatchObject({ steps: { build: { done: NOW } }, build: { done: NOW } });
    expect(done).toMatchObject({ action: 'done', task: null, then: null });
    expect(accepted.out.join('\n')).toContain(done.report!);
    for (const part of [
      'Store the link',
      task().commit!.slice(0, 7),
      task().red!.evidence!,
      'Open a link on a real phone.',
      `the item ships when this branch reaches main`,
      BRANCH,
    ]) {
      expect(done.report).toContain(part);
    }
    expect((await p.msg(p.repo, 'next', '01')).out).toContain('step  none');
  });

  it('rejects for a criterion that is not met or a finding, and tells each later agent every failure', async () => {
    await ready();
    // The task cites A-12, the item A-13, and nothing S-4.
    p.edit(DOC, '- A-12: the link', '- A-13: the link');
    await due();
    implement();
    must(await build('--done', 'implement'));
    const where = 'src/links.js:1';
    must(
      await report({
        criteria: [met(1), { n: 2, verdict: 'not met', evidence: 'the token is logged' }],
        findings: [
          { kind: 'bug', where, what: 'an empty list crashes' },
          { kind: 'rule', rule: 'A-12', where, what: 'no handler creates it' },
          { kind: 'rule', rule: 'A-13', where, what: 'a query changes it' },
          { kind: 'rule', rule: 'S-4', where, what: 'a long line' },
        ],
      }),
    );

    must(await build('--done', 'verify'));

    const failing = [
      'the token is logged',
      'an empty list crashes',
      'no handler creates it',
      'a query changes it',
    ];
    const [attempt] = task().attempts;
    expect(attempt!.outcome).toBe('rejected');
    for (const part of failing) expect(attempt!.detail).toContain(part);
    expect(attempt!.detail).not.toContain('a long line');
    expect(p.read(taskFile(1, STORE))).not.toContain('[x]');
    expect(head()).toBe(task().base);

    const retry = await due();
    expect(retry).toMatchObject({ action: 'implement', attempt: 2 });
    for (const part of [attempt!.log!, ...failing]) expect(promptOf(retry)).toContain(part);

    // The tree is still the one that was rejected: no check runs, and no verifier reads it again.
    must(await build('--done', 'implement'));
    must(await build('--done', 'implement'));
    expect(task().attempts.map(({ outcome }) => outcome)).toEqual([
      'rejected',
      'no change',
      'no change',
    ]);
    expect(checks()).toEqual(CHECKS);

    // After a --retry it is judged again: a person may have changed the task instead.
    must(await build('--retry'));
    must(await build('--done', 'implement'));
    const verify = await due();
    // Once a task was rejected, its verifier runs one tier above.
    expect(verify).toMatchObject({ action: 'verify', attempt: 4, model: 'opus' });
    for (const part of failing) expect(promptOf(verify)).toContain(part);
  });

  it('runs the checks again when the tree changed after they passed, and ends the attempt when one fails', async () => {
    await ready();
    commit('README.md', '# Shop\n');
    await due();
    implement();
    code('README.md', '# Shop\n\nLists have links.\n');
    must(await build('--done', 'implement'));
    must(await report({ criteria: [met(1), met(2)] }));
    // The same lines of `git status` as before: only the content of a file git knows is another.
    code('README.md', '# Shop\n\nChanged after the checks.\n');
    failCheck('types');
    // The verifier may end in another session, with the folder of the first one gone.
    rmSync(join(p.root, 'tmp'), { recursive: true });
    useTemporary('later');

    must(await build('--done', 'verify'));

    const [attempt] = task().attempts;
    expect(attempt).toMatchObject({ outcome: 'checks failed' });
    expect(readFileSync(attempt!.log!, 'utf8')).toContain('types found a problem');
    expect(head()).toBe(task().base);
    expect(p.read(taskFile(1, STORE))).not.toContain('[x]');

    // The tree of before is no tree a verifier rejected, so it is checked and judged like any other.
    code('README.md', '# Shop\n\nLists have links.\n');
    failCheck('types', false);
    must(await build('--done', 'implement'));
    expect(await due()).toMatchObject({ action: 'verify', attempt: 2 });
  });

  it('refuses a change that was committed by hand, and goes on once the commit is taken back', async () => {
    await ready();
    await due();
    const takeBack = (refused: Result) => {
      expect(refused).toEqual(refusal);
      const [, command = ''] = /with git (reset --soft [0-9a-f]+)/.exec(refused.err) ?? [];
      p.git(p.repo, ...command.split(' '));
    };
    implement();
    p.git(p.repo, 'add', '--all');
    p.git(p.repo, 'commit', '--quiet', '--message', 'feat: mine');
    code('src/more.js', '// more\n');
    takeBack(await build('--done', 'implement'));
    must(await build('--done', 'implement'));

    must(await report({ criteria: [met(1), met(2)] }));
    p.git(p.repo, 'add', '--all');
    p.git(p.repo, 'commit', '--quiet', '--message', 'feat: mine again');
    takeBack(await build('--done', 'verify'));
    must(await build('--done', 'verify'));

    expect(task()).toMatchObject({ status: 'accepted', commit: head() });
  });

  it('stops when git refuses the commit, with the boxes open again, and accepts once the commit goes through', async () => {
    await ready();
    await due();
    implement();
    must(await build('--done', 'implement'));
    must(await report({ criteria: [met(1), met(2)] }));
    const hook = join(p.repo, '.git/hooks/pre-commit');
    mkdirSync(dirname(hook), { recursive: true });
    writeFileSync(
      hook,
      '#!/bin/sh\necho "> shop precommit"\necho "src/links.js:1 error: a long line"\necho "2 files"\nexit 1\n',
    );
    chmodSync(hook, 0o755);
    // The verifier may end in another session, with the folder of the first one gone.
    rmSync(join(p.root, 'tmp'), { recursive: true });
    useTemporary('later');

    must(await build('--done', 'verify'));

    expect(task()).toMatchObject({ status: 'verify' });
    expect(p.read(taskFile(1, STORE))).not.toContain('[x]');
    const stop = await due();
    expect(stop).toMatchObject({ action: 'stop', task: '01' });
    expect(stop.reason).toContain('src/links.js:1 error: a long line');
    const { log } = task().attempts[0]!;
    expect(stop.reason).toContain(log);
    expect(readFileSync(log!, 'utf8')).toContain('> shop precommit');
    // The verdict was taken and no verifier is at work: another one is not of this tree.
    expect(await report({ criteria: [met(1), met(2)] })).toEqual(refusal);

    rmSync(hook);
    must(await build('--done', 'verify'));
    expect(task()).toMatchObject({ status: 'accepted', commit: head() });
    expect(checks()).toEqual(CHECKS);
  });

  it('decides again an acceptance that was cut short before its commit, and finds a commit that was made', async () => {
    await ready();
    await due();
    implement();
    must(await build('--done', 'implement'));
    must(await report({ criteria: [met(1), met(2)] }));
    // What a call leaves when it is killed right after it decided: the outcome, and nothing done about it.
    const folder = join(p.project, dirname(DOC));
    const open = state();
    const verifying = open.build!.tasks['01']!;
    const attempts = [{ ...verifying.attempts[0]!, outcome: 'accepted' as const }];
    const decided = {
      ...open,
      build: { ...open.build!, tasks: { '01': { ...verifying, attempts } } },
    };
    writeState(folder, decided);
    code('src/links.js', `${MODULE}// changed after the decision\n`);

    expect(await due()).toMatchObject({ action: 'done' });

    // The tree was not the one the checks passed on, so they ran again before the commit.
    expect(checks()).toEqual([...CHECKS, ...CHECKS]);
    expect(task()).toMatchObject({ status: 'accepted', commit: head() });

    // Killed right after the commit of the code instead: the commit is found, and not made again.
    writeState(folder, decided);

    expect(await due()).toMatchObject({ action: 'done' });
    expect(task()).toMatchObject({ status: 'accepted', commit: head() });
    expect(p.git(p.repo, 'rev-list', '--count', `main..${BRANCH}`)).toBe('1');
  });

  it('finishes on the next call an acceptance that stopped between the commit of the code and the commit of the home', async () => {
    const second: TaskSpec = { title: 'Read the link', criteria: '- [ ] (FR2) Reading works.' };
    await ready([{ ...STORE, criteria: '- [ ] (FR1) Creating a link stores a token.' }, second]);
    await due();
    implement();
    must(await build('--done', 'implement'));
    must(await report({ criteria: [met(1)] }));
    // The home cannot commit: it signs its commits, and nothing can sign.
    p.git(p.home, 'config', 'gpg.program', 'false');
    p.git(p.home, 'config', 'commit.gpgsign', 'true');

    const stopped = await build('--done', 'verify');

    expect(stopped).toMatchObject({ code: 1, err: expect.stringMatching(/^error: .*\n$/) });
    expect(p.git(p.repo, 'log', '-1', '--format=%s')).toBe('feat: Store the link');
    expect(p.commits()[0]).not.toContain('task 01 accepted');

    p.git(p.home, 'config', 'commit.gpgsign', 'false');
    const next = await due();

    expect(p.commits()[0]).toBe(`${ADA}|docs: item 01, task 01 accepted`);
    expect(p.git(p.repo, 'rev-list', '--count', `main..${BRANCH}`)).toBe('1');
    expect(next).toMatchObject({ action: 'implement', task: '02', attempt: 1 });
  });
});

describe('the end of a build', () => {
  const EXTRA = 'src/expiry.js:1 an expiry option no criterion asks for';

  /** One task, accepted with an extra: the clean-up is due. */
  async function toCleanup(): Promise<Action> {
    await ready();
    await accept(
      () => {
        implement();
        code('src/expiry.js', 'exports.days = 30;\n');
      },
      2,
      [EXTRA],
    );
    return due();
  }

  it('asks for a clean-up when a task left extras, and commits what the clean-up removed', async () => {
    const action = await toCleanup();

    expect(action).toMatchObject({
      action: 'cleanup',
      task: null,
      agent: 'msg:cleaner',
      then: 'msg build 01 --done cleanup',
    });
    for (const part of [EXTRA, ...ITEM_PATHS(), join(p.project, TASKS)]) {
      expect(promptOf(action)).toContain(part);
    }
    expect(state().build!.done).toBeUndefined();

    // As many lines as before, in another file: a clean-up may not add more than it removes.
    rmSync(join(p.repo, 'src/expiry.js'));
    code('src/days.js', 'exports.days = 0;\n');
    must(await build('--done', 'cleanup'));

    expect(state().build!.cleanup).toMatchObject({ outcome: 'removed', commit: head() });
    expect(p.git(p.repo, 'log', '-1', '--format=%s')).toBe(
      'refactor: remove what item 01 does not need',
    );
    expect(checks()).toEqual([...CHECKS, ...CHECKS]);
    const { report: said } = await due();
    // What was named may be gone: the list says where to see it.
    expect(said!.split('\n').find((line) => line.startsWith('extras'))).toContain(
      head().slice(0, 7),
    );
  });

  it('refuses a clean-up that adds more lines than it removes, sets it aside, and ends the build', async () => {
    await toCleanup();
    const accepted = head();
    // One line less and two more, each in a new file. Git was told of one of them, as an agent may do.
    rmSync(join(p.repo, 'src/expiry.js'));
    code('src/days.js', 'exports.days = 0;\n');
    code('src/more.js', '// a new file\n');
    p.git(p.repo, 'add', '--intent-to-add', 'src/more.js');

    must(await build('--done', 'cleanup'));

    expect(state().build!.cleanup).toMatchObject({ outcome: 'refused: it added lines' });
    expect(head()).toBe(accepted);
    expect(changed()).toBe('');
    expect(stashes()).toEqual([`On ${BRANCH}: msg refused clean-up 01`]);
    const done = await due();
    expect(done).toMatchObject({ action: 'done' });
    for (const part of [EXTRA, 'refused: it added lines', 'msg refused clean-up 01']) {
      expect(done.report).toContain(part);
    }
  });

  it('refuses a clean-up that breaks a check, and sets it aside', async () => {
    await toCleanup();
    const accepted = head();
    rmSync(join(p.repo, 'src/expiry.js'));
    failCheck('lint');

    must(await build('--done', 'cleanup'));

    expect(state().build!.cleanup).toMatchObject({ outcome: 'refused: checks failed' });
    expect(head()).toBe(accepted);
    expect(stashes()).toEqual([`On ${BRANCH}: msg refused clean-up 01`]);
  });

  it('refuses a clean-up that was committed by hand, and records one that changed nothing', async () => {
    await toCleanup();
    const accepted = head();
    commit('src/more.js', '// a new file\n');

    expect(await build('--done', 'cleanup')).toEqual(refusal);
    expect(state().build!.cleanup).toBeUndefined();

    p.git(p.repo, 'reset', '--quiet', '--hard', accepted);
    must(await build('--done', 'cleanup'));
    expect(state().build!.cleanup).toMatchObject({ outcome: 'nothing to remove' });
    // One clean-up is all a build has.
    expect(await build('--done', 'cleanup')).toEqual(refusal);
  });

  it('starts the clean-up again after a task that appeared while it was due', async () => {
    await toCleanup();
    await addTask(2, FIX);
    must(await build());
    code('test/empty.test.js', "require('node:assert').ok(require('../src/empty.js'));\n");
    code('src/empty.js', 'module.exports = true;\n');
    must(await build('--done', 'implement'));
    must(await report({ criteria: [met(1)] }));
    must(await build('--done', 'verify'));
    expect(await due()).toMatchObject({ action: 'cleanup' });

    // The commit of the task is no commit of the clean-up.
    must(await build('--done', 'cleanup'));
    expect(state().build!.cleanup).toMatchObject({ outcome: 'nothing to remove' });
  });

  it('is due again for a task that appears after it, and builds that task on the branch that is there', async () => {
    await ready();
    await accept(implement, 2);
    expect(state().steps.build).toBeDefined();
    await addTask(2, FIX);
    // The commit of the task would take in whatever a person left in the tree.
    code('notes.txt', 'mine\n');
    expect(await build()).toEqual(refusal);
    expect(state().build!.tasks['02']).toBeUndefined();
    rmSync(join(p.repo, 'notes.txt'));

    const action = await due();

    expect(action).toMatchObject({ action: 'implement', task: '02', attempt: 1 });
    expect(state().steps.build).toBeUndefined();
    expect(p.git(p.repo, 'branch', '--show-current')).toBe(BRANCH);

    code('test/empty.test.js', "require('node:assert').ok(require('../src/empty.js'));\n");
    code('src/empty.js', 'module.exports = true;\n');
    must(await build('--done', 'implement'));
    must(await report({ criteria: [met(1)] }));
    must(await build('--done', 'verify'));
    expect(p.git(p.repo, 'log', '-1', '--format=%s')).toBe('fix: Refuse an empty list');
    expect(state().steps.build).toBeDefined();
  });
});
