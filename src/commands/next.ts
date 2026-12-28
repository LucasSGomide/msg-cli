import { UsageError } from '../core/errors';
import { improveLines } from '../core/improve';
import { findItem } from '../core/item';
import { inProject, numberOf, type Outcome } from '../core/planning';
import {
  isDue,
  nextLines,
  nextOf,
  NOTHING_OPEN,
  openItems,
  openLine,
  waitingLines,
} from '../core/workflow';

export interface NextFlags {
  readonly json?: boolean;
}

/**
 * `msg next [NN]`: the step that is due for an item, and what to run. With no
 * number it is the one open item, or one line for each when several are open. An
 * item that is built and waits to ship is named only when no other needs work. An
 * open improve run is a line of its own, and never in the JSON: it is no item.
 */
export function next(root: string, args: readonly string[], flags: NextFlags): Outcome {
  if (args.length > 1) throw new UsageError('next takes one item — msg next [NN]');
  const number = args[0] === undefined ? undefined : numberOf('an item', args[0]);
  const json = (value: unknown) => JSON.stringify(value, null, 2).split('\n');

  return inProject(root, (_, cfg) => {
    if (number !== undefined) {
      const item = nextOf(cfg, findItem(cfg, number));
      return { code: 0, out: flags.json ? json(item) : nextLines(item), err: [] };
    }

    const all = openItems(cfg);
    const due = all.filter(isDue);
    const open = due.length > 0 ? due : all;
    const [one] = open;
    if (flags.json) {
      // One open item is that item. None is null, and several are a list.
      return {
        code: 0,
        out: json(open.length === 1 ? one : one === undefined ? null : open),
        err: [],
      };
    }
    const several = due.length > 0 ? due.map(openLine) : waitingLines(all);
    const items = one !== undefined && open.length === 1 ? nextLines(one) : several;
    const lines = [...items, ...improveLines(cfg)];
    return { code: 0, out: lines.length === 0 ? [NOTHING_OPEN] : lines, err: [] };
  });
}
