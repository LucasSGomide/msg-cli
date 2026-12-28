// What a test plays in place of a session and its agents: a project whose tests and
// checks are scripts the test controls, and the edits and the verdicts of a build.

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { expect, vi } from 'vitest';

import { loadConfig } from '../../templates/scripts/roadmap-sync.mjs';
import { findItem, slugOf } from '../../src/core/item';
import { readState, type BuildTask } from '../../src/core/state';
import { planningProject, type PlanningProject, type Result } from './planning-project';

export const TITLE = 'Share a list by link';
export const SLUG = '01-share-a-list-by-link';
export const DOC = `docs/roadmap/${SLUG}/README.md`;
export const STATE = `shop/docs/roadmap/${SLUG}/state.json`;
export const TASKS = `docs/tasks/${SLUG}`;
/** The branch the item is built on, when it is a feature. */
export const BRANCH = `feat/${SLUG}`;

export const IDEA = {
  Problem: 'Nobody can read a list without an account.',
  'User needs': '- **UN1** As a list owner, I need to share a list, so that others can read it.',
  Requirements:
    '- **FR1** (UN1) The owner can create a link to a list.\n- **FR2** (UN1) Anyone with the link can read the list.',
  'Out of scope': '- Editing through a link.',
};
export const ITEM = {
  Rules: '- A-12: the link is created by a command handler.',
  Work: 'A new module, `src/links.js`.\n\nAfter the build:\n\n- Open a link on a real phone.',
};

export interface TaskSpec {
  readonly title: string;
  readonly criteria: string;
  readonly flags?: readonly string[];
}

/** A task with one criterion a test proves and one that is read. */
export const STORE: TaskSpec = {
  title: 'Store the link',
  criteria:
    '- [ ] (FR1) Creating a link stores a token that cannot be guessed.\n- [ ] (FR2) (read) The token never appears in a log line.',
};

/** A task that is added to an item once it is built. */
export const FIX: TaskSpec = {
  title: 'Refuse an empty list',
  criteria: '- [ ] An empty list gets no link.',
  flags: ['--kind', 'fix'],
};

/** What `msg build --json` prints. */
export interface Action {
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

/** The project of the test that runs. `project` and `ready` start it, and the test removes it. */
export let p: PlanningProject;

export const refusal = { code: 1, out: [], err: expect.stringMatching(/^error: .*\n$/) };

export const must = (result: Result): Result => {
  expect(result, `${result.out.join('\n')}${result.err}`).toMatchObject({ code: 0 });
  return result;
};

export function fill(path: string, sections: Record<string, string>): void {
  for (const [title, text] of Object.entries(sections)) {
    p.edit(path, `## ${title}\n`, `## ${title}\n\n${text}\n`);
  }
}

export const tools = (name: string) => join(p.root, 'tools', name);
export const linesOf = (name: string) =>
  existsSync(tools(name)) ? readFileSync(tools(name), 'utf8').trim().split('\n') : [];
/** The test files each run of the test command was given. */
export const runs = () => linesOf('runs').map((line) => JSON.parse(line) as string[]);
/** The checks that ran, in order. */
export const checks = () => linesOf('checks');
/** Makes a check fail, or pass again. */
export const failCheck = (name: string, fail = true) =>
  fail ? writeFileSync(tools(`fail-${name}`), '') : rmSync(tools(`fail-${name}`));

/**
 * The commands of the project, as scripts the test controls. The test command
 * loads each file it is given, so a test fails by throwing. A check fails while a
 * file named after it is there, and outside the root of the repository. Each
 * writes what it ran outside the repository.
 */
export function writeTools(): void {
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

export const CHECKS = ['types', 'lint', 'bundle'];

export interface Options {
  /** The script the `test` of the build block runs. Null leaves `test` out. */
  readonly test?: string | null;
  /** Null leaves the checks out. */
  readonly checks?: null;
  /** Stop before the review is recorded. */
  readonly review?: false;
}

/** The temporary folder of the session that calls msg. Another session may have another. */
export function useTemporary(name: string): void {
  mkdirSync(join(p.root, name));
  vi.stubEnv('TMPDIR', join(p.root, name));
}

/** A project with no item, whose build block runs scripts. */
export async function project(options: Options = {}): Promise<void> {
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
  p.git(p.home, 'commit', '--quiet', '--all', '--message', 'chore: say what the build runs');
}

/** A project with one item whose tasks are written and reviewed. */
export async function ready(
  tasks: readonly TaskSpec[] = [STORE],
  options: Options = {},
): Promise<void> {
  await project(options);
  must(await p.msg(p.repo, 'item', 'new', TITLE));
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

export const taskFile = (number: number, { title }: TaskSpec) =>
  `${TASKS}/${String(number).padStart(2, '0')}-${slugOf(title)}.md`;

export async function addTask(number: number, task: TaskSpec): Promise<void> {
  must(await p.msg(p.repo, 'task', 'new', '01', task.title, ...(task.flags ?? [])));
  fill(taskFile(number, task), {
    Context: 'What the task is for.',
    'Acceptance criteria': task.criteria,
    References: '- The item, Rules and Work. A-12.',
  });
}

export const build = (...args: string[]) => p.msg(p.repo, 'build', '01', ...args);
/** The state of item 01, whatever it is called. */
export const state = () => readState(findItem(loadConfig(p.project), '01').folder)!;
export const task = (number = '01'): BuildTask => state().build!.tasks[number]!;
export const head = () => p.git(p.repo, 'rev-parse', 'HEAD');
/** The home signs its commits from now on, and nothing can sign: it commits nothing. Or it can again. */
export function breakHome(broken = true): void {
  p.git(p.home, 'config', 'gpg.program', 'false');
  p.git(p.home, 'config', 'commit.gpgsign', String(broken));
}
export const changed = () => p.git(p.repo, 'status', '--porcelain');
export const stashes = () =>
  p.git(p.repo, 'stash', 'list', '--format=%gs').split('\n').filter(Boolean);

/** The action that is due. Asking a second time gives the same answer. */
export async function due(): Promise<Action> {
  const first = must(await build('--json'));
  expect((await build('--json')).out).toEqual(first.out);
  return JSON.parse(first.out.join('\n')) as Action;
}

/** The file a prompt sends its agent to. */
export const promptFile = (action: Action) =>
  /^Read (.+) and do what it says\.$/.exec(action.prompt!)![1]!;
export const promptOf = (action: Action) => readFileSync(promptFile(action), 'utf8');

export function code(path: string, text: string): void {
  mkdirSync(dirname(join(p.repo, path)), { recursive: true });
  writeFileSync(join(p.repo, path), text);
}

export const MODULE = "exports.token = () => 'x'.repeat(32);\n";
export const TEST =
  "require('node:assert').equal(require('../src/links.js').token().length, 32, 'the token is short');\n";

/** What an implementer does for the first task: the test, then the code it fails without. */
export function implement(): void {
  code('test/links.test.js', TEST);
  code('src/links.js', MODULE);
}

/** What an implementer does for the task `FIX`. */
export function repairEmpty(): void {
  code('test/empty.test.js', "require('node:assert').ok(require('../src/empty.js'));\n");
  code('src/empty.js', 'module.exports = true;\n');
}

/** A commit of a person, on whatever branch is checked out. */
export function commit(path: string, text: string): void {
  code(path, text);
  p.git(p.repo, 'add', '--all');
  p.git(p.repo, 'commit', '--quiet', '--message', `chore: ${path}`);
}

export const met = (n: number) => ({
  n,
  verdict: 'met',
  evidence: `test/links.test.js:1, ran it: ${n}`,
});

/** What a verifier does: reports its verdict to msg. */
export function report(verdict: object): Promise<Result> {
  writeFileSync(join(p.root, 'verdict.json'), JSON.stringify(verdict));
  return build('--verdict', join(p.root, 'verdict.json'));
}

/** Builds the task that is due through to its acceptance, with a verdict that rejects nothing. */
export async function accept(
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
