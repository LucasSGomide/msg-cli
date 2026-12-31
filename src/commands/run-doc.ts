import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { explorationsReadme, readText, RUN_STATES } from '../../templates/scripts/roadmap-sync.mjs';
import { dayOf, now } from '../core/clock';
import { UsageError } from '../core/errors';
import { commitInHome } from '../core/home-commit';
import { readCommittingHome } from '../core/homes';
import { inProject, numberOf, oneOf, type Outcome } from '../core/planning';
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
}

/**
 * `msg prompt` and `msg exploration`: with nothing after it, lists the documents of
 * that kind that are still to run. With a number and a state, moves one there.
 */
export function runDoc(
  kind: RunKind,
  root: string,
  args: readonly string[],
  { note, json }: RunDocFlags,
): Outcome {
  const [given, state, ...more] = args;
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

function list(kind: RunKind, root: string): Outcome {
  return inProject(root, (_, cfg) => {
    const docs = listRunDocs(cfg, kind);
    const parked = docs.filter(({ state }) => state === 'parked');
    const open = docs.filter(({ state }) => state !== 'parked' && state !== 'done');
    return {
      code: 0,
      out: [
        ...(open.length > 0 ? open.map((doc) => line(kind, doc)) : [`no ${kind} waits to run`]),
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
