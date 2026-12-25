import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

import { parseSimpleYaml } from '../../templates/scripts/roadmap-sync.mjs';
import { readVersion } from '../version';

export const HOME_FILE = 'home.yml';

export interface HomeSettings {
  readonly name?: string;
  readonly gitName?: string;
  readonly gitEmail?: string;
  readonly sshHost?: string;
}

export function homesDir(): string {
  return process.env.MSG_HOMES || join(homedir(), 'msg');
}

/** The folder of each home, sorted by folder name. */
export function listHomes(): string[] {
  const root = homesDir();
  if (!existsSync(root)) return [];
  return readdirSync(root)
    .sort()
    .map((name) => join(root, name))
    .filter(isHome);
}

export function findCurrentHome(start: string): string | undefined {
  for (let dir = resolve(start); ; dir = dirname(dir)) {
    if (isHome(dir)) return dir;
    if (dirname(dir) === dir) return undefined;
  }
}

export function readHome(dir: string): HomeSettings {
  const raw = parseSimpleYaml(readFileSync(join(dir, HOME_FILE), 'utf8'));
  const git = raw.get('git');
  const inGit = (key: string) => (git instanceof Map ? text(git.get(key)) : undefined);
  return {
    name: text(raw.get('name')),
    gitName: inGit('name'),
    gitEmail: inGit('email'),
    sshHost: inGit('sshHost'),
  };
}

export function renderHome(home: {
  name: string;
  gitName: string;
  gitEmail: string;
  sshHost?: string;
}): string {
  const lines = [
    `msg_version: ${readVersion()}`,
    `name: ${home.name}`,
    '',
    'git:',
    `  name: ${home.gitName}`,
    `  email: ${home.gitEmail}`,
  ];
  if (home.sshHost) lines.push(`  sshHost: ${home.sshHost}`);
  return `${lines.join('\n')}\n`;
}

export function isHome(dir: string): boolean {
  return existsSync(join(dir, HOME_FILE));
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value !== '' ? value : undefined;
}
