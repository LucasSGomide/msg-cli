import { spawnSync } from 'node:child_process';

import { UsageError } from '../core/errors';
import { Refusal } from '../core/git';
import { readToken } from '../core/github';
import { findCurrentHome, readHome } from '../core/homes';
import { findCurrentProject } from '../core/projects';

export interface GhResult {
  /** The exit code of gh, once it ran. */
  readonly code: number;
  readonly out: string[];
  readonly err: string[];
}

/**
 * What the skills need. A session is allowed `msg` more easily than `gh`, so the rest
 * stays out: `gh auth` prints tokens, and changes the account of every terminal.
 */
const ALLOWED = ['pr', 'api'];

/**
 * `msg gh`: runs gh as the GitHub account of the home. The token is read for this one
 * call and is only in its environment. A home that names no account, and a folder msg
 * knows nothing about, leave the account to gh.
 */
export function gh(args: readonly string[]): GhResult {
  if (!ALLOWED.includes(args[0] ?? '')) {
    throw new UsageError('msg gh runs gh pr and gh api — run gh itself for anything else');
  }
  const cwd = process.cwd();
  try {
    const home = homeOf(cwd);
    const account = home === undefined ? undefined : readHome(home).ghAccount;
    const token =
      home === undefined || account === undefined
        ? {}
        : // Wins over a GITHUB_TOKEN, and over the GH_TOKEN of whoever started msg.
          { GH_TOKEN: readToken(home, account) };
    const { status, error } = spawnSync('gh', args, {
      cwd,
      stdio: 'inherit',
      env: { ...process.env, ...token },
    });
    if (error) throw error;
    return { code: status ?? 1, out: [], err: [] };
  } catch (error) {
    if (error instanceof Refusal) return { code: 1, out: [], err: [error.message] };
    // git is run here too, so the program that is missing has to be gh.
    const { code, path } = error as NodeJS.ErrnoException;
    if (code === 'ENOENT' && path === 'gh') {
      return { code: 1, out: [], err: ['error: gh is not installed — see https://cli.github.com'] };
    }
    throw error;
  }
}

function homeOf(cwd: string): string | undefined {
  try {
    return findCurrentHome(cwd) ?? findCurrentProject(cwd).home;
  } catch (error) {
    if (error instanceof Refusal && error.kind === 'unknown-folder') return undefined;
    throw error;
  }
}
