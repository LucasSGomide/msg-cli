import { join, resolve } from 'node:path';

import { loadConfig } from '../../templates/scripts/roadmap-sync.mjs';
import { findCurrentHome } from '../core/homes';
import { mainRepository, readLocal, withProject, type Project } from '../core/projects';
import { readProjectTemplate } from '../core/templates';

export interface ContextOptions {
  readonly short?: boolean;
}

export interface ContextResult {
  readonly code: 0 | 1;
  readonly out: string[];
  readonly err: string[];
}

export function context(root: string, options: ContextOptions): ContextResult {
  return withProject(root, (project) => ({
    code: 0,
    out: [
      `# msg project: ${project.name}`,
      '',
      `- Project folder: ${project.folder}`,
      `- Home: ${resolve(project.home)}`,
      `- Code repository: ${codeRepository(project, resolve(root))}`,
      '',
      '## Where things are',
      '',
      ...locations(project.folder),
      '',
      '## Commands',
      '',
      '- `msg sync`: recompute the tables and statuses of the project',
      '- `msg sync --check`: report what is stale, writing nothing',
      '- `msg status`: list what is half done',
      '- `msg where`: print the project folder',
      ...(options.short ? [] : ['', readProjectTemplate('session-context.md').trimEnd()]),
    ],
    err: [],
  }));
}

function codeRepository({ home, name }: Project, start: string): string {
  // A home is a git repository too, so from inside it the working folder says nothing.
  if (findCurrentHome(start) === undefined) return mainRepository(start)!;

  const path = readLocal(home)?.projects?.[name]?.path;
  return typeof path === 'string' ? path : 'not recorded on this machine';
}

function locations(folder: string): string[] {
  const config = loadConfig(folder);
  const inManifest = (block: string) =>
    config.manifestPaths.filter((entry) => entry.block === block);

  return [
    `- Manifest: ${join(folder, 'project.yml')}`,
    `- Roadmap items: ${config.roadmap}`,
    `- Task breakdowns: ${config.tasks}`,
    `- Explorations: ${config.explorations}`,
    `- Ditched ideas: ${config.ditched}`,
    ...inManifest('requirementsFile').map(
      ({ value }) => `- Requirements: ${resolve(folder, value)}`,
    ),
    `- Prompts: ${join(folder, 'docs/prompts')}`,
    ...inManifest('areas').map(({ key, value }) => `- Rules for ${key}: ${resolve(folder, value)}`),
  ];
}
