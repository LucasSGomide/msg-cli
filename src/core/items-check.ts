// What `msg check` says of the roadmap items and their tasks. It goes on past a document
// it cannot read, where every other command stops.

import { existsSync } from 'node:fs';
import { join } from 'node:path';

import {
  DEFAULT_STRUCTURE,
  deriveStatuses,
  loadRoadmap,
  loadTasks,
  validate,
} from '../../templates/scripts/roadmap-sync.mjs';
import type { Config } from './item';

export type Items = ReturnType<typeof loadRoadmap>;

/**
 * The problems of the items and the tasks, and the items that can be read, each with
 * the status its tasks give. A document that was left out is one problem, and what
 * only follows from it is none.
 */
export function checkItems(cfg: Config): { readonly problems: string[]; readonly items: Items } {
  const problems: string[] = [];
  const leftOut = { items: new Set<number>(), tasks: new Set<number>() };
  const items = loadRoadmap(cfg, problems, leftOut);
  if (!isRoadmapLost(cfg)) loadTasks(cfg, items, problems, leftOut);

  for (const [number, item] of items) {
    const { status } = item;
    if (!leftOut.tasks.has(number)) deriveStatuses(new Map([[number, item]]));
    if (item.status !== status) {
      problems.push(
        `${cfg.rel(item.path)}: status ${status}, but its tasks make it ${item.status} — run msg sync`,
      );
    }
  }

  const isRead = (dep: string) => !leftOut.items.has(Number(dep));
  const judged = [...items].map(
    ([number, item]) => [number, { ...item, deps: item.deps.filter(isRead) }] as const,
  );
  validate(new Map(judged), problems, ({ path }) => cfg.rel(path));
  return { problems, items };
}

/**
 * Whether the roadmap goes by another name than the default one and is not there: a
 * likely typing mistake, which `inspect` notes. Each task folder would look orphaned.
 */
function isRoadmapLost(cfg: Config): boolean {
  return cfg.roadmap !== join(cfg.root, DEFAULT_STRUCTURE.roadmap, '.') && !existsSync(cfg.roadmap);
}
