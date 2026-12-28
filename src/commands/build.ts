import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { aloneIn } from '../core/build-lock';
import {
  doneCleanup,
  doneImplement,
  doneVerify,
  dueAction,
  openBuild,
  repositoryOf,
  retry,
  takeVerdict,
  type BuildRun,
  type Due,
} from '../core/build-machine';
import { UsageError } from '../core/errors';
import { Refusal } from '../core/git';
import { inProject, numberOf, type Outcome } from '../core/planning';

export interface BuildFlags {
  /** Print the action that is due as JSON. */
  readonly json?: boolean;
  /** The action a session reports as done: `implement`, `verify` or `cleanup`. */
  readonly done?: string;
  /** The verifier's verdict: the JSON itself, a file that holds it, or `-` for standard input. */
  readonly verdict?: string;
  /** Give a task that failed its attempts again. */
  readonly retry?: boolean;
}

const HOW =
  "msg build <NN> [--done implement|verify|cleanup | --verdict '<json>'|<file>|- | --retry]";

/** What `--done` reports as done, and what code then does about it. */
const DONE = { implement: doneImplement, verify: doneVerify, cleanup: doneCleanup } as const;
const isDone = (value: string): value is keyof typeof DONE => Object.hasOwn(DONE, value);

/**
 * `msg build <NN>`: prints the one action that is due in the build of an item,
 * and never starts an agent itself. With `--done`, `--verdict` or `--retry` it
 * first takes in what a session or a verifier reports.
 */
export function build(root: string, args: readonly string[], flags: BuildFlags): Outcome {
  const [item, ...more] = args;
  if (item === undefined || more.length > 0) throw new UsageError(`build takes one item — ${HOW}`);
  const number = numberOf('an item', item);
  const { done, verdict } = flags;
  if (done !== undefined && !isDone(done)) {
    throw new UsageError(`--done takes ${Object.keys(DONE).join(', ')}, not \`${done}\``);
  }
  const given = [
    ...(done === undefined ? [] : ['--done']),
    ...(verdict === undefined ? [] : ['--verdict']),
    ...(flags.retry ? ['--retry'] : []),
  ];
  if (given.length > 1) throw new UsageError(`${given[0]} cannot be used with ${given[1]}`);

  return inProject(root, (project, cfg) =>
    aloneIn(repositoryOf(project), () => {
      // Only the plain call starts a build: the others report on one that is under way.
      const run = openBuild(project, cfg, number, given.length === 0);
      if (verdict !== undefined) return takeVerdict(run, readVerdictText(verdict));

      const said = done !== undefined ? DONE[done](run) : [];
      if (flags.retry) retry(run);
      const due = dueAfter(said, run);
      const out = flags.json
        ? JSON.stringify(due.action, null, 2).split('\n')
        : [...said, ...due.lines];
      return { code: 0, out, err: [] };
    }),
  );
}

/** The action that is due. When none can be, what `--done` did stands, and is said before the refusal. */
function dueAfter(said: readonly string[], run: BuildRun): Due {
  try {
    return dueAction(run);
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    throw new Refusal(error.message, error.kind, [...said, ...error.details]);
  }
}

/**
 * The verdict as the verifier sent it. JSON as the argument itself is the form the
 * prompt names: a permission rule such as `Bash(msg *)` does not cover a heredoc that
 * holds braces, so a session that asks nobody could never send one.
 */
function readVerdictText(from: string): string {
  if (from === '-') return readFileSync(0, 'utf8');
  if (from.trimStart().startsWith('{')) return from;
  const path = resolve(process.cwd(), from);
  if (!existsSync(path)) {
    throw new Refusal(
      `error: ${path} does not exist — pass --verdict the JSON itself in quotes, a file that holds it, or - to read it from standard input`,
    );
  }
  return readFileSync(path, 'utf8');
}
