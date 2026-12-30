import { existsSync } from 'node:fs';
import { basename, join } from 'node:path';

import { git } from '../core/git';
import { homesDir, listHomes, readHome } from '../core/homes';
import { listProjects, readLocal } from '../core/projects';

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
    `  account   ${home.ghAccount ?? 'none'}`,
    `  remote    ${remote || 'local only'}`,
    ...describeProjects(dir),
  ];
}

function describeProjects(dir: string): string[] {
  const projects = listProjects(dir);
  if (projects.length === 0) return ['  projects  none'];

  const local = readLocal(dir);
  return [
    '  projects',
    ...projects.map((name) => {
      const path = local?.projects?.[name]?.path;
      if (typeof path !== 'string') {
        return `    ${name}  not registered on this machine — attach it with msg link <path>`;
      }
      return `    ${name}  ${path}${existsSync(path) ? '' : '  missing'}`;
    }),
  ];
}
