import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';

import { git } from '../core/git';
import { homesDir, listHomes, readHome } from '../core/homes';

export interface HomesResult {
  readonly code: 0;
  readonly out: string[];
  readonly err: string[];
}

export function homes(): HomesResult {
  const out = listHomes().flatMap(describeHome);
  if (out.length === 0) {
    out.push(`no home in ${homesDir()} — create one with msg init <name>`);
  }
  return { code: 0, out, err: [] };
}

function describeHome(dir: string): string[] {
  const home = readHome(dir);
  // Not `remote get-url`, which gives the address after a rewrite rule.
  const remote = git(dir, ['config', '--get', 'remote.origin.url']).stdout.trim();
  return [
    home.name ?? basename(dir),
    `  folder    ${dir}`,
    `  email     ${home.gitEmail ?? 'not set'}`,
    `  alias     ${home.sshHost ?? 'none'}`,
    `  remote    ${remote || 'local only'}`,
    ...describeProjects(dir),
  ];
}

function describeProjects(dir: string): string[] {
  const projects = readdirSync(dir)
    .filter((name) => existsSync(join(dir, name, 'project.yml')))
    .sort();
  if (projects.length === 0) return ['  projects  none'];

  const local = readLocal(dir);
  return [
    '  projects',
    ...projects.map((name) => {
      const path = local?.projects?.[name]?.path;
      if (typeof path !== 'string') return `    ${name}  not registered on this machine`;
      return `    ${name}  ${path}${existsSync(path) ? '' : '  missing'}`;
    }),
  ];
}

interface Local {
  readonly projects?: Record<string, { path?: unknown } | undefined>;
}

/** A file that is absent or cannot be parsed records nothing. */
function readLocal(dir: string): Local | null {
  try {
    return JSON.parse(readFileSync(join(dir, '.msg-local.json'), 'utf8')) as Local | null;
  } catch {
    return null;
  }
}
