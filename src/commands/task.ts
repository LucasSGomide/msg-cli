import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { UsageError } from '../core/errors';
import { Refusal } from '../core/git';
import {
  DEFAULT_TASK_KIND,
  findItem,
  ITEM_DOC,
  newTaskDoc,
  newTaskFolderDoc,
  nextTaskNumber,
  readItemOf,
  slugOf,
  TASK_KINDS,
  taskNumbers,
} from '../core/item';
import { inProject, numberOf, numbersOf, oneOf, titleOf, type Outcome } from '../core/planning';
import { readState, STATE_FILE } from '../core/state';
import { DEFAULT_TIER, TIERS } from '../core/tiers';

export interface TaskFlags {
  readonly tier?: string;
  readonly kind?: string;
  readonly dependsOn?: string;
}

const HOW = 'msg task new <NN> "<title>"';

/**
 * `msg task new <NN> "<title>"`: adds a task file to an item, for the session to
 * fill in. It commits nothing: `msg done NN tasks` commits the tasks.
 */
export function task(root: string, args: readonly string[], flags: TaskFlags): Outcome {
  const [action, item, given, ...more] = args;
  if (action !== 'new') throw new UsageError(`task takes the action new — ${HOW}`);
  if (item === undefined || given === undefined) {
    throw new UsageError(`task new needs the number of an item and a title — ${HOW}`);
  }
  if (more.length > 0) {
    throw new UsageError('task new takes one title — put a title that holds a space in quotes');
  }
  const number = numberOf('an item', item);
  const title = titleOf('a task', given);
  const tier = oneOf('tier', flags.tier, TIERS) ?? DEFAULT_TIER;
  const kind = oneOf('kind', flags.kind, TASK_KINDS) ?? DEFAULT_TASK_KIND;
  const deps = numbersOf('depends-on', flags.dependsOn);

  return inProject(root, (_, cfg) => {
    const ref = findItem(cfg, number);
    const state = readState(ref.folder);
    if (state === undefined) {
      throw new Refusal(
        `error: item ${ref.number} has no ${STATE_FILE} — msg adds a task only to an item it opened with msg item new`,
      );
    }
    if (state.steps.item === undefined) {
      throw new Refusal(
        `error: item ${ref.number} has no Rules and Work yet — finish the step item first`,
      );
    }
    const tasks = taskNumbers(ref.tasks);
    const missing = deps.find((dep) => !tasks.includes(dep));
    if (missing !== undefined) {
      throw new Refusal(
        `error: there is no task ${missing} in ${cfg.rel(ref.tasks)}/ — --depends-on takes the numbers of tasks of the same item`,
      );
    }
    // Read before anything is written: the folder's README carries the item's title.
    const doc = readItemOf(cfg, ref);

    mkdirSync(ref.tasks, { recursive: true });
    const readme = join(ref.tasks, ITEM_DOC);
    if (!existsSync(readme)) writeFileSync(readme, newTaskFolderDoc(ref, doc.title));

    const taskNumber = nextTaskNumber(ref.tasks);
    const path = join(ref.tasks, `${taskNumber}-${slugOf(title)}.md`);
    writeFileSync(path, newTaskDoc({ number: taskNumber, title, tier, kind, deps }));
    return { code: 0, out: [path], err: [] };
  });
}
