// What `msg check` says of the roadmap items and their tasks. It goes on past a document
// it cannot read, where every other command stops.

import { existsSync } from 'node:fs';

import {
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

/** Whether `project.yml` names a roadmap that is not there, a problem that `inspect` reports. */
function isRoadmapLost(cfg: Config): boolean {
  const isNamed = cfg.manifestPaths.some(
    ({ block, key }) => block === 'structure' && key === 'roadmap',
  );
  return isNamed && !existsSync(cfg.roadmap);
}
