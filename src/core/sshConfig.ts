import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { Refusal } from './git';

export interface SshHost {
  readonly alias: string;
  readonly hostName: string;
}

/**
 * Each `Host` of ~/.ssh/config that is one plain name, in file order, with its
 * `HostName`. `Include` lines are not followed.
 */
export function readSshHosts(): Map<string, string | undefined> {
  const hosts = new Map<string, string | undefined>();
  const path = join(homedir(), '.ssh', 'config');
  if (!existsSync(path)) return hosts;

  let alias: string | undefined;
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const [keyword = '', value, ...more] = line
      .replace(/(^|\s)#.*$/, '')
      .replace(/["']/g, '')
      .trim()
      .split(/\s*=\s*|\s+/);
    switch (keyword.toLowerCase()) {
      case 'host':
        alias = more.length === 0 && value && !/[*?!]/.test(value) ? value : undefined;
        // ssh merges the blocks of a repeated name, so one found earlier is kept.
        if (alias) hosts.set(alias, hosts.get(alias));
        break;
      case 'match':
        alias = undefined;
        break;
      case 'hostname':
        if (alias && value) hosts.set(alias, hosts.get(alias) ?? value);
        break;
    }
  }
  return hosts;
}

/** `otherwise` ends each refusal, after what to add to the SSH config. */
export function resolveSshHost(alias: string, otherwise: string): SshHost {
  const hosts = readSshHosts();
  if (!hosts.has(alias)) {
    throw new Refusal(`error: no Host ${alias} in ~/.ssh/config — add it${otherwise}`);
  }
  const hostName = hosts.get(alias);
  if (hostName === undefined) {
    throw new Refusal(
      `error: Host ${alias} in ~/.ssh/config has no HostName — add one${otherwise}`,
    );
  }
  return { alias, hostName };
}
