import { existsSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

import {
  loadConfig,
  loadRoadmap,
  loadTasks,
  taskStatus,
} from '../../templates/scripts/roadmap-sync.mjs';
import { homesDir, listHomes } from '../core/homes';
import { improveLines } from '../core/improve';
import type { Config } from '../core/item';
import { inProject, unreadableDocs } from '../core/planning';
import { listProjects, withProject } from '../core/projects';
import { STATE_FILE } from '../core/state';
import { isDue, openItems, openLine, waitingLines } from '../core/workflow';

export interface StatusFlags {
  /** Print nothing when nothing is open, and never fail: a hook asks this way. */
  readonly quiet?: boolean;
  /** Print the open items as JSON, each as `msg next --json` prints it. */
  readonly json?: boolean;
}

export interface StatusResult {
  readonly code: number;
  readonly out: string[];
  readonly err: string[];
}

export function status(
  root: string,
  { quiet = false, json = false }: StatusFlags = {},
): StatusResult {
  if (json) {
    return inProject(root, (_, cfg) => ({
      code: 0,
      out: JSON.stringify(openItems(cfg), null, 2).split('\n'),
      err: [],
    }));
  }

  const result: StatusResult = withProject(root, ({ name, folder }) => {
    const lines = openWork(folder);
    const out = lines.length || quiet ? lines : [`nothing open in ${name}`];
    return { code: 0, out, err: [] };
  });
  // A refusal is the only result with another code.
  return quiet && result.code !== 0 ? { code: 0, out: [], err: [] } : result;
}

export function statusAll(): StatusResult {
  const out = listHomes().flatMap((home) =>
    listProjects(home).flatMap((name) => {
      const lines = openWork(join(home, name));
      const body = lines.length ? lines : ['nothing open'];
      return [`${basename(home)}/${name}`, ...body.map((line) => `  ${line}`)];
    }),
  );
  if (out.length === 0) {
    out.push(
      `no project in ${homesDir()} — start one with msg new <path>, or register a repository with msg link <path>`,
    );
  }
  return { code: 0, out, err: [] };
}

/**
 * What is open in a project, one line each, by item number. An item msg keeps a
 * state for is one line while a step of it is due. Any other item, written by
 * hand or before msg kept a state, is listed by its tasks that are half ticked.
 * The items that are built and wait to ship share one line, and an open improve run
 * is the last.
 */
export function openWork(folder: string): string[] {
  const cfg = loadConfig(folder);
  return [...openItemLines(cfg), ...improveLines(cfg)];
}

function openItemLines(cfg: Config): string[] {
  try {
    const items = loadRoadmap(cfg, []);
    loadTasks(cfg, items, []);
    const open = openItems(cfg);
    const due = new Map(open.filter(isDue).map((next) => [next.doc, next]));

    const lines = [...items.values()]
      .sort((a, b) => a.number - b.number)
      .flatMap((item) => {
        if (existsSync(join(dirname(item.path), STATE_FILE))) {
          const next = due.get(item.path);
          return next === undefined ? [] : [openLine(next)];
        }
        return item.tasks
          .filter((task) => taskStatus(task) === 'in-progress')
          .map((task) => `${cfg.rel(task.path)}  ${task.ticked}/${task.total}`);
      });
    return [...lines, ...waitingLines(open)];
  } catch (error) {
    const why = unreadableDocs(error);
    if (why === undefined) throw error;
    return [`cannot read the docs — ${why}`];
  }
}
