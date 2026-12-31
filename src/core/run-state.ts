// The state of a document that gets executed, and the moves between the states. A
// prompt and an exploration are such documents. A roadmap item has the same states,
// and gets its own from its tasks.

import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import {
  readText,
  replaceField,
  RUN_STATES,
  splitLines,
} from '../../templates/scripts/roadmap-sync.mjs';
import { unlessGone } from './fs';
import { Refusal } from './git';
import { pad, type Config } from './item';

export type RunState = (typeof RUN_STATES)[number];

/** Where the prompts of a project are. No manifest names the folder. */
export const PROMPTS = 'docs/prompts';

/** Every kind of document that has a state of its own, and its folder. A new kind is one line here. */
const FOLDERS = {
  prompt: (cfg: Config) => join(cfg.root, PROMPTS),
  exploration: (cfg: Config) => cfg.explorations,
};
export type RunKind = keyof typeof FOLDERS;

/** The states each state can go to, and what a refusal says of any other: `<document> <why>`. */
export const MOVES: Record<RunState, { readonly to: readonly RunState[]; readonly why: string }> = {
  'not-started': {
    to: ['in-progress', 'parked'],
    why: 'has not run yet — start it with in-progress, or set it aside with parked',
  },
  'in-progress': {
    to: ['done', 'parked'],
    why: 'has a run that is not over — end it with done, or give it up with parked',
  },
  parked: {
    to: ['not-started'],
    why: 'is set aside — take it up again with not-started first',
  },
  done: {
    to: ['in-progress'],
    why: 'has run already — run it once more with in-progress',
  },
};

export interface RunDoc {
  /** As its file name writes it, two digits at least: `07`. */
  readonly number: string;
  readonly title: string;
  readonly path: string;
  /** What a message calls the file. */
  readonly file: string;
  readonly text: string;
  /** Its status as written, empty when it has none. */
  readonly status: string;
  /** Undefined when the status is not exactly one of the states. */
  readonly state: RunState | undefined;
}

/** What a session runs to run a document. None when it is parked, done or in no known state. */
export function nextStep(kind: RunKind, { number, state }: RunDoc): string | null {
  const toRun = state === 'not-started' || state === 'in-progress';
  return toRun ? `/msg:run-${kind} ${number}` : null;
}

/** The header is what comes before the first `## ` heading. */
const headLength = (text: string) => /^## /m.exec(text)?.index ?? text.length;

export function readRunDoc(path: string, file: string, text: string): RunDoc {
  const header = text.slice(0, headLength(text));
  const status = /\*\*Status:\*\*[ \t]*([^·\n]*)/.exec(header)?.[1]?.trim() ?? '';
  const [first = ''] = splitLines(text);
  return {
    number: pad(Number(/(\d+)[^/\\]*$/.exec(file)?.[1])),
    // `# Goal: <title>` in a prompt, `# 07 — <title>` in an exploration.
    title: first.replace(/^#\s+(?:Goal:\s*|\d+\s+[—-]\s+)?/, '').trim(),
    path,
    file,
    text,
    status,
    state: RUN_STATES.find((state) => state === status),
  };
}

/** The documents of a kind, by number. A file whose name starts with no number is none. */
export function listRunDocs(cfg: Config, kind: RunKind): RunDoc[] {
  const folder = FOLDERS[kind](cfg);
  if (!existsSync(folder)) return [];
  return readdirSync(folder)
    .filter((name) => /^\d.*\.md$/.test(name))
    .sort()
    .map((name) => join(folder, name))
    .flatMap((path) => unlessGone(() => readRunDoc(path, cfg.rel(path), readText(path))) ?? [])
    .sort((a, b) => Number(a.number) - Number(b.number));
}

/** The one document of a kind with that number. None, or more than one, is a refusal. */
export function findRunDoc(cfg: Config, kind: RunKind, number: string): RunDoc {
  const [doc, ...more] = listRunDocs(cfg, kind).filter((known) => known.number === number);
  if (doc === undefined) {
    throw new Refusal(
      `error: there is no ${kind} ${number} in ${cfg.rel(FOLDERS[kind](cfg))}/ — msg ${kind} lists what is still to run`,
    );
  }
  if (more.length > 0) {
    const files = [doc, ...more].map(({ file }) => file).join(' and ');
    throw new Refusal(`error: ${files} have the same number — give all but one a new number`);
  }
  return doc;
}

/** Refuses a move the states do not allow, and says what the document can do instead. */
export function checkMove(kind: RunKind, doc: RunDoc, to: RunState): RunState {
  if (doc.state === undefined) throw new Refusal(`error: ${stateProblem(doc)}`);
  const { to: allowed, why } = MOVES[doc.state];
  if (allowed.includes(to)) return doc.state;
  throw new Refusal(
    doc.state === to
      ? `error: ${kind} ${doc.number} is ${to} already`
      : `error: ${kind} ${doc.number} cannot go from ${doc.state} to ${to}: it ${why}`,
  );
}

/**
 * The text of a document in another state. A run that is done adds its day to the
 * `**Executed:**` line, and a remark goes to the `**Note:**` line. What is on those
 * lines stays.
 */
export function withState(doc: RunDoc, to: RunState, day: string, note?: string): string {
  const at = headLength(doc.text);
  const lines = replaceField(doc.text.slice(0, at), 'Status', to).split('\n');
  if (to === 'done') addTo(lines, 'Executed', day, ', ', ['Status']);
  if (note !== undefined) addTo(lines, 'Note', note, '; ', ['Executed', 'Status']);
  return lines.join('\n') + doc.text.slice(at);
}

/** Adds a value to the line of a field, or starts that line below the first of `after` there is. */
function addTo(
  lines: string[],
  field: string,
  value: string,
  separator: string,
  after: readonly string[],
): void {
  const lineOf = (name: string) => lines.findIndex((line) => line.includes(`**${name}:**`));
  let last = lineOf(field);
  if (last === -1) {
    const above = after.map(lineOf).find((line) => line !== -1)!;
    lines.splice(above + 1, 0, `**${field}:** ${value}`);
    return;
  }
  // A value may go on over the lines below it.
  while (/^(?!\*\*)\s*\S/.test(lines[last + 1] ?? '')) last += 1;
  lines[last] = `${lines[last]!.trimEnd()}${separator}${value}`;
}

/** What `msg check` says of the documents whose status is not one of the states. */
export function stateProblems(cfg: Config): string[] {
  return (Object.keys(FOLDERS) as RunKind[])
    .flatMap((kind) => listRunDocs(cfg, kind))
    .filter(({ state }) => state === undefined)
    .map(stateProblem);
}

function stateProblem({ file, status }: RunDoc): string {
  const found = status === '' ? 'has no state' : `has the status \`${status}\`, which is no state`;
  return `${file} ${found} — write **Status:** below its title, with one of ${RUN_STATES.join(', ')} and nothing after it`;
}
