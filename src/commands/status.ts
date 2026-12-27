import { existsSync, readdirSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

import {
  checkboxState,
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

export function status(root: string, { quiet = false } = {}): StatusResult {
  const result = withProject(root, ({ name, folder }) => {
    const lines = halfDone(folder);
    const out = lines.length || quiet ? lines : [`nothing half done in ${name}`];
    return { code: 0, out, err: [] };
  });
  // A refusal is the only result with another code.
  return quiet && result.code !== 0 ? { code: 0, out: [], err: [] } : result;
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
    out.push(
      `no project in ${homesDir()} — start one with msg new <path>, or register a repository with msg link <path>`,
    );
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
  return splitLines(readText(path)).filter((line) => checkboxState(line) === ' ').length;
}
