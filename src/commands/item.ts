import { mkdirSync, rmSync, writeFileSync } from 'node:fs';

import { now } from '../core/clock';
import { UsageError } from '../core/errors';
import { Refusal } from '../core/git';
import { readCommittingHome } from '../core/homes';
import { listItems, newItemDoc, newItemRef } from '../core/item';
import {
  checkReadable,
  inProject,
  numbersOf,
  oneOf,
  syncAndCommit,
  titleOf,
  type Outcome,
} from '../core/planning';
import { DEFAULT_KIND, KINDS, newState, writeState } from '../core/state';
import { nextLines, nextOf } from '../core/workflow';

export interface ItemFlags {
  readonly kind?: string;
  readonly dependsOn?: string;
}

const HOW = 'msg item new "<title>"';
/** The kinds that go through the planning steps. A hotfix does not. */
const PLANNED = KINDS.filter((kind) => kind !== 'hotfix');

/** `msg item new "<title>"`: opens a roadmap item, with its document and its state. */
export function item(root: string, args: readonly string[], flags: ItemFlags): Outcome {
  const [action, given, ...more] = args;
  if (action !== 'new') throw new UsageError(`item takes the action new — ${HOW}`);
  if (given === undefined) throw new UsageError(`item new needs a title — ${HOW}`);
  if (more.length > 0) {
    throw new UsageError('item new takes one title — put a title that holds a space in quotes');
  }
  const title = titleOf('an item', given);
  if (flags.kind === 'hotfix') {
    throw new UsageError('a hotfix is opened with msg hotfix new "<title>"');
  }
  const kind = oneOf('kind', flags.kind, PLANNED) ?? DEFAULT_KIND;
  const deps = numbersOf('depends-on', flags.dependsOn);

  return inProject(root, (project, cfg) => {
    // Both before anything is written: a home that cannot commit, docs that cannot be read.
    const identity = readCommittingHome(project.home);
    checkReadable(cfg);
    const items = new Set(listItems(cfg).map((known) => known.number));
    const missing = deps.find((dep) => !items.has(dep));
    if (missing !== undefined) {
      throw new Refusal(
        `error: there is no item ${missing} — --depends-on takes the numbers of roadmap items`,
      );
    }

    const ref = newItemRef(cfg, title);
    const made = mkdirSync(ref.folder, { recursive: true });
    try {
      writeFileSync(ref.doc, newItemDoc({ number: ref.number, title, kind, deps }));
      writeState(ref.folder, newState(ref.number, kind, now()));
      syncAndCommit(project, cfg, ref, `docs: open item ${ref.number}, ${title}`, identity);
    } catch (error) {
      // A refusal leaves no item: a second try would open a second one.
      rmSync(made ?? ref.folder, { recursive: true, force: true });
      throw error;
    }

    return {
      code: 0,
      out: [`item ${ref.number}`, `created ${ref.doc}`, ...nextLines(nextOf(cfg, ref))],
      err: [],
    };
  });
}
