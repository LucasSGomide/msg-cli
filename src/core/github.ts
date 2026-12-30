// The GitHub account of a home, and what is reached with it.

import { spawnSync } from 'node:child_process';
import { basename } from 'node:path';

import { git, Refusal } from './git';
import { readHome } from './homes';
import { quoted } from './run';
import { readSshHosts } from './sshConfig';

const GITHUB = 'github.com';
/** What GitHub answers SSH on: the second one for a network that blocks port 22. */
const GITHUB_SSH = [GITHUB, `ssh.${GITHUB}`];

/**
 * The token gh holds for the account of a home. Never the one of the account gh has
 * active: a call with that one would reach GitHub as somebody else.
 */
export function readToken(home: string, account: string): string {
  const args = ['auth', 'token', '--hostname', GITHUB, '--user', account];
  const { status, stdout, error } = spawnSync('gh', args, { encoding: 'utf8' });
  if (error) throw error;
  const token = stdout.trim();
  if (status === 0 && token !== '') return token;

  // gh refuses to sign in while one of these is set.
  const set = ['GH_TOKEN', 'GITHUB_TOKEN'].filter((name) => process.env[name]);
  const without = set.length === 0 ? '' : `env ${set.map((name) => `-u ${name}`).join(' ')} `;
  throw new Refusal(
    `error: gh has no token for ${account}, the GitHub account of the home ${basename(home)} — sign in to it with ${without}gh auth login --hostname ${GITHUB}`,
  );
}

/**
 * Why git may reach the `origin` of a repository as another account than the one of
 * its home, and the command that corrects it. Nothing for a home that names no
 * account, and for an `origin` that is not on GitHub.
 */
export function originWarning(home: string, repository: string): string | undefined {
  const { ghAccount, sshHost } = readHome(home);
  if (ghAccount === undefined) return undefined;

  // After the rewrite rules of git, but not those that hold for this session only: a
  // program can hand them to the terminals it opens, and git has none in any other.
  const { stdout } = git(repository, ['ls-remote', '--get-url', 'origin'], {
    GIT_CONFIG_COUNT: '0',
  });
  const origin = parseAddress(stdout.trim());
  if (origin === undefined || !isGithub(origin)) return undefined;
  if (!origin.web && (sshHost === undefined || origin.host === sshHost)) return undefined;

  // The address itself is never printed: an HTTPS one can hold a password.
  const how = origin.web
    ? 'is an HTTPS address'
    : `goes through ${origin.host}, not the SSH alias ${sshHost} of the home`;
  const fix =
    sshHost === undefined
      ? ''
      : ` — run git -C ${quoted(repository)} remote set-url origin ${quoted(`git@${sshHost}:${origin.path}`)}`;
  return `origin of ${repository} ${how}, so git may sign in as another account than ${ghAccount}${fix}`;
}

interface Address {
  /** Over HTTPS, not SSH. */
  readonly web: boolean;
  readonly host: string;
  readonly path: string;
}

function parseAddress(address: string): Address | undefined {
  const web = /^https?:\/\/(?:[^/@]*@)?([^/:]+)(?::\d+)?\/(.+)$/.exec(address);
  const ssh =
    /^ssh:\/\/(?:[^/@]*@)?([^/:]+)(?::\d+)?\/(.+)$/.exec(address) ??
    /^(?:[^/@:]+@)?([^/:]+):(?!\/\/)(.+)$/.exec(address);
  const [, host, path] = web ?? ssh ?? [];
  return host === undefined || path === undefined ? undefined : { web: web !== null, host, path };
}

function isGithub({ web, host }: Address): boolean {
  if (web) return host.toLowerCase() === GITHUB;
  return GITHUB_SSH.includes((readSshHosts().get(host) ?? host).toLowerCase());
}
