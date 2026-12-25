import { existsSync, readdirSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

import {
  DocError,
  loadConfig,
  loadRoadmap,
  loadTasks,
  readText,
  splitLines,
  taskStatus,
} from '../../templates/scripts/roadmap-sync.mjs';
import { homesDir, listHomes } from '../core/homes';
import { listProjects, withProject } from '../core/projects';

export interface StatusResult {
  readonly code: number;
  readonly out: string[];
  readonly err: string[];
}

// A copy of CHECKBOX_RE at templates/scripts/roadmap-sync.mjs:45, which the
// engine does not export and never applies to test-script.md.
const CHECKBOX_RE = /^\s*-\s+\[( |x)\]/i;

export function status(root: string): StatusResult {
  return withProject(root, ({ name, folder }) => {
    const lines = halfDone(folder);
    const out = lines.length ? lines : [`nothing half done in ${name}`];
    return { code: 0, out, err: [] };
  });
}

export function statusAll(): StatusResult {
  const out = listHomes().flatMap((home) =>
    listProjects(home).flatMap((name) => {
      const lines = halfDone(join(home, name));
      const body = lines.length ? lines : ['nothing half done'];
      return [`${basename(home)}/${name}`, ...body.map((line) => `  ${line}`)];
    }),
  );
  if (out.length === 0) {
    out.push(`no project in ${homesDir()} — register a repository with msg add-repo <path>`);
  }
  return { code: 0, out, err: [] };
}

export function halfDone(folder: string): string[] {
  const cfg = loadConfig(folder);
  try {
    const items = loadRoadmap(cfg, []);
    loadTasks(cfg, items, []);
    const tasks = [...items.values()].flatMap((item) => item.tasks);

    return numberedFolders(cfg.tasks).flatMap((tasksFolder) => {
      const lines = tasks
        .filter((task) => dirname(task.path) === tasksFolder && taskStatus(task) === 'in-progress')
        .map((task) => `${cfg.rel(task.path)}  ${task.ticked}/${task.total}`);

      const script = join(tasksFolder, 'test-script.md');
      const open = existsSync(script) ? openSteps(script) : 0;
      if (open > 0) lines.push(`${cfg.rel(script)}  ${open} open`);
      return lines;
    });
  } catch (error) {
    if (error instanceof DocError) return [`cannot read the docs — ${error.message}`];
    throw error;
  }
}

function numberedFolders(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && /^\d+-/.test(entry.name))
    .map((entry) => entry.name)
    .sort()
    .map((name) => join(dir, name));
}

function openSteps(path: string): number {
  return splitLines(readText(path)).filter((line) => CHECKBOX_RE.exec(line)?.[1] === ' ').length;
}
