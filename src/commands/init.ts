import {
  chmodSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';

import { UsageError } from '../core/errors';
import { git, mustGit, Refusal } from '../core/git';
import { commitInHome } from '../core/home-commit';
import {
  committerEnv,
  HOME_FILE,
  homesDir,
  isHome,
  readCommittingHome,
  renderHome,
  type Committer,
  withGhAccount,
} from '../core/homes';
import { PRE_PUSH_HOOK } from '../core/prePushHook';
import { readSshHosts, resolveSshHost, type SshHost } from '../core/sshConfig';
import {
  askGitEmail,
  askGitName,
  askHomeName,
  askRemote,
  askSshHost,
  isInteractive,
} from '../prompts';
import { attachRemote, checkRemote } from './set-remote';

export interface InitFlags {
  readonly gitName?: string;
  readonly gitEmail?: string;
  readonly sshHost?: string;
  readonly ghAccount?: string;
  readonly remote?: string;
  readonly yes?: boolean;
}

export interface InitResult {
  readonly code: 0 | 1;
  readonly out: string[];
  readonly err: string[];
}

interface Identity extends Committer {
  readonly ssh?: SshHost;
}

/** The end of a refusal of `resolveSshHost`. */
const OR_NO_ALIAS = ', or pass --ssh-host none';

const HELP = 'help: msg guide opens a cheat sheet in the browser';

const IGNORED = ['.msg-local.json', '.env', '.env.*'];

export async function init(givenName: string | undefined, flags: InitFlags): Promise<InitResult> {
  const ask = isInteractive() && !flags.yes;
  const name = givenName ?? (ask ? await askHomeName() : undefined);
  if (name === undefined) throw new UsageError('init needs a home name — msg init <name>');
  if (!/^[a-z][a-z0-9-]*$/.test(name)) {
    throw new UsageError(
      'a home name is lowercase letters, digits and dashes, starting with a letter',
    );
  }

  const { ghAccount } = flags;
  if (ghAccount !== undefined && !/^[A-Za-z0-9][\w-]*$/.test(ghAccount)) {
    throw new UsageError(
      '--gh-account takes a GitHub login: letters, digits, dashes and underscores',
    );
  }

  const home = resolve(homesDir(), name);
  try {
    const out = isHome(home) ? adopt(home, flags) : await create(home, name, flags, ask);
    return { code: 0, out: [...out, ...hooksPathWarning(home), nextStep(home), HELP], err: [] };
  } catch (error) {
    if (error instanceof Refusal) return { code: 1, out: [], err: [error.message] };
    throw error;
  }
}

function adopt(home: string, { remote: address, ghAccount }: InitFlags): string[] {
  const { gitName, gitEmail, sshHost } = readCommittingHome(home);
  const ssh = sshHost === undefined ? undefined : resolveSshHost(sshHost, OR_NO_ALIAS);
  const remote = address === undefined ? undefined : checkRemote(address, ssh);
  return [
    `adopted ${home}`,
    ...setUpRepository(home, { gitName, gitEmail, ssh }),
    ...(remote ? attachRemote(home, remote, ssh) : []),
    ...(ghAccount === undefined ? [] : setGhAccount(home, ghAccount)),
  ];
}

function setGhAccount(home: string, account: string): string[] {
  const path = join(home, HOME_FILE);
  const before = readFileSync(path, 'utf8');
  const after = withGhAccount(before, account);
  const message = `chore: set the GitHub account to ${account}`;
  if (after !== before) {
    writeFileSync(path, after);
    try {
      commitInHome(home, [HOME_FILE], message);
    } catch (error) {
      writeFileSync(path, before);
      throw error;
    }
  }
  return [`set the GitHub account to ${account}`];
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
  const address = flags.remote ?? ((ask && (await askRemote())) || undefined);
  const remote = address === undefined ? undefined : checkRemote(address, identity.ssh);

  mkdirSync(home, { recursive: true });
  const setUp = setUpRepository(home, identity);
  writeFileSync(
    join(home, HOME_FILE),
    renderHome({ name, ...identity, sshHost: identity.ssh?.alias, ghAccount: flags.ghAccount }),
  );
  writeFileSync(join(home, '.gitignore'), `${IGNORED.join('\n')}\n`);
  const message = `chore: create home ${name}`;
  mustGit(home, ['add', HOME_FILE, '.gitignore']);
  mustGit(home, ['commit', '--quiet', '--message', message], committerEnv(identity));
  return [
    `created home ${home}`,
    ...setUp,
    `created ${HOME_FILE}`,
    'created .gitignore',
    `committed ${message}`,
    ...(remote ? attachRemote(home, remote, identity.ssh) : []),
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
  return alias === 'none' ? undefined : resolveSshHost(alias, OR_NO_ALIAS);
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
  return `next: cd ${home}, then msg new <path> to start a project, or msg link <path> to register a repository`;
}

function isMissingOrEmpty(path: string): boolean {
  return !existsSync(path) || (statSync(path).isDirectory() && readdirSync(path).length === 0);
}
