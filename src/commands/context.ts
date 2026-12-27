import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { loadConfig } from '../../templates/scripts/roadmap-sync.mjs';
import { UsageError } from '../core/errors';
import type { Refusal } from '../core/git';
import { findCurrentHome } from '../core/homes';
import { MANIFEST, readTarget } from '../core/manifest';
import { mainRepository, readLocal, withProject, type Project } from '../core/projects';
import { readProjectTemplate } from '../core/templates';

export interface ContextOptions {
  readonly short?: boolean;
}

export interface ContextResult {
  readonly code: 0 | 1;
  readonly out: string[];
  readonly err: string[];
  readonly kind?: Refusal['kind'];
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
      ...targetBranch(project.folder),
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

/** What a Claude Code hook hands to a session, which must never fail because of msg. */
export function hookContext(root: string, event: string): ContextResult {
  if (event !== 'SessionStart' && event !== 'SubagentStart') {
    throw new UsageError(`--hook takes SessionStart or SubagentStart, not \`${event}\``);
  }

  let text: string;
  try {
    const { out, err, kind } = context(root, { short: event === 'SubagentStart' });
    if (kind === 'unknown-folder') return { code: 0, out: [], err: [] };
    text = [...out, ...err].join('\n');
  } catch (error) {
    text = `error: ${error instanceof Error ? error.message : String(error)}`;
  }

  const hookSpecificOutput = { hookEventName: event, additionalContext: text };
  return { code: 0, out: [JSON.stringify({ hookSpecificOutput })], err: [] };
}

function codeRepository({ home, name }: Project, start: string): string {
  // A home is a git repository too, so from inside it the working folder says nothing.
  if (findCurrentHome(start) === undefined) return mainRepository(start)!;

  const path = readLocal(home)?.projects?.[name]?.path;
  return typeof path === 'string' ? path : 'not recorded on this machine';
}

function targetBranch(folder: string): string[] {
  const target = readTarget(readFileSync(join(folder, MANIFEST), 'utf8'));
  return target === undefined ? [] : [`- Target branch: ${target}`];
}

function locations(folder: string): string[] {
  const config = loadConfig(folder);
  const inManifest = (block: string) =>
    config.manifestPaths.filter((entry) => entry.block === block);
  // A project made today has neither folder. One made earlier names both in its manifest.
  const optional = (key: 'explorations' | 'ditched', label: string) =>
    inManifest('structure').some((entry) => entry.key === key) || existsSync(config[key])
      ? [`- ${label}: ${config[key]}`]
      : [];

  return [
    `- Manifest: ${join(folder, MANIFEST)}`,
    `- Roadmap items: ${config.roadmap}`,
    `- Task breakdowns: ${config.tasks}`,
    ...optional('explorations', 'Explorations'),
    ...optional('ditched', 'Ditched ideas'),
    ...inManifest('requirementsFile').map(
      ({ value }) => `- Requirements: ${resolve(folder, value)}`,
    ),
    `- Prompts: ${join(folder, 'docs/prompts')}`,
    ...inManifest('standards').map(
      ({ key, value }) => `- Standard, ${key}: ${resolve(folder, value)}`,
    ),
    // What a manifest held before the four standards docs.
    ...inManifest('areas').map(({ key, value }) => `- Rules for ${key}: ${resolve(folder, value)}`),
  ];
}
