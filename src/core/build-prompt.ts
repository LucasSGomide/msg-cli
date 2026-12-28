// The prompt files `msg build` writes for the agents of a build. A prompt names
// what to read by its path and never holds a copy of it: the agent reads the
// document as it is now.

import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { TaskDoc } from './item';
import { render } from './standards';
import type { Attempt, Red } from './state';
import { readBuildTemplate } from './templates';
import { failingLines } from './verdict';

/** What every prompt of one item's build names. Each path is absolute. */
export interface PromptFacts {
  /** Where the prompt files go. */
  readonly folder: string;
  readonly item: {
    readonly number: string;
    readonly title: string;
    readonly doc: string;
    /** The folder of its task files. */
    readonly tasks: string;
  };
  /** The standards docs of the project. */
  readonly standards: readonly string[];
  readonly repo: string;
  readonly checks: readonly string[];
  /** The command that runs the test files it is given, when the project names one. */
  readonly test?: string;
}

const NO_FLAGS: ReadonlySet<string> = new Set();

const bullets = (lines: readonly string[], indent = '') =>
  lines.map((line) => `${indent}- ${line}`).join('\n');
const commands = (lines: readonly string[]) =>
  bullets(
    lines.map((line) => `\`${line}\``),
    '   ',
  );

function write(
  facts: PromptFacts,
  name: string,
  template: string,
  values: Record<string, string>,
): string {
  const path = join(facts.folder, name);
  const text = render(readBuildTemplate(template), NO_FLAGS, {
    item_number: facts.item.number,
    item_title: facts.item.title,
    item: facts.item.doc,
    repo: facts.repo,
    standards: bullets(facts.standards, '  '),
    checks: commands(facts.checks),
    ...values,
  });
  writeFileSync(path, text);
  return path;
}

/** What a prompt says of one task. */
function taskValues(task: TaskDoc): Record<string, string> {
  return { task_number: task.number, task_title: task.title, task: task.path };
}

/** Every attempt that failed, for the agent of a later one: how it ended, why, and where its log is. */
function earlierFailures(attempts: readonly Attempt[], intro: string): string {
  const failed = attempts.filter(
    (attempt) => attempt.outcome !== undefined && attempt.outcome !== 'accepted',
  );
  if (failed.length === 0) return '';
  const lines = failed.flatMap((attempt) => {
    // Its detail tells a person where the change was. The agent may touch no stash, and need not.
    if (attempt.outcome === 'red check broke') {
      return [
        `- Attempt ${attempt.n} was not judged: msg could not run its own check of the tests. The change did not cause that, so there is nothing to fix for it.`,
      ];
    }
    // The detail of a rejection is its failing lines, which are listed one by one.
    const rejected = attempt.outcome === 'rejected' && attempt.verdict !== undefined;
    return [
      `- Attempt ${attempt.n} ended as \`${attempt.outcome}\`${rejected ? '.' : `: ${attempt.detail}`}`,
      ...(rejected ? failingLines(attempt.verdict).map((line) => `  - ${line}`) : []),
      ...(attempt.log === undefined ? [] : [`  - What msg ran, and its output: ${attempt.log}`]),
    ];
  });
  return ['## Earlier attempts', '', intro, '', ...lines].join('\n');
}

/** What the implementer is told about the test msg runs on its change. */
const testNote = (test: string | undefined) =>
  [
    'When you end, msg sets your change aside, keeps your tests, and runs them',
    `with \`${test} <your test files>\`. They must fail without the change and pass`,
    'with it. msg knows a test by its path: a folder named `test`, `tests` or',
    '`__tests__`, or `.test.` or `.spec.` in the file name. A test anywhere else is',
    'not seen, and the attempt fails.',
  ].join('\n');

/** The prompt of the implementer of one attempt. `skipped` is why no red check will run, if none will. */
export function implementPrompt(
  facts: PromptFacts,
  task: TaskDoc,
  attempts: readonly Attempt[],
  skipped: string | undefined,
): string {
  const n = attempts.length;
  const intro = `This is attempt ${n}. Each attempt before it failed, for the reason below. What it changed is still in the working tree. Start from it, and fix what failed.`;
  return write(facts, `task-${task.number}-implement-${n}.md`, 'implement', {
    ...taskValues(task),
    test_note:
      skipped === undefined
        ? testNote(facts.test)
        : `msg runs no test of its own on this task: ${skipped}.`,
    earlier: earlierFailures(attempts, intro),
  });
}

/** The prompt of the verifier of one attempt. `diff` is the file that holds the change. */
export function verifyPrompt(
  facts: PromptFacts,
  task: TaskDoc,
  attempts: readonly Attempt[],
  diff: string,
  red: Red | undefined,
): string {
  const intro =
    'Earlier attempts at this task failed, for the reasons below. Judge the change as it is now. Do not take a failure as fixed: look.';
  const command =
    facts.test === undefined ? '' : ` The command that runs test files is \`${facts.test}\`.`;
  const proof =
    red?.skipped === undefined && red !== undefined
      ? `msg set the change aside and ran the tests of the task: ${red.files.join(', ')}. They failed without the change, with this line: \`${red.evidence}\`. They pass with it.${command}`
      : `msg did not run the tests of the task without the change: ${red?.skipped ?? 'it was not asked to'}.${command}`;
  return write(facts, `task-${task.number}-verify-${attempts.length}.md`, 'verify', {
    ...taskValues(task),
    diff,
    red: proof,
    criteria_count: String(task.criteria.length),
    earlier: earlierFailures(attempts, intro),
  });
}

/** The prompt of the cleaner. `extras` is what the verifiers named, each with its task. */
export function cleanupPrompt(facts: PromptFacts, extras: readonly string[]): string {
  return write(facts, 'cleanup.md', 'cleanup', {
    tasks: facts.item.tasks,
    extras: bullets(extras),
  });
}
