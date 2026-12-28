// The item an opinionated start opens: the build of the working repository. msg
// writes the standards, and this item is how the code that follows them gets built.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { loadConfig } from '../../templates/scripts/roadmap-sync.mjs';
import { now } from './clock';
import { newItemRef } from './item';
import { syncTables } from './planning';
import type { Seeded } from './registration';
import { flagsOf, render, valuesOf, type Choices } from './standards';
import { newState, STATE_FILE, writeState, type Kind } from './state';
import { readItemTemplate } from './templates';
import { nextLines, nextOf } from './workflow';

export const FIRST_ITEM_TITLE = 'Build the working repository';
const KIND: Kind = 'setup';

/** The `**Design:**` line of an item with no screen, as `msg done` writes it: the reason follows. */
const NO_DESIGN = /^\*\*Design:\*\* none\. (.+)$/m;

/**
 * The document of the first item, for what the project is: complete through its
 * Work section, and citing only rules the standards of the same choices define.
 */
export function firstItemDoc(choices: Choices, number: string): string {
  try {
    return render(readItemTemplate('first-item'), flagsOf(choices), {
      ...valuesOf(choices),
      number,
      title: FIRST_ITEM_TITLE,
      kind: KIND,
    });
  } catch (error) {
    throw new Error(
      `the template of the first item cannot be rendered — ${(error as Error).message}`,
    );
  }
}

/**
 * Opens the first item in a project folder that was just written, the way
 * `msg item new` opens one, and makes the tables again. Its document says what is
 * to be built, why there is no design, and which rules apply: so the idea, the
 * design and the item are recorded, and its tasks are due. It commits nothing:
 * the item goes into the commit of the project. Its lines are the item and the
 * step that is due, as `msg item new` says them.
 */
export function openFirstItem(folder: string, choices: Choices): Seeded {
  const cfg = loadConfig(folder);
  const ref = newItemRef(cfg, FIRST_ITEM_TITLE);
  const text = firstItemDoc(choices, ref.number);
  const none = NO_DESIGN.exec(text)?.[1];
  if (none === undefined) throw new Error('the template of the first item names no design line');

  const done = now();
  mkdirSync(ref.folder, { recursive: true });
  writeFileSync(ref.doc, text);
  writeState(ref.folder, {
    ...newState(ref.number, KIND, done),
    steps: { idea: { done }, design: { done, none }, item: { done } },
  });
  syncTables(cfg);

  return {
    created: [ref.doc, join(ref.folder, STATE_FILE)].map(cfg.rel),
    lines: [`item ${ref.number}`, ...nextLines(nextOf(cfg, ref))],
  };
}
