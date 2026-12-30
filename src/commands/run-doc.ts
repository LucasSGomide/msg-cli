import { readFileSync, writeFileSync } from 'node:fs';

import { RUN_STATES } from '../../templates/scripts/roadmap-sync.mjs';
import { dayOf, now } from '../core/clock';
import { UsageError } from '../core/errors';
import { commitInHome } from '../core/home-commit';
import { readCommittingHome } from '../core/homes';
import { inProject, numberOf, oneOf, type Outcome } from '../core/planning';
import {
  checkMove,
  findRunDoc,
  listRunDocs,
  withState,
  type RunDoc,
  type RunKind,
} from '../core/run-state';

export interface RunDocFlags {
  readonly note?: string;
}

/**
 * `msg prompt` and `msg exploration`: with nothing after it, lists the documents of
 * that kind that are still to run. With a number and a state, moves one there.
 */
export function runDoc(
  kind: RunKind,
  root: string,
  args: readonly string[],
  { note }: RunDocFlags,
): Outcome {
  const [given, state, ...more] = args;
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
    const before = readFileSync(doc.path);
    writeFileSync(doc.path, withState(doc, to, dayOf(now()), remark));
    try {
      commitInHome(project.home, [doc.path], `docs: ${kind} ${number} is ${to}`, identity);
    } catch (error) {
      writeFileSync(doc.path, before);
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
        ...(open.length > 0 ? open.map(line) : [`no ${kind} waits to run`]),
        ...(parked.length > 0
          ? [`${parked.length} parked: ${parked.map(({ number }) => number).join(', ')}`]
          : []),
      ],
      err: [],
    };
  });
}

const line = ({ number, title, state }: RunDoc) =>
  `${number} — ${title}  ·  ${state ?? 'no known state, msg check says why'}`;
