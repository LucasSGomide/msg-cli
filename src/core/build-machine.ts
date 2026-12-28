// The build of an item, as code runs it. A session only does the one action
// `msg build` prints and reports back. Code decides everything else: the order of
// the tasks, the red check, the checks, whether a verdict rejects, the retries,
// the ticks and the commits.
//
// Every step writes the state before it goes on, so a build that stops anywhere
// is picked up by the next call, in any session. What a step left half done is
// finished first: `settle`.

import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';

import {
  actionOf,
  BLOCKED,
  branchOf,
  commitType,
  ended,
  implementerTier,
  isSpent,
  isUnderWay,
  lastOf,
  openedAgain,
  standOf,
  stopLines,
  verifierTier,
  type ActionName,
} from './build';
import { readBuildConfig, type BuildConfig } from './build-config';
import { cleanupPrompt, implementPrompt, verifyPrompt, type PromptFacts } from './build-prompt';
import { now } from './clock';
import { knownTo, taskProblems } from './gates';
import { Refusal } from './git';
import { readCommittingHome, type Committer } from './homes';
import {
  afterTheBuild,
  findItem,
  pad,
  readItemOf,
  readTasks,
  type Config,
  type ItemDoc,
  type ItemRef,
  type TaskDoc,
} from './item';
import { MANIFEST } from './manifest';
import { checkReadable, notReady, syncAndCommit, type Outcome } from './planning';
import { mainRepository, readLocal, type Project } from './projects';
import { recover, redCheck, stashNamed } from './red-check';
import { cleanupSubject, hasBranch, missingTask, saidSince, taskTrailer } from './landing';
import { currentBranch, hasCommit, targetBranch } from './registration';
import { evidenceOf, runLogged, tellingLine } from './run';
import { citedIds } from './standards';
import {
  readState,
  STATE_FILE,
  writeState,
  type Attempt,
  type AttemptOutcome,
  type Build,
  type BuildTask,
  type Cleanup,
  type ItemState,
  type Red,
} from './state';
import { changesOf, checkout, fingerprint, headOf, lineCounts, runGit, writeDiff } from './tree';
import { failingLines, readVerdict } from './verdict';
import { nextStep, readFacts, waitsFor, waitText } from './workflow';

/** What `msg build --json` prints: the one action that is due. */
export interface Action {
  readonly item: string;
  readonly action: ActionName;
  /** The number of the task the action is about. */
  readonly task: string | null;
  readonly attempt: number | null;
  /** The agent a session spawns, and the model it runs on. */
  readonly agent: string | null;
  readonly model: string | null;
  /** The whole prompt of that agent: one sentence that names a file. */
  readonly prompt: string | null;
  /** What a session runs once the agent has ended. */
  readonly then: string | null;
  /** Why the build is stopped, and how to pick it up. */
  readonly reason: string | null;
  /** What was built, once the build is done. */
  readonly report: string | null;
}

/** An action, and the lines that say it to a person. */
export interface Due {
  readonly action: Action;
  readonly lines: readonly string[];
}

/** One item's build, as one command works on it. */
export interface BuildRun {
  readonly project: Project;
  readonly cfg: Config;
  readonly ref: ItemRef;
  readonly doc: ItemDoc;
  readonly identity: Committer;
  /** The code repository, and the branch its work lands on. */
  readonly repo: string;
  readonly target: string;
  readonly config: BuildConfig;
  readonly tasks: readonly TaskDoc[];
  /** Where the prompt files and the logs of this item go. */
  readonly folder: string;
  /** The state as it was last written. */
  state: ItemState;
}

const AGENTS = {
  implement: 'msg:implementer',
  verify: 'msg:verifier',
  cleanup: 'msg:cleaner',
} as const;

const NO_TEST_COMMAND = 'not checked: project.yml has no build.test';

// ------------------------------------------------------------------------ opening a build

/**
 * Reads everything a command of the build needs, and refuses when the build
 * cannot go on. The first call for an item starts its build: that is `start`,
 * and only the plain `msg build NN` may do it. A later call makes sure the
 * repository is on the branch of the build, then finishes what was left half done.
 */
export function openBuild(project: Project, cfg: Config, number: string, start: boolean): BuildRun {
  const ref = findItem(cfg, number);
  const state = readState(ref.folder);
  if (state === undefined) {
    throw new Refusal(
      `error: item ${ref.number} has no ${STATE_FILE} — msg builds only an item it opened with msg item new`,
    );
  }
  // Both before anything is written: a home that cannot commit, docs that cannot be read.
  const identity = readCommittingHome(project.home);
  checkReadable(cfg);
  const doc = readItemOf(cfg, ref);

  const due = nextStep(state, readFacts(cfg, ref));
  if (due.step !== null && due.step !== 'build') {
    throw new Refusal(
      `error: item ${ref.number} is at the step ${due.step} — its build starts once every step before it is recorded: msg next ${ref.number} says what to run`,
    );
  }
  const config = readBuildConfig(readFileSync(join(project.folder, MANIFEST), 'utf8'));
  const [unreadable] = config.problems;
  if (unreadable !== undefined) throw new Refusal(`error: ${unreadable}`);
  if (config.checks.length === 0) {
    throw new Refusal(
      'error: project.yml has no build.checks — name the commands that must pass before a task is accepted',
    );
  }
  const tasks = readTasks(ref.tasks, cfg.rel);
  if (tasks.length === 0) {
    throw new Refusal(
      `error: item ${ref.number} has no task — add one with msg task new ${ref.number} "<title>"`,
    );
  }

  const repo = repositoryOf(project);
  const run: BuildRun = {
    project,
    cfg,
    ref,
    doc,
    identity,
    repo,
    target: targetBranch(project.folder, repo),
    config,
    tasks,
    folder: temporaryFolder(project, ref),
    state,
  };
  if (state.kind === 'hotfix') refuseWithoutRedCheck(run);
  if (state.build === undefined) {
    if (!start) {
      throw new Refusal(
        `error: the build of item ${ref.number} has not started — run msg build ${ref.number}`,
      );
    }
    startBuild(run);
  } else if (state.build.done === undefined || standOf(state.build, tasks).at !== 'done') {
    refuseNextUnready(run);
    goToBranch(run, state.build.branch);
  }
  // Only for the person who builds: an agent does what a file in it says.
  mkdirSync(run.folder, { recursive: true, mode: 0o700 });
  openAgain(run);
  settle(run);
  return run;
}

/**
 * Where the prompt files and the logs of an item go. The hash is of the project's
 * folder: two homes may each hold a project of one name, and two people may build
 * on one machine.
 */
function temporaryFolder({ folder, name }: Project, ref: ItemRef): string {
  const hash = createHash('sha256').update(folder).digest('hex').slice(0, 8);
  return join(tmpdir(), `msg-${hash}`, name, ref.number);
}

/** The code repository of a project, as this machine records it. */
export function repositoryOf({ home, name }: Project): string {
  const path = readLocal(home)?.projects?.[name]?.path;
  if (typeof path !== 'string' || !existsSync(path)) {
    throw new Refusal(
      `error: the repository of ${name} is not on this machine — attach it with msg link <path>, run in ${home}`,
    );
  }
  const repo = mainRepository(path);
  if (repo === undefined || !hasCommit(repo)) {
    throw new Refusal(
      `error: ${path} is no git repository with a commit — a build starts from a commit of the target branch`,
    );
  }
  return repo;
}

/** What moves a branch, or commits all there is, starts from a tree with nothing in it that is not committed. */
export function refuseChanges(repo: string, before: string): void {
  if (changesOf(repo).length === 0) return;
  throw new Refusal(
    `error: ${repo} has uncommitted changes — commit or stash them before ${before}`,
  );
}

function startBuild(run: BuildRun): void {
  const { repo, ref, state } = run;
  const waits = waitsFor(run.cfg, run.doc);
  if (waits.length > 0) {
    throw new Refusal(`error: item ${ref.number} ${waitText(waits)}`);
  }
  // What it depends on may have shipped on the remote only. Its branch starts from here.
  const { target } = run;
  const refs = [`refs/remotes/origin/${target}`, `refs/heads/${target}`];
  if (
    run.doc.deps.length > 0 &&
    runGit(repo, ['merge-base', '--is-ancestor', ...refs]).code === 1
  ) {
    throw new Refusal(
      `error: ${target} lacks commits that origin/${target} holds, and item ${ref.number} builds on them — go to ${target}, run git pull, then run this again`,
    );
  }
  refuseChanges(repo, 'a build');
  refuseNextUnready(run);
  const branch = branchOf(state.kind, ref.slug);
  checkOut(run, branch);
  save(run, { branch, base: headOf(repo), started: now(), tasks: {} });
}

/**
 * A hotfix must show its test fail before the fix, so none of its tasks may skip
 * the red check: not at the start, and not a task that is added later.
 */
function refuseWithoutRedCheck({ config, tasks, ref, state }: BuildRun): void {
  const left = tasks.filter((task) => state.build?.tasks[task.number]?.status !== 'accepted');
  if (left.length === 0) return;
  const why = 'a hotfix must show its test fail before the fix';
  if (config.test === undefined) {
    throw new Refusal(
      `error: item ${ref.number} is a hotfix and project.yml has no build.test — ${why}: set build.test to the command that runs test files`,
    );
  }
  for (const task of left) {
    const skipped = redCheckSkipped(config, task);
    if (skipped === undefined) continue;
    const lift =
      task.kind === 'docs'
        ? 'change its kind to code or fix'
        : 'give the task a criterion with no (read)';
    throw new Refusal(
      `error: item ${ref.number} is a hotfix and no test proves its task ${task.number}, ${skipped} — ${why}: ${lift}`,
    );
  }
}

/**
 * A task starts only in the shape the tasks gate asks for. One that was added
 * after the review has passed no gate yet, and a new file has nothing filled in.
 */
function refuseUnready({ cfg, doc, ref, tasks }: BuildRun, task: TaskDoc): void {
  const folder = { file: cfg.rel(ref.tasks), tasks, planning: true };
  const problems = taskProblems(doc, folder, task);
  if (problems.length === 0) return;
  throw notReady(`task ${task.number} of item ${ref.number} is not ready to be built`, problems);
}

/** The same for the task that is about to start, asked before the repository goes to its branch. */
function refuseNextUnready(run: BuildRun): void {
  const stand = standOf(run.state.build, run.tasks);
  if (stand.at === 'task' && stand.record.status === 'pending') refuseUnready(run, stand.task);
}

/** Why no red check runs for a task. Undefined when one does. */
function redCheckSkipped(config: BuildConfig, task: TaskDoc): string | undefined {
  if (config.test === undefined) return NO_TEST_COMMAND;
  if (task.kind === 'docs') return 'the task is of the kind docs';
  if (task.criteria.length > 0 && task.criteria.every((criterion) => criterion.read)) {
    return 'every criterion of the task is (read)';
  }
  return undefined;
}

/** Where a repository is, as `git checkout` takes it: its branch, or its commit when it is on none. */
export const placeOf = (repo: string): string => currentBranch(repo) ?? headOf(repo);

/**
 * Later runs: the repository is on the branch of the build, or goes there when
 * nothing is in the way. The branch must hold every task the state says is
 * accepted: the next one is built on them.
 */
function goToBranch(run: BuildRun, branch: string): void {
  const { repo } = run;
  const from = placeOf(repo);
  if (from !== branch) {
    if (changesOf(repo).length > 0) {
      throw new Refusal(
        `error: ${repo} is not on ${branch}, the branch of this build, and has uncommitted changes — commit or stash them, then run this again`,
      );
    }
    checkOut(run, branch);
  }
  const missing = missingFrom(run, 'HEAD');
  if (missing !== undefined) {
    if (from !== branch) checkout(repo, from);
    throw new Refusal(
      `error: the branch ${branch} of ${repo} does not hold the commit of ${missing}, which is accepted — bring the branch up to date, then run this again`,
    );
  }
}

/**
 * Checks the branch out. Git follows the one of the remote when only that is
 * there. When there is none at all it starts from the target branch: at the start
 * of the build, and once the target holds every task that was accepted.
 */
function checkOut(run: BuildRun, branch: string): void {
  const { repo, target, ref } = run;
  const exists = hasBranch(repo, branch);
  const missing = exists ? undefined : missingFrom(run, target);
  if (missing !== undefined) {
    throw new Refusal(
      `error: ${repo} has no branch ${branch}, and ${target} does not hold ${missing} of item ${ref.number}, which is accepted — get the branch with git fetch, or bring ${target} up to date, then run this again. When the item has shipped, msg ship ${ref.number} --anyway records it`,
    );
  }
  const args = exists ? [branch] : ['-b', branch, target];
  const { code, said } = checkout(repo, ...args);
  if (code === 0) return;
  const what = exists ? `go to the branch ${branch}` : `start the branch ${branch} from ${target}`;
  throw new Refusal(`error: ${repo} could not ${what} — git says: ${said}`);
}

/**
 * The first accepted task that `at` does not hold. That is not always the commit
 * msg made: a branch may be rebased, or merged as one commit.
 */
function missingFrom({ repo, ref, state: { build } }: BuildRun, at: string): string | undefined {
  if (build === undefined) return undefined;
  const missing = missingTask(saidSince(repo, build.base, [at]), ref.number, build);
  return missing === undefined ? undefined : `task ${missing}`;
}

/** A task that appeared after the build was recorded as done: the build is due again. */
function openAgain(run: BuildRun): void {
  const build = run.state.build!;
  if (build.done === undefined || standOf(build, run.tasks).at === 'done') return;
  run.state = openedAgain(run.state);
  writeState(run.ref.folder, run.state);
}

// ------------------------------------------------------------------------ the state

function save(run: BuildRun, build: Build): void {
  run.state = { ...run.state, build };
  writeState(run.ref.folder, run.state);
}

function saveTask(run: BuildRun, task: TaskDoc, record: BuildTask): void {
  const build = run.state.build!;
  save(run, { ...build, tasks: { ...build.tasks, [task.number]: record } });
}

/** The record with its last attempt open again: it has no outcome. */
function reopened(record: BuildTask): BuildTask {
  const { outcome: _outcome, ...attempt } = lastOf(record)!;
  return { ...record, attempts: [...record.attempts.slice(0, -1), attempt] };
}

/** The record with its last attempt changed. */
function withAttempt(record: BuildTask, change: Partial<Attempt>): BuildTask {
  const attempts = [...record.attempts.slice(0, -1), { ...lastOf(record)!, ...change }];
  return { ...record, attempts };
}

/**
 * The record with its last attempt ended in a failure. The task goes back to an
 * implementer while it has attempts left. A red check that broke stops the build
 * at once: a person has to put the change back.
 */
function failed(
  record: BuildTask,
  outcome: Exclude<AttemptOutcome, 'accepted'>,
  detail: string,
): BuildTask {
  const ended = withAttempt(record, { outcome, detail });
  const over = outcome === 'red check broke' || isSpent(ended);
  return { ...ended, status: over ? 'failed' : 'implement' };
}

/** The task a `--done` or a verdict is about: the one the build is at, when that is its step. */
function taskAt(
  run: BuildRun,
  step: 'implement' | 'verify',
): { task: TaskDoc; record: BuildTask; attempt: Attempt } {
  const stand = standOf(run.state.build, run.tasks);
  const attempt = stand.at === 'task' ? lastOf(stand.record) : undefined;
  if (
    stand.at !== 'task' ||
    stand.record.status !== step ||
    attempt === undefined ||
    attempt.outcome !== undefined
  ) {
    throw notDue(run, step === 'implement' ? 'an implementer' : 'a verifier');
  }
  return { task: stand.task, record: stand.record, attempt };
}

function notDue({ ref }: BuildRun, who: string): Refusal {
  return new Refusal(
    `error: item ${ref.number} is not waiting for ${who} — msg build ${ref.number} says what is due`,
  );
}

/** Only msg commits. A commit made since `base` would go into the branch unchecked. */
function refuseCommits({ repo }: BuildRun, base = '', since: string): void {
  if (headOf(repo) === base) return;
  throw new Refusal(
    `error: ${repo} has commits that were made after ${since} started — msg makes the commits itself, once it has checked the change: take them back with git reset --soft ${base.slice(0, 7)}, then run this again`,
  );
}

const stashOf = (run: BuildRun, task: TaskDoc) => `msg red check ${run.ref.number}/${task.number}`;
const logOf = (run: BuildRun, task: TaskDoc, attempt: number) =>
  join(run.folder, `task-${task.number}-attempt-${attempt}.log`);

// ------------------------------------------------------------------------ what was left half done

/**
 * Finishes what an earlier call was stopped in the middle of: a red check that
 * still has the change set aside, an acceptance that was decided and not
 * committed, a home that does not hold what the state says.
 */
function settle(run: BuildRun): void {
  const stand = standOf(run.state.build, run.tasks);
  if (stand.at === 'task') {
    const { task, record } = stand;
    if (record.aside !== undefined) {
      const lost = recover(run.repo, record.aside);
      const { aside: _aside, ...rest } = record;
      saveTask(run, task, lost === undefined ? rest : failed(rest, 'red check broke', lost));
    } else if (record.status === 'verify' && lastOf(record)?.outcome === 'accepted') {
      resumeAcceptance(run, task, record);
    }
  }
  bringHomeUpToDate(run);
}

/**
 * An acceptance that was decided and then cut short. With the commit of the
 * code made, it is finished from there. Without it, the decision is made again
 * from the verdict: the tree may not be the one the checks passed on.
 */
function resumeAcceptance(run: BuildRun, task: TaskDoc, record: BuildTask): void {
  if (committedTask(run, task, record) === undefined) {
    saveTask(run, task, reopened(record));
    doneVerify(run);
  } else {
    finishAcceptance(run, task);
  }
}

/** The build as the last commit of the home has it. */
function committedBuild({ project, ref }: BuildRun): Build | undefined {
  const path = relative(project.home, join(ref.folder, STATE_FILE)).split(sep).join('/');
  // Named, so that git never finds a repository around a home that is not one itself.
  const env = { GIT_DIR: join(project.home, '.git') };
  const { code, out } = runGit(project.home, ['show', `HEAD:${path}`], { env });
  if (code !== 0) return undefined;
  try {
    return (JSON.parse(out.toString()) as ItemState).build;
  } catch {
    return undefined;
  }
}

/**
 * Commits the item in its home when the state holds an accepted task, or the end
 * of the build, that the home's last commit does not. The state says what was
 * done, so a commit that could not be made is made by the next call.
 */
function bringHomeUpToDate(run: BuildRun): void {
  const build = run.state.build!;
  const committed = committedBuild(run);
  const accepted = Object.keys(build.tasks).filter(
    (number) =>
      build.tasks[number]!.status === 'accepted' &&
      committed?.tasks?.[number]?.status !== 'accepted',
  );
  const ended = build.done !== undefined && committed?.done === undefined;
  if (accepted.length === 0 && !ended) return;

  const { number } = run.ref;
  const what =
    accepted.length === 0
      ? 'build done'
      : `task${accepted.length === 1 ? '' : 's'} ${accepted.join(', ')} accepted`;
  try {
    syncAndCommit(run.project, run.cfg, run.ref, `docs: item ${number}, ${what}`, run.identity);
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    // The state holds what was done, so nothing is lost: only the home's commit is missing.
    const why = error.message.replace(', nothing was recorded', '');
    throw new Refusal(
      `${why} — what the build did is kept in ${STATE_FILE}: run msg build ${number} again once the home can commit`,
    );
  }
}

// ------------------------------------------------------------------------ --done implement

/** Runs each check once, in order, and stops at the first that fails. Why it failed, in one line. */
function failedCheck(run: BuildRun, log: string): string | undefined {
  for (const command of run.config.checks) {
    const ran = runLogged(command, run.repo, log);
    if (ran.ok) continue;
    const said = ran.why.startsWith('could not start') ? '' : `: ${evidenceOf(log, ran)}`;
    return `${command} ${ran.why}${said}`;
  }
  return undefined;
}

/**
 * `msg build NN --done implement`: code checks the change of an attempt. In
 * order: something changed, the tests fail without the change and pass with it,
 * every check passes. The first that fails ends the attempt.
 */
export function doneImplement(run: BuildRun): string[] {
  const { task, record: opened, attempt } = taskAt(run, 'implement');
  const { repo } = run;
  const log = logOf(run, task, attempt.n);
  writeFileSync(
    log,
    `# item ${run.ref.number}, task ${task.number}, attempt ${attempt.n}: what msg ran, and what it printed\n`,
  );
  let record = withAttempt(opened, { log });
  const fail = (outcome: Exclude<AttemptOutcome, 'accepted'>, detail: string): string[] => {
    // A red check that broke leaves its stash to the person: msg does not pop it again.
    const { aside: _aside, ...rest } = record;
    record = failed(rest, outcome, detail);
    saveTask(run, task, record);
    return [`task ${task.number}, attempt ${attempt.n} failed · ${outcome}`, `       ${detail}`];
  };

  refuseCommits(run, record.base, `task ${task.number}`);
  if (changesOf(repo).length === 0) return fail('no change', `nothing changed in ${repo}`);
  // A verifier judged this very tree, and its verdict stands. After a `--retry` a person
  // may have changed the task instead, so the tree counts as new.
  const before = record.attempts
    .slice(record.retried ?? 0, -1)
    .filter(({ outcome }) => outcome !== 'no change')
    .at(-1);
  if (before?.outcome === 'rejected' && fingerprint(repo) === record.fingerprint) {
    return fail('no change', `nothing changed in ${repo} since attempt ${before.n} was rejected`);
  }

  let red: Red;
  const skipped = redCheckSkipped(run.config, task);
  if (skipped !== undefined) {
    red = { skipped };
  } else {
    const result = redCheck({
      repo,
      test: run.config.test!,
      stash: stashOf(run, task),
      log,
      strict: run.state.kind === 'hotfix',
      mark: (aside) => {
        const { aside: _aside, ...rest } = record;
        record = aside === undefined ? rest : { ...rest, aside };
        saveTask(run, task, record);
      },
    });
    if ('failed' in result) return fail(result.failed, result.detail);
    red = result.red;
  }

  const check = failedCheck(run, log);
  if (check !== undefined) return fail('checks failed', check);

  record = { ...record, status: 'verify', red, fingerprint: fingerprint(repo) };
  saveTask(run, task, record);
  const proof =
    red.skipped === undefined
      ? 'its tests fail without the change'
      : `no red check, ${red.skipped}`;
  return [`task ${task.number}, attempt ${attempt.n}: ${proof}, and every check passes`];
}

// ------------------------------------------------------------------------ --verdict

/** `msg build NN --verdict`: takes the verdict of the verifier, or refuses it with what is wrong. */
export function takeVerdict(run: BuildRun, text: string): Outcome {
  const { task, record, attempt } = taskAt(run, 'verify');
  // Its verdict was taken, and git refused the commit: no verifier is at work.
  if (record.stopped !== undefined) throw notDue(run, 'a verifier');
  const cited = new Set([...citedIds(task.text), ...citedIds(run.doc.text)]);
  const { verdict, problems, moved } = readVerdict(text, task.criteria.length, cited);
  if (verdict === undefined) {
    const count = problems.length === 1 ? '1 problem' : `${problems.length} problems`;
    return {
      code: 1,
      out: problems.map((problem) => `  problem  ${problem}`),
      err: [
        `error: the verdict of task ${task.number} is refused, ${count} — correct it and send it again`,
      ],
    };
  }
  saveTask(run, task, withAttempt(record, { verdict }));
  return {
    code: 0,
    out: [
      `recorded the verdict of task ${task.number}, attempt ${attempt.n}`,
      ...moved.map((note) => `  moved    ${note}`),
    ],
    err: [],
  };
}

// ------------------------------------------------------------------------ --done verify

/**
 * `msg build NN --done verify`: code decides. A criterion that is not met and a
 * finding reject the task. Nothing else does.
 */
export function doneVerify(run: BuildRun): string[] {
  const { task, record: reported, attempt } = taskAt(run, 'verify');
  if (attempt.verdict === undefined) {
    throw new Refusal(
      `error: task ${task.number} of item ${run.ref.number} has no verdict yet — its verifier reports with msg build ${run.ref.number} --verdict '<json>'`,
    );
  }
  refuseCommits(run, reported.base, `task ${task.number}`);
  const { stopped: _stopped, ...rest } = reported;
  let record: BuildTask = rest;
  const fail = (outcome: 'checks failed' | 'rejected', detail: string): string[] => {
    saveTask(run, task, failed(record, outcome, detail));
    return [`task ${task.number}, attempt ${attempt.n} failed · ${outcome}`, `       ${detail}`];
  };

  // The checks passed on another tree than this one: they say nothing about it.
  if (fingerprint(run.repo) !== record.fingerprint) {
    // In the folder of this session: the one of the session that built the task may be gone.
    const log = logOf(run, task, attempt.n);
    record = withAttempt(record, { log });
    const check = failedCheck(run, log);
    if (check !== undefined) return fail('checks failed', check);
    record = { ...record, fingerprint: fingerprint(run.repo) };
  }
  const failing = failingLines(attempt.verdict);
  if (failing.length > 0) return fail('rejected', failing.join(' · '));

  // The decision is written before anything is done about it: `settle` finishes from here.
  saveTask(run, task, withAttempt(record, { outcome: 'accepted' }));
  return finishAcceptance(run, task);
}

/** The text of a task file with the boxes of its criteria all ticked, or all open. */
function withBoxes(text: string, task: TaskDoc, ticked: boolean): string {
  const lines = text.split('\n');
  for (const { line } of task.criteria) {
    lines[line - 1] = lines[line - 1]!.replace(/\[[ xX]\]/, ticked ? '[x]' : '[ ]');
  }
  return lines.join('\n');
}

const tick = (task: TaskDoc, ticked: boolean) =>
  writeFileSync(task.path, withBoxes(readFileSync(task.path, 'utf8'), task, ticked));

/** The last commit of `range` with that trailer. */
function commitNaming(repo: string, trailer: string, range: string): string | undefined {
  const log = ['log', '--max-count=1', '--format=%H', `--grep=^${trailer}$`, range];
  return runGit(repo, log).out.toString().trim() || undefined;
}

/** The commit of a task, when the repository already holds it: the one made since the task started. */
const committedTask = ({ repo, ref }: BuildRun, task: TaskDoc, { base }: BuildTask) =>
  commitNaming(repo, taskTrailer(ref.number, task.number), `${base}..HEAD`);

/**
 * Accepts a task, in an order that a stop at any point resumes from: tick its
 * boxes, commit the code, record it, commit the home. Each step is skipped when
 * it was already done.
 */
function finishAcceptance(run: BuildRun, task: TaskDoc): string[] {
  const { repo } = run;
  const record = run.state.build!.tasks[task.number]!;

  tick(task, true);
  let commit = committedTask(run, task, record);
  if (commit === undefined) {
    const subject = `${commitType(run.state.kind, task.kind)}: ${task.title}`;
    runGit(repo, ['add', '--all']);
    const message = ['--message', subject, '--message', taskTrailer(run.ref.number, task.number)];
    const made = runGit(repo, ['commit', '--quiet', ...message]);
    if (made.code !== 0) {
      // As if the commit was never tried: nothing staged, the boxes open, the verdict kept.
      runGit(repo, ['reset', '--quiet']);
      tick(task, false);
      const log = logOf(run, task, lastOf(record)!.n);
      const stopped = `git refused the commit of task ${task.number} in ${repo} — git says: ${tellingLine(made.all) ?? made.said}`;
      // The state first: it holds the reason, also when the log cannot be written.
      saveTask(run, task, { ...withAttempt(reopened(record), { log }), stopped });
      appendFileSync(log, `\n$ git commit\n${made.all}\n`);
      return [`task ${task.number} is not accepted yet`, `       ${stopped}`];
    }
    commit = headOf(repo);
  }

  const extras = lastOf(record)?.verdict?.extras ?? [];
  saveTask(run, task, {
    ...record,
    status: 'accepted',
    commit,
    ...(extras.length === 0 ? {} : { extras }),
  });
  bringHomeUpToDate(run);
  return [`task ${task.number} accepted · commit ${commit.slice(0, 7)}`];
}

// ------------------------------------------------------------------------ --retry

/** `msg build NN --retry`: a task that failed gets its attempts again. */
export function retry(run: BuildRun): void {
  const stand = standOf(run.state.build, run.tasks);
  if (stand.at !== 'task' || stand.record.status !== 'failed') {
    throw new Refusal(
      `error: no task of item ${run.ref.number} has failed — msg build ${run.ref.number} says what is due`,
    );
  }
  const { task, record } = stand;
  const stash = stashOf(run, task);
  // The implementer would start from a tree that does not hold the change.
  if (lastOf(record)?.outcome === 'red check broke' && stashNamed(run.repo, stash) !== undefined) {
    throw new Refusal(
      `error: the stash "${stash}" of ${run.repo} still holds the change of task ${task.number} — put it back with git stash pop, or drop it, then run this again`,
    );
  }
  saveTask(run, task, { ...record, status: 'implement', retried: record.attempts.length });
}

// ------------------------------------------------------------------------ --done cleanup

const cleanupStash = (run: BuildRun) => `msg refused clean-up ${run.ref.number}`;

/**
 * `msg build NN --done cleanup`: a clean-up only removes. One that adds more
 * lines than it removes, or that breaks a check, is set aside in a stash, and
 * the build goes on without it.
 */
export function doneCleanup(run: BuildRun): string[] {
  const build = run.state.build!;
  const { cleanupBase } = build;
  if (standOf(build, run.tasks).at !== 'cleanup' || cleanupBase === undefined) {
    throw notDue(run, 'a clean-up');
  }
  refuseCommits(run, cleanupBase, 'the clean-up');
  const tasks = run.tasks.map((task) => task.number);
  save(run, { ...build, cleanup: { done: now(), tasks, ...cleaned(run) } });
  return [`clean-up: ${cleanupLine(run)}`];
}

/** Sets a clean-up that is refused aside, in a stash with a name of its own. The outcome to record. */
function refused(run: BuildRun, why: string): string {
  // Git stashes no file that it was only told of, with `git add -N`.
  runGit(run.repo, ['reset', '--quiet']);
  const push = ['stash', 'push', '--quiet', '--include-untracked'];
  const { code, said } = runGit(run.repo, [...push, '--message', cleanupStash(run)]);
  if (code === 0) return `refused: ${why}`;
  throw new Refusal(
    `error: the clean-up of item ${run.ref.number} is refused, ${why}, and git could not set it aside — git says: ${said}`,
  );
}

/** Judges what the cleaner left in the tree, and commits it or sets it aside. */
function cleaned(run: BuildRun): Omit<Cleanup, 'done' | 'tasks'> {
  const { repo, ref } = run;
  if (changesOf(repo).length === 0) return { outcome: 'nothing to remove' };
  const { added, removed } = lineCounts(repo);
  if (added > removed) return { outcome: refused(run, 'it added lines') };

  const log = join(run.folder, 'cleanup.log');
  writeFileSync(log, `# item ${ref.number}, the clean-up: what msg ran, and what it printed\n`);
  if (failedCheck(run, log) !== undefined) return { outcome: refused(run, 'checks failed'), log };

  runGit(repo, ['add', '--all']);
  const made = runGit(repo, ['commit', '--quiet', '--message', cleanupSubject(ref.number)]);
  if (made.code === 0) return { outcome: 'removed', commit: headOf(repo), log };
  appendFileSync(log, `\n$ git commit\n${made.all}\n`);
  return { outcome: refused(run, 'the commit failed'), log };
}

/** How the clean-up ended, and where its changes are when it was refused. */
function cleanupLine(run: BuildRun): string {
  const { outcome, commit, log } = run.state.build!.cleanup!;
  if (commit !== undefined) return `${outcome} · commit ${commit.slice(0, 7)}`;
  if (!outcome.startsWith('refused')) return outcome;
  const where = `what it changed is in the stash "${cleanupStash(run)}" of ${run.repo}`;
  return `${outcome} — ${where}${log === undefined ? '' : ` · its log: ${log}`}`;
}

// ------------------------------------------------------------------------ the action that is due

function promptFacts(run: BuildRun): PromptFacts {
  const { cfg, ref, doc } = run;
  return {
    folder: run.folder,
    item: { number: ref.number, title: doc.title, doc: ref.doc, tasks: ref.tasks },
    // `areas` is what a manifest held before the four standards docs.
    standards: cfg.manifestPaths
      .filter(({ block }) => block === 'standards' || block === 'areas')
      .map(({ value }) => join(cfg.root, value)),
    repo: run.repo,
    checks: run.config.checks,
    ...(run.config.test === undefined ? {} : { test: run.config.test }),
  };
}

const NOTHING = {
  task: null,
  attempt: null,
  agent: null,
  model: null,
  prompt: null,
  then: null,
  reason: null,
  report: null,
};

/**
 * The one action that is due, after making sure it can be done: a task that
 * starts gets its base and its first attempt, an agent gets its prompt file, and
 * a build with nothing left records its end. Asking again gives the same action.
 */
export function dueAction(run: BuildRun): Due {
  const { ref, doc } = run;
  const item = ref.number;
  const heading = `${item} — ${doc.title}`;
  const stand = standOf(run.state.build, run.tasks);

  if (stand.at === 'done') {
    const report = finish(run);
    return {
      action: { item, action: 'done', ...NOTHING, report: report.join('\n') },
      lines: [`${heading} · built`, ...report],
    };
  }
  if (stand.at === 'blocked') {
    return {
      action: { item, action: 'stop', ...NOTHING, reason: BLOCKED },
      lines: [`${heading} · stopped`, `stop   ${BLOCKED}`],
    };
  }
  if (stand.at === 'cleanup') {
    const build = run.state.build!;
    if (build.cleanupBase === undefined) save(run, { ...build, cleanupBase: headOf(run.repo) });
    const extras = run.tasks.flatMap((task) =>
      (run.state.build!.tasks[task.number]?.extras ?? []).map(
        (extra) => `task ${task.number}: ${extra}`,
      ),
    );
    const spawn = spawnOf(
      run,
      'cleanup',
      run.config.models.standard,
      cleanupPrompt(promptFacts(run), extras),
    );
    return {
      action: { item, action: 'cleanup', ...NOTHING, ...spawn.action },
      lines: [`${heading} · clean-up`, ...spawn.lines],
    };
  }

  const { task } = stand;
  let { record } = stand;
  const place = `${heading} · task ${task.number} of ${pad(run.tasks.length)} — ${task.title}`;
  const action = actionOf(record);
  if (action === 'stop') {
    const [reason = '', ...more] = stopLines(item, task, record);
    return {
      action: { item, action, ...NOTHING, task: task.number, reason: [reason, ...more].join('\n') },
      lines: [`${place} · stopped`, `stop   ${reason}`, ...more.map((line) => `       ${line}`)],
    };
  }

  if (action === 'implement' && !isUnderWay(record)) {
    if (record.status === 'pending') {
      refuseChanges(run.repo, `task ${task.number} starts`);
      refuseUnready(run, task);
      // The commit of this task comes before a clean-up, also before one that was due already.
      const { cleanupBase: _cleanupBase, ...build } = run.state.build!;
      save(run, build);
      record = { status: 'implement', base: headOf(run.repo), attempts: [] };
    }
    const next = { n: record.attempts.length + 1, tier: implementerTier(task, record) };
    record = { ...record, attempts: [...record.attempts, next] };
    saveTask(run, task, record);
  }

  const attempt = lastOf(record)!;
  const facts = promptFacts(run);
  let file: string;
  let model: string;
  if (action === 'implement') {
    file = implementPrompt(facts, task, record.attempts, redCheckSkipped(run.config, task));
    model = run.config.models[attempt.tier];
  } else {
    const diff = join(run.folder, `task-${task.number}-attempt-${attempt.n}.diff`);
    writeDiff(run.repo, record.base ?? 'HEAD', diff);
    file = verifyPrompt(facts, task, record.attempts, diff, record.red);
    model = run.config.models[verifierTier(task, record)];
  }
  const spawn = spawnOf(run, action, model, file);
  return {
    action: { item, action, ...NOTHING, task: task.number, attempt: attempt.n, ...spawn.action },
    lines: [`${place} · attempt ${attempt.n}`, ...spawn.lines],
  };
}

/** What a session does for an action that needs an agent, as data and as lines. */
function spawnOf(
  run: BuildRun,
  step: keyof typeof AGENTS,
  model: string,
  file: string,
): { action: Pick<Action, 'agent' | 'model' | 'prompt' | 'then'>; lines: string[] } {
  const agent = AGENTS[step];
  const prompt = `Read ${file} and do what it says.`;
  const then = `msg build ${run.ref.number} --done ${step}`;
  return {
    action: { agent, model, prompt, then },
    lines: [
      `do     spawn the agent ${agent} on the model ${model}, with this as its whole prompt:`,
      `       ${prompt}`,
      `then   ${then}`,
    ],
  };
}

// ------------------------------------------------------------------------ the end

/**
 * Records the end of the build, once: every task is accepted and committed in
 * both repositories, and the clean-up is settled. Then the report, which is the
 * same however often it is asked for.
 */
function finish(run: BuildRun): string[] {
  const build = run.state.build!;
  if (build.done === undefined) {
    run.state = ended(run.state, now());
    writeState(run.ref.folder, run.state);
    bringHomeUpToDate(run);
  }
  return report(run);
}

function report(run: BuildRun): string[] {
  const build = run.state.build!;
  const lines: string[] = [];
  const extras: string[] = [];
  const later: string[] = [];
  for (const task of run.tasks) {
    const record = build.tasks[task.number];
    if (record === undefined) continue;
    const count = record.attempts.length;
    lines.push(
      `task ${task.number} — ${task.title} · ${count} attempt${count === 1 ? '' : 's'} · commit ${record.commit?.slice(0, 7) ?? 'none'}`,
    );
    for (const attempt of record.attempts) {
      if (attempt.outcome === 'accepted') continue;
      lines.push(`       attempt ${attempt.n} · ${attempt.outcome} · ${attempt.detail}`);
    }
    const { red } = record;
    lines.push(
      red?.skipped === undefined && red !== undefined
        ? `       red    ${red.files.join(', ')}: ${red.evidence}`
        : `       red    none, ${red?.skipped ?? 'no red check ran'}`,
    );
    const cleaned = build.cleanup?.tasks?.includes(task.number) ?? true;
    const named = (record.extras ?? []).map((extra) => `       ${task.number} · ${extra}`);
    (cleaned ? extras : later).push(...named);
  }

  if (extras.length > 0) {
    const removed = build.cleanup?.commit?.slice(0, 7);
    const heading = 'extras the verifiers named';
    lines.push(
      removed === undefined ? heading : `${heading} · commit ${removed} shows which were removed`,
      ...extras,
    );
  }
  if (later.length > 0) lines.push('extras named after the clean-up, which are left', ...later);
  if (build.cleanup !== undefined) lines.push(`clean-up   ${cleanupLine(run)}`);
  const left = afterTheBuild(run.doc);
  if (left.length > 0) {
    lines.push('left for a person, after the build', ...left.map((line) => `       - ${line}`));
  }
  lines.push(
    `branch ${build.branch} in ${run.repo}`,
    `       the item ships when this branch reaches ${run.target}`,
  );
  return lines;
}
