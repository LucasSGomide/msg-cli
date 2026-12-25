import {
  chmodSync,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';

import { UsageError } from '../core/areas';
import { git } from '../core/git';
import { HOME_FILE, homesDir, isHome, readHome, renderHome } from '../core/homes';
import { PRE_PUSH_HOOK } from '../core/prePushHook';
import { readSshHosts } from '../core/sshConfig';
import { askGitEmail, askGitName, askHomeName, askSshHost, isInteractive } from '../prompts';

export interface InitFlags {
  readonly gitName?: string;
  readonly gitEmail?: string;
  readonly sshHost?: string;
  readonly yes?: boolean;
}

export interface InitResult {
  readonly code: 0 | 1;
  readonly out: string[];
  readonly err: string[];
}

interface Identity {
  readonly gitName: string;
  readonly gitEmail: string;
  readonly ssh?: SshHost;
}

interface SshHost {
  readonly alias: string;
  readonly hostName: string;
}

const IGNORED = ['.msg-local.json', '.env', '.env.*'];

/** Understood, but not possible with what is on the machine. */
class Refusal extends Error {}

export async function init(givenName: string | undefined, flags: InitFlags): Promise<InitResult> {
  const ask = isInteractive() && !flags.yes;
  const name = givenName ?? (ask ? await askHomeName() : undefined);
  if (name === undefined) throw new UsageError('init needs a home name — msg init <name>');
  if (!/^[a-z][a-z0-9-]*$/.test(name)) {
    throw new UsageError(
      'a home name is lowercase letters, digits and dashes, starting with a letter',
    );
  }

  const home = resolve(homesDir(), name);
  try {
    const out = isHome(home) ? adopt(home, name) : await create(home, name, flags, ask);
    return { code: 0, out: [...out, ...hooksPathWarning(home), nextStep(home)], err: [] };
  } catch (error) {
    if (error instanceof Refusal) return { code: 1, out: [], err: [error.message] };
    throw error;
  }
}

function adopt(home: string, name: string): string[] {
  const { gitName, gitEmail, sshHost } = readHome(home);
  const missing = (field: string) =>
    new Refusal(
      `error: ${join(home, HOME_FILE)} holds no git ${field} — add git.${field} to it and run msg init ${name} again`,
    );
  if (gitName === undefined) throw missing('name');
  if (gitEmail === undefined) throw missing('email');
  const ssh = sshHost === undefined ? undefined : resolveSshHost(sshHost);
  return [`adopted ${home}`, ...setUpRepository(home, { gitName, gitEmail, ssh })];
}

async function create(
  home: string,
  name: string,
  flags: InitFlags,
  ask: boolean,
): Promise<string[]> {
  if (!isMissingOrEmpty(home)) {
    throw new Refusal(
      `error: ${home} is not empty and holds no ${HOME_FILE} — pick another name, or empty the folder`,
    );
  }
  const identity = {
    gitName: await settle('name', flags.gitName, ask && askGitName),
    gitEmail: await settle('email', flags.gitEmail, ask && askGitEmail),
    ssh: await settleSshHost(flags.sshHost, ask),
  };

  mkdirSync(home, { recursive: true });
  const setUp = setUpRepository(home, identity);
  writeFileSync(
    join(home, HOME_FILE),
    renderHome({ name, ...identity, sshHost: identity.ssh?.alias }),
  );
  writeFileSync(join(home, '.gitignore'), `${IGNORED.join('\n')}\n`);
  const message = `chore: create home ${name}`;
  mustGit(home, ['add', HOME_FILE, '.gitignore']);
  // The environment wins over author.* and committer.* settings, and over its own old values.
  mustGit(home, ['commit', '--quiet', '--message', message], {
    GIT_AUTHOR_NAME: identity.gitName,
    GIT_AUTHOR_EMAIL: identity.gitEmail,
    GIT_COMMITTER_NAME: identity.gitName,
    GIT_COMMITTER_EMAIL: identity.gitEmail,
  });
  return [
    `created home ${home}`,
    ...setUp,
    `created ${HOME_FILE}`,
    'created .gitignore',
    `committed ${message}`,
  ];
}

async function settle(
  field: 'name' | 'email',
  given: string | undefined,
  ask: false | ((initial: string) => Promise<string>),
): Promise<string> {
  let value = given;
  if (value === undefined) {
    const reported = git(process.cwd(), ['config', `user.${field}`]).stdout.replace(/\n$/, '');
    value = ask ? await ask(reported) : reported;
  }
  // The leading space is the one home.yml has before the value.
  if (/[\r\n]| #/.test(` ${value}`)) {
    throw new UsageError(`--git-${field} may not hold a line break or \` #\``);
  }
  value = value.trim();
  if (value === '') throw new UsageError(`no git ${field} — pass --git-${field} <${field}>`);
  return value;
}

async function settleSshHost(
  given: string | undefined,
  ask: boolean,
): Promise<SshHost | undefined> {
  const alias = given ?? (ask ? await askSshHost([...readSshHosts().keys()]) : 'none');
  return alias === 'none' ? undefined : resolveSshHost(alias);
}

function resolveSshHost(alias: string): SshHost {
  const hosts = readSshHosts();
  if (!hosts.has(alias)) {
    throw new Refusal(`error: no Host ${alias} in ~/.ssh/config — add it, or pass --ssh-host none`);
  }
  const hostName = hosts.get(alias);
  if (hostName === undefined) {
    throw new Refusal(
      `error: Host ${alias} in ~/.ssh/config has no HostName — add one, or pass --ssh-host none`,
    );
  }
  return { alias, hostName };
}

/** What git does not copy to a clone: the settings and the hook. */
function setUpRepository(home: string, { gitName, gitEmail, ssh }: Identity): string[] {
  const done: string[] = [];
  // Not asked of git, which would also find a repository around the homes folder.
  if (!existsSync(join(home, '.git'))) {
    mustGit(home, ['init', '--quiet', '--initial-branch=main']);
    done.push('created git repository on branch main');
  }
  mustGit(home, ['config', '--local', '--replace-all', 'user.name', gitName]);
  mustGit(home, ['config', '--local', '--replace-all', 'user.email', gitEmail]);
  const identity = [`set git user.name to ${gitName}`, `set git user.email to ${gitEmail}`];
  if (ssh) {
    const key = `url.git@${ssh.alias}:.insteadOf`;
    const address = `git@${ssh.hostName}:`;
    mustGit(home, ['config', '--local', '--replace-all', key, address]);
    identity.push(`set git ${key} to ${address}`);
  }

  const hooks = join(home, '.git', 'hooks');
  const hook = join(hooks, 'pre-push');
  mkdirSync(hooks, { recursive: true });
  // Removed first: an older hook can be a symlink, and writing would change its target.
  rmSync(hook, { force: true });
  writeFileSync(hook, PRE_PUSH_HOOK);
  chmodSync(hook, 0o755);

  return [...done, ...identity, 'installed .git/hooks/pre-push'];
}

function hooksPathWarning(home: string): string[] {
  const path = git(home, ['config', 'core.hooksPath']).stdout.trim();
  if (path === '') return [];
  return [
    `warning: core.hooksPath is ${path}, so git will not run the pre-push check in this home`,
  ];
}

function nextStep(home: string): string {
  return `next: cd ${home} && msg add-repo <path>`;
}

function isMissingOrEmpty(path: string): boolean {
  return !existsSync(path) || (statSync(path).isDirectory() && readdirSync(path).length === 0);
}

function mustGit(home: string, args: readonly string[], env?: Record<string, string>): void {
  const { code, stdout, stderr } = git(home, args, env);
  if (code !== 0) {
    throw new Refusal(`${stderr}${stdout}`.trim() || `error: git ${args[0]} failed`);
  }
}
