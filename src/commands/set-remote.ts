import { basename, join } from 'node:path';

import { UsageError } from '../core/errors';
import { git, mustGit, Refusal } from '../core/git';
import { findCurrentHome, readHome } from '../core/homes';
import { resolveSshHost, type SshHost } from '../core/sshConfig';

export interface SetRemoteResult {
  readonly code: 0 | 1;
  readonly out: string[];
  readonly err: string[];
}

export interface Remote {
  readonly address: string;
  readonly path: string;
}

export function setRemote(address: string | undefined): SetRemoteResult {
  if (address === undefined) {
    throw new UsageError('set-remote needs an address — msg set-remote git@host:owner/repo');
  }
  parseAddress(address);

  try {
    const home = findCurrentHome(process.cwd());
    if (home === undefined) {
      throw new Refusal('error: not inside a home — cd into one of the homes that msg homes lists');
    }
    const { sshHost } = readHome(home);
    const ssh =
      sshHost === undefined
        ? undefined
        : resolveSshHost(sshHost, ` and run msg init ${basename(home)} again`);
    return { code: 0, out: attachRemote(home, checkRemote(address, ssh), ssh), err: [] };
  } catch (error) {
    if (error instanceof Refusal) return { code: 1, out: [], err: [error.message] };
    throw error;
  }
}

/** An address the home with this alias may have; any other one throws. */
export function checkRemote(address: string, ssh: SshHost | undefined): Remote {
  const { host, path } = parseAddress(address);
  if (ssh && host !== ssh.alias && host !== ssh.hostName) {
    throw new Refusal(
      `error: ${host} is neither the SSH alias ${ssh.alias} nor its HostName ${ssh.hostName} — use git@${ssh.alias}:${path}`,
    );
  }
  return { address, path };
}

export function attachRemote(
  home: string,
  { address, path }: Remote,
  ssh: SshHost | undefined,
): string[] {
  // Named, so that git never finds a repository around a home that is not one itself.
  const env = { GIT_DIR: join(home, '.git') };
  // Not `remote get-url`, which gives the address after a rewrite rule.
  const old = git(home, ['config', '--get', 'remote.origin.url'], env).stdout.trim();
  mustGit(home, ['remote', old ? 'set-url' : 'add', 'origin', address], env);

  const target = git(home, ['ls-remote', '--get-url', 'origin'], env).stdout.trim();
  const out = old ? [`origin was ${old}`] : [];
  out.push(`origin is ${address}`, `pushes go to ${target}`);
  if (ssh && !target.startsWith(`git@${ssh.alias}:`)) {
    out.push(`the pre-push check will refuse this address — use git@${ssh.alias}:${path}`);
  }
  return out;
}

function parseAddress(address: string): { host: string; path: string } {
  const [, host, path] =
    /^git@([^\s@:/]+):(\S+)$/.exec(address) ??
    /^ssh:\/\/git@([^\s@:/]+)\/(\S+)$/.exec(address) ??
    [];
  if (host === undefined || path === undefined) {
    throw new UsageError('use the SSH address, git@host:owner/repo');
  }
  return { host, path };
}
