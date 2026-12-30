import { execFileSync, spawnSync } from 'node:child_process';
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

export interface Ran {
  readonly code: number | null;
  readonly out: string;
  readonly err: string;
}

/**
 * A machine of its own for a test that runs the scripts a person runs: its own user
 * folder, npm prefix, configuration of Claude Code and search path. The environment is
 * written whole and takes nothing from the one the tests run in, whose npm settings and
 * `PATH` lead to the real `msg`.
 */
export interface Machine {
  readonly root: string;
  /** The folder of the user. */
  readonly user: string;
  /** Where npm installs commands. Another Node version is a folder beside it. */
  readonly prefix: string;
  readonly env: Record<string, string>;
  run(cwd: string, program: string, args?: string[], env?: Record<string, string>): Ran;
  /** Runs a program that has to work, and gives what it printed. */
  must(cwd: string, program: string, ...args: string[]): string;
  /** Puts a program on the search path. */
  program(name: string, text: string): void;
  remove(): void;
}

export function machine(): Machine {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'msg-machine-')));
  const [user, bin, prefix] = [join(root, 'user'), join(root, 'bin'), join(root, 'node/v24')];
  for (const folder of [user, bin, join(prefix, 'bin'), join(root, 'tmp')]) {
    mkdirSync(folder, { recursive: true });
  }
  symlinkSync(process.execPath, join(bin, 'node'));
  for (const program of ['npm', 'git', 'jq']) {
    const found = execFileSync('bash', ['-c', `command -v ${program}`], { encoding: 'utf8' });
    symlinkSync(realpathSync(found.trim()), join(bin, program));
  }
  writeFileSync(
    join(root, 'gitconfig'),
    '[user]\n\tname = Ada\n\temail = ada@work.example\n[init]\n\tdefaultBranch = main\n[maintenance]\n\tauto = false\n',
  );
  const env = {
    PATH: [join(prefix, 'bin'), bin, '/usr/bin', '/bin'].join(':'),
    HOME: user,
    TMPDIR: join(root, 'tmp'),
    CLAUDE_CONFIG_DIR: join(user, '.claude-work'),
    GIT_CONFIG_GLOBAL: join(root, 'gitconfig'),
    GIT_CONFIG_NOSYSTEM: '1',
    NPM_CONFIG_PREFIX: prefix,
    NPM_CONFIG_UPDATE_NOTIFIER: 'false',
    NPM_CONFIG_OFFLINE: 'true',
  };

  const run: Machine['run'] = (cwd, program, args = [], extra = {}) => {
    const { status, stdout, stderr, error } = spawnSync(program, args, {
      cwd,
      env: { ...env, ...extra },
      encoding: 'utf8',
    });
    if (error) throw error;
    return { code: status, out: stdout, err: stderr };
  };
  return {
    root,
    user,
    prefix,
    env,
    run,
    must(cwd, program, ...args) {
      const { code, out, err } = run(cwd, program, args);
      if (code !== 0) throw new Error(`${program} ${args.join(' ')}: ${err}${out}`);
      return out.trimEnd();
    },
    program(name, text) {
      writeFile(join(bin, name), text);
      chmodSync(join(bin, name), 0o755);
    },
    remove: () => rmSync(root, { recursive: true, force: true }),
  };
}

export function writeFile(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}
