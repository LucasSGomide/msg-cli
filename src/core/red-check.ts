// The red check: proof that the tests of a task fail without its change. Code
// sets the change aside, runs the tests, and puts the change back as it was.
//
// What stays in the tree while the tests run is every changed path that looks
// like a test: a file named `*.test.*` or `*.spec.*`, and anything below a folder
// named `test`, `tests` or `__tests__`, which is where a test keeps what it needs.
// Everything else that changed is set aside, in a stash with a name of its own.

import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { Refusal } from './git';
import { evidenceOf, quoted, runLogged, type Ran } from './run';
import type { Aside, Red } from './state';
import { changesOf, runGit } from './tree';

const TEST_FOLDERS = new Set(['test', 'tests', '__tests__']);
const NAMED_TEST = /\.(?:test|spec)\./;
/** Where a package manager puts what it installs. */
const INSTALLED = 'node_modules';

const isNamedTest = (path: string) => NAMED_TEST.test(path.slice(path.lastIndexOf('/') + 1));
const looksLikeTest = (path: string) =>
  isNamedTest(path) ||
  path
    .split('/')
    .slice(0, -1)
    .some((folder) => TEST_FOLDERS.has(folder));

/**
 * The changed paths in two parts. `run` is the test files the test command is
 * given: the ones named as tests, and when none is, every one that looks like a
 * test, for a project that keeps its tests in a folder under plain names. A file
 * that was deleted is never run. `aside` is what is set aside. An installed package
 * is neither: its tests are not the task's, and the tests of the task need it.
 */
export function testFiles(
  changed: readonly string[],
  exists: (path: string) => boolean,
): { run: string[]; aside: string[] } {
  const paths = changed.filter((path) => !path.split('/').includes(INSTALLED));
  const kept = paths.filter((path) => looksLikeTest(path) && exists(path));
  const named = kept.filter(isNamedTest);
  return {
    run: named.length > 0 ? named : kept,
    aside: paths.filter((path) => !looksLikeTest(path)),
  };
}

export interface RedCheck {
  readonly repo: string;
  /** The command that runs the test files it is given. */
  readonly test: string;
  /** The name of the stash the change is set aside in. No other stash of the repository has it. */
  readonly stash: string;
  readonly log: string;
  /** A hotfix must show its test fail, so a change of tests alone is not red. */
  readonly strict?: boolean;
  /** Told what is set aside right before it is, and `undefined` once it is back. */
  readonly mark?: (aside: Aside | undefined) => void;
}

/** What the check saw, or the outcome the attempt ends with and why. */
export type RedResult =
  | { readonly red: Red }
  | {
      readonly failed: 'no test' | 'not red' | 'checks failed' | 'red check broke';
      readonly detail: string;
    };

const NO_TEST =
  'no changed file looks like a test: a test is in a folder named test, tests or __tests__, or has .test. or .spec. in its name';
const NOT_RED = 'the tests pass without the change, so they prove nothing about it';
const TESTS_ONLY = 'the task changes tests only';

/**
 * Runs the red check on the working tree as it is. The index is no part of a
 * change: what was staged is put back as staged, and the tree ends as it began.
 * A stash with the check's name that is already there is a refusal, and so is a
 * test run that was stopped: neither says anything about the change.
 */
export function redCheck(check: RedCheck): RedResult {
  const { repo, stash } = check;
  if (stashNamed(repo, stash) !== undefined) {
    throw new Refusal(
      `error: ${repo} already holds a stash named "${stash}" — put it back with git stash pop, or drop it, then run this again`,
    );
  }

  const index = stagedTree(repo);
  let marked = false;
  // Written before anything is touched, so that `recover` puts right a check that was cut short.
  const mark = () => {
    if (!marked) check.mark?.(index === undefined ? { stash } : { stash, index });
    marked = true;
  };
  // Out of the index, each changed path is one git can set aside by its name: a
  // file that was moved with `git mv` is in the index under neither name.
  if (index !== undefined) {
    mark();
    runGit(repo, ['reset', '--quiet']);
  }
  try {
    return checkTree(check, mark);
  } finally {
    // While the stash still holds the change, the index stays as the stash left it.
    if (stashNamed(repo, stash) === undefined) {
      if (index !== undefined) runGit(repo, ['read-tree', index]);
      if (marked) check.mark?.(undefined);
    }
  }
}

function checkTree(check: RedCheck, mark: () => void): RedResult {
  const { repo, stash, log } = check;
  const paths = changesOf(repo).map((change) => change.path);
  const { run, aside } = testFiles(paths, (path) => existsSync(join(repo, path)));
  if (run.length === 0) return { failed: 'no test', detail: NO_TEST };
  const command = `${check.test} ${run.map(quoted).join(' ')}`;

  let held = false;
  if (aside.length > 0) {
    mark();
    const refused = setAside(repo, aside, stash);
    held = stashNamed(repo, stash) !== undefined;
    if (refused !== undefined) return notSetAside(check, paths, refused, held);
  }
  if (!held) {
    const ran = runLogged(command, repo, log, `${TESTS_ONLY}: this run must pass`);
    if (!ran.ok) return failing(check, ran);
    return check.strict
      ? { failed: 'not red', detail: `${TESTS_ONLY}, and a hotfix must show its test fail` }
      : { red: { skipped: TESTS_ONLY } };
  }

  // A person who stops the run stops msg with it. msg stays long enough to put the change back.
  const stay = () => {};
  process.on('SIGINT', stay).on('SIGTERM', stay);
  let without: Ran;
  let lost: string | undefined;
  try {
    without = runLogged(command, repo, log, 'the change is set aside: this run must fail');
  } finally {
    lost = putBack(repo, stash);
    process.off('SIGINT', stay).off('SIGTERM', stay);
  }
  if (lost !== undefined) return { failed: 'red check broke', detail: lost };
  if (without.interrupted) {
    throw new Refusal(
      `error: the test run was stopped before it ended, so it proves nothing — the change is back in ${repo}: run this again`,
    );
  }
  if (without.ok) return { failed: 'not red', detail: NOT_RED };
  if (without.why.startsWith('could not start')) return failing(check, without);

  const evidence = evidenceOf(log, without);
  const withChange = runLogged(command, repo, log, 'the change is back: this run must pass');
  if (!withChange.ok) return failing(check, withChange);
  return { red: { files: run, evidence } };
}

/** The tests of the task do not pass on the tree with the change in it. */
function failing({ test, log }: RedCheck, ran: Ran): RedResult {
  const detail = ran.why.startsWith('could not start')
    ? `${test} ${ran.why}`
    : `the tests of the task fail with the change in place: ${evidenceOf(log, ran)}`;
  return { failed: 'checks failed', detail };
}

/**
 * Sets the paths aside, each taken as it is written. Git's reason when it refuses.
 * The paths go in on standard input: a change may be more paths than a command
 * line holds.
 */
function setAside(repo: string, paths: readonly string[], stash: string): string | undefined {
  const { code, said } = runGit(
    repo,
    [
      'stash',
      'push',
      '--quiet',
      '--include-untracked',
      '--message',
      stash,
      '--pathspec-from-file=-',
      '--pathspec-file-nul',
    ],
    { input: paths.join('\0'), env: { GIT_LITERAL_PATHSPECS: '1' } },
  );
  return code === 0 ? undefined : said;
}

/**
 * Git refused to set the change aside. It may have made the stash before it
 * refused: one that only repeats what the tree still holds is dropped, and one
 * the tree no longer holds is put back.
 */
function notSetAside(
  { repo, stash }: RedCheck,
  before: readonly string[],
  refused: string,
  held: boolean,
): RedResult {
  const now = changesOf(repo).map((change) => change.path);
  let lost: string | undefined;
  if (held && now.join('\0') === before.join('\0')) {
    runGit(repo, ['stash', 'drop', '--quiet', stashNamed(repo, stash)!]);
  } else if (held) {
    lost = putBack(repo, stash);
  }
  if (lost !== undefined) return { failed: 'red check broke', detail: lost };
  return {
    failed: 'red check broke',
    detail: `git could not set the change aside, and the change is still in ${repo} — git says: ${refused}`,
  };
}

/**
 * Puts back what a red check set aside: the stash with that name, wherever it is
 * in the list, and never another. Undefined when the change is back. Else why it
 * is not, and where it is.
 */
export function putBack(repo: string, stash: string): string | undefined {
  const entry = stashNamed(repo, stash);
  if (entry === undefined) {
    return `the stash "${stash}" of ${repo} is gone, so msg could not put the change back: look for it with git -C ${quoted(repo)} stash list`;
  }
  const { code, said } = runGit(repo, ['stash', 'pop', '--quiet', entry]);
  if (code === 0) return undefined;
  return `git could not put the change back — git says: ${said} — the change is safe in the stash "${stash}" of ${repo}: see it with git -C ${quoted(repo)} stash show --include-untracked -p ${quoted(entry)}`;
}

/**
 * Puts right what a red check that was cut short left behind: the change when it
 * is still set aside, then what was staged. A check that was cut before it set
 * anything aside left no stash.
 */
export function recover(repo: string, aside: Aside): string | undefined {
  const lost = stashNamed(repo, aside.stash) === undefined ? undefined : putBack(repo, aside.stash);
  if (lost === undefined && aside.index !== undefined) runGit(repo, ['read-tree', aside.index]);
  return lost;
}

/** The entry of the stash list with that name, as `stash@{2}`. Undefined when there is none. */
export function stashNamed(repo: string, stash: string): string | undefined {
  const { out } = runGit(repo, ['stash', 'list', '--format=%gd%x00%gs']);
  for (const line of out.toString().split('\n')) {
    const [entry, subject = ''] = line.split('\0');
    // Git writes the subject as `On <branch>: <name>`.
    if (entry && subject.endsWith(`: ${stash}`)) return entry;
  }
  return undefined;
}

/**
 * The index as a tree, to put it back from. Undefined when nothing is staged. A
 * file that git was only told of is in no tree: it ends as a new file git does not know.
 */
function stagedTree(repo: string): string | undefined {
  if (!changesOf(repo).some((change) => change.staged)) return undefined;
  const tree = runGit(repo, ['write-tree']);
  if (tree.code === 0) return tree.out.toString().trim();
  throw new Refusal(`error: git cannot save what is staged in ${repo} — git says: ${tree.said}`);
}
