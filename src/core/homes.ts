import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';

import { parseSimpleYaml } from '../../templates/scripts/roadmap-sync.mjs';
import { readVersion } from '../version';
import { Refusal } from './git';

export const HOME_FILE = 'home.yml';

export interface HomeSettings {
  readonly name?: string;
  readonly gitName?: string;
  readonly gitEmail?: string;
  readonly sshHost?: string;
}

export interface Committer {
  readonly gitName: string;
  readonly gitEmail: string;
}

export function homesDir(): string {
  return process.env.MSG_HOMES || join(homedir(), 'msg');
}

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

/** The settings of a home that is about to commit, so it must name who does. */
export function readCommittingHome(home: string): HomeSettings & Committer {
  const { gitName, gitEmail, ...settings } = readHome(home);
  const missing = (field: string) =>
    new Refusal(
      `error: ${join(home, HOME_FILE)} holds no git ${field} — add git.${field} to it and run msg init ${basename(home)} again`,
    );
  if (gitName === undefined) throw missing('name');
  if (gitEmail === undefined) throw missing('email');
  return { ...settings, gitName, gitEmail };
}

/** The environment wins over author.* and committer.* settings, and over its own old values. */
export function committerEnv({ gitName, gitEmail }: Committer): Record<string, string> {
  return {
    GIT_AUTHOR_NAME: gitName,
    GIT_AUTHOR_EMAIL: gitEmail,
    GIT_COMMITTER_NAME: gitName,
    GIT_COMMITTER_EMAIL: gitEmail,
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
