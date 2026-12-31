import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { explorationsReadme, readText, RUN_STATES } from '../../templates/scripts/roadmap-sync.mjs';
import { dayOf, now } from '../core/clock';
import { UsageError } from '../core/errors';
import { commitInHome } from '../core/home-commit';
import { readCommittingHome } from '../core/homes';
import { newExplorationDoc, nextExplorationNumber, slugOf } from '../core/item';
import { inProject, numberOf, oneOf, titleOf, type Outcome } from '../core/planning';
import {
  checkMove,
  findRunDoc,
  listRunDocs,
  nextStep,
  withState,
  type RunDoc,
  type RunKind,
} from '../core/run-state';

export interface RunDocFlags {
  readonly note?: string;
  /** Print every document of the kind as JSON. */
  readonly json?: boolean;
  /** `msg exploration new`: the question, `-` to read it from standard input. */
  readonly question?: string;
}

/**
 * `msg prompt` and `msg exploration`: with nothing after it, lists the documents of
 * that kind that are still to run. With a number and a state, moves one there.
 * `msg exploration new` makes one.
 */
export function runDoc(
  kind: RunKind,
  root: string,
  args: readonly string[],
  { note, json, question }: RunDocFlags,
): Outcome {
  const [given, state, ...more] = args;
  if (kind === 'prompt' && given === 'new') {
    throw new UsageError('a prompt is written with /msg:write-prompt');
  }
  const opening = kind === 'exploration' && given === 'new';
  if (question !== undefined && !opening) {
    throw new UsageError('--question goes with msg exploration new');
  }
  if (opening && !json && note === undefined) return openExploration(root, args.slice(1), question);
  if (json) {
    if (given !== undefined || note !== undefined) {
      throw new UsageError(`--json lists every ${kind}, so give it no number, state or --note`);
    }
    return listAsJson(kind, root);
  }
  if (given === undefined && note === undefined) return list(kind, root);

  const how = `msg ${kind} <NN> <${RUN_STATES.join('|')}> [--note "<text>"]`;
  const to = oneOf('state', state, RUN_STATES);
  if (given === undefined || to === undefined || more.length > 0) {
    throw new UsageError(`${kind} takes a number and a state — ${how}`);
  }
  const number = numberOf(`the first argument of ${kind}`, given);
  const remark = note?.trim();
  if (remark === '' || /[\r\n]/.test(remark ?? '')) {
    throw new UsageError('--note takes a remark of one line');
  }

  return inProject(root, (project, cfg) => {
    const identity = readCommittingHome(project.home);
    const doc = findRunDoc(cfg, kind, number);
    const from = checkMove(kind, doc, to);
    // The table of the explorations holds their verdicts, so it goes with the move. It
    // alone is made again: a sync would write other files of the home too.
    const table = join(cfg.explorations, 'README.md');
    const paths = kind === 'exploration' && existsSync(table) ? [doc.path, table] : [doc.path];
    const before = paths.map((path) => [path, readFileSync(path)] as const);
    try {
      writeFileSync(doc.path, withState(doc, to, dayOf(now()), remark));
      if (paths.includes(table)) writeFileSync(table, explorationsReadme(cfg, readText(table)));
      commitInHome(project.home, paths, `docs: ${kind} ${number} is ${to}`, identity);
    } catch (error) {
      for (const [path, bytes] of before) writeFileSync(path, bytes);
      throw error;
    }
    return { code: 0, out: [`${kind} ${number}: ${from} -> ${to}`], err: [] };
  });
}

/** `msg exploration new "<title>"`: the document of one, committed with the table. */
function openExploration(root: string, args: readonly string[], question?: string): Outcome {
  const how = 'msg exploration new "<title>" [--question "<text>"]';
  const [given, ...more] = args;
  if (given === undefined || more.length > 0) {
    throw new UsageError(`exploration new takes one title, in quotes — ${how}`);
  }
  const title = titleOf('an exploration', given);
  const asked = question === '-' ? readFileSync(0, 'utf8') : question;
  if (asked?.trim() === '') throw new UsageError(`the question is empty — ${how}`);

  return inProject(root, (project, cfg) => {
    // Before anything is written: a home that cannot commit.
    const identity = readCommittingHome(project.home);
    const number = nextExplorationNumber(cfg);
    const path = join(cfg.explorations, `${number}-${slugOf(title)}.md`);
    const table = join(cfg.explorations, 'README.md');
    const before = existsSync(table) ? readFileSync(table) : undefined;
    // The first folder that was not there, undefined when all were.
    const made = mkdirSync(cfg.explorations, { recursive: true });
    try {
      writeFileSync(path, newExplorationDoc(number, title, asked));
      if (before !== undefined) writeFileSync(table, explorationsReadme(cfg, readText(table)));
      const paths = before === undefined ? [path] : [path, table];
      commitInHome(project.home, paths, `docs: open exploration ${number}, ${title}`, identity);
    } catch (error) {
      rmSync(made ?? path, { recursive: true, force: true });
      if (before !== undefined) writeFileSync(table, before);
      throw error;
    }
    return {
      code: 0,
      out: [`exploration ${number}`, `created ${path}`, `do    /msg:run-exploration ${number}`],
      err: [],
    };
  });
}

/** What the list prints when it holds nothing to run. */
const NOTHING_WAITS: Record<RunKind, string> = {
  prompt: 'no prompt waits to run',
  exploration: 'no exploration waits to run — start one with /msg:run-exploration <question>',
};

function list(kind: RunKind, root: string): Outcome {
  return inProject(root, (_, cfg) => {
    const docs = listRunDocs(cfg, kind);
    const parked = docs.filter(({ state }) => state === 'parked');
    const open = docs.filter(({ state }) => state !== 'parked' && state !== 'done');
    return {
      code: 0,
      out: [
        ...(open.length > 0 ? open.map((doc) => line(kind, doc)) : [NOTHING_WAITS[kind]]),
        ...(parked.length > 0
          ? [`${parked.length} parked: ${parked.map(({ number }) => number).join(', ')}`]
          : []),
      ],
      err: [],
    };
  });
}

function line(kind: RunKind, doc: RunDoc): string {
  const step = nextStep(kind, doc);
  return [
    `${doc.number} — ${doc.title}`,
    doc.state ?? 'no known state, msg check says why',
    ...(step === null ? [] : [step]),
  ].join('  ·  ');
}

function listAsJson(kind: RunKind, root: string): Outcome {
  return inProject(root, (_, cfg) => {
    const docs = listRunDocs(cfg, kind).map((doc) => ({
      number: doc.number,
      title: doc.title,
      doc: doc.path,
      state: doc.state ?? null,
      do: nextStep(kind, doc),
    }));
    return { code: 0, out: JSON.stringify(docs, null, 2).split('\n'), err: [] };
  });
}
