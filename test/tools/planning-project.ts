import { execFileSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { vi } from 'vitest';

import { run } from '../../src/cli';

export const EMAIL = 'ada@work.example';
/** Who the home commits as. The machine commits as someone else. */
export const ADA = `Ada|${EMAIL}|Ada|${EMAIL}`;
export const NOW = '2026-12-27T12:00:00.000Z';
/** The day after, for a test that lets time pass. */
export const LATER = '2026-12-28T12:00:00.000Z';

export interface Result {
  readonly code: number;
  readonly out: string[];
  readonly err: string;
}

/**
 * A home with one project that msg started on empty standards docs, on a machine
 * of its own: nothing of whoever runs the tests is read or written.
 */
export interface PlanningProject {
  readonly root: string;
  readonly home: string;
  /** The folder of the project, in the home. */
  readonly project: string;
  /** The code repository of the project. */
  readonly repo: string;
  /** Runs msg in `cwd`. `out` is its lines. */
  msg(cwd: string, ...args: string[]): Promise<Result>;
  git(cwd: string, ...args: string[]): string;
  /** Writes a file of the project folder. */
  write(path: string, text: string): void;
  /** Reads a file of the project folder. */
  read(path: string): string;
  /** Rewrites a file of the project folder. */
  edit(path: string, from: string | RegExp, to: string): void;
  /** The commits of the home, newest first, as `author|email|committer|email|subject`. */
  commits(): string[];
  /** Every file below the project folder with what it holds, and the home's last commit. */
  snapshot(): string[];
  remove(): void;
}

export async function planningProject(
  parts: 'both' | 'api' | 'web' = 'both',
): Promise<PlanningProject> {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'msg-planning-')));
  vi.stubEnv('HOME', join(root, 'user'));
  vi.stubEnv('MSG_HOMES', join(root, 'homes'));
  vi.stubEnv('GIT_CONFIG_GLOBAL', join(root, 'gitconfig'));
  vi.stubEnv('GIT_CONFIG_NOSYSTEM', '1');
  vi.stubEnv('MSG_NOW', NOW);
  // A time of day that is one date in every time zone a test may run in.
  vi.stubEnv('TZ', 'UTC');
  writeFileSync(
    join(root, 'gitconfig'),
    '[user]\n\tname = Machine\n\temail = machine@me.example\n',
  );

  const home = join(root, 'homes', 'work');
  const project = join(home, 'shop');
  const repo = join(root, 'code', 'shop');

  const git = (cwd: string, ...args: string[]) =>
    execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();

  async function msg(cwd: string, ...args: string[]): Promise<Result> {
    let out = '';
    let err = '';
    vi.spyOn(process, 'cwd').mockReturnValue(cwd);
    vi.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
      out += String(chunk);
      return true;
    });
    vi.spyOn(process.stderr, 'write').mockImplementation((chunk) => {
      err += String(chunk);
      return true;
    });
    const code = await run(args);
    return { code, out: out.split('\n').slice(0, -1), err };
  }

  const must = ({ code, err }: Result) => {
    if (code !== 0) throw new Error(`the project could not be started: ${err}`);
  };
  must(await msg(root, 'init', 'work', '--git-name', 'Ada', '--git-email', EMAIL, '-y'));
  // git alone would commit in the home as someone else: only `home.yml` names Ada.
  git(home, 'config', 'user.name', 'Local');
  git(home, 'config', 'user.email', 'local@me.example');
  must(await msg(home, 'new', repo, '--start', 'empty', '--parts', parts, '-y'));

  const read = (path: string) => readFileSync(join(project, path), 'utf8');
  const write = (path: string, text: string) => {
    mkdirSync(dirname(join(project, path)), { recursive: true });
    writeFileSync(join(project, path), text);
  };

  return {
    root,
    home,
    project,
    repo,
    msg,
    git,
    read,
    write,
    edit: (path, from, to) => write(path, read(path).replace(from, to)),
    commits: () => git(home, 'log', '--format=%an|%ae|%cn|%ce|%s').split('\n'),
    snapshot: () => [
      git(home, 'rev-parse', 'HEAD'),
      ...readdirSync(project, { recursive: true, encoding: 'utf8' })
        .sort()
        .map((name) => {
          const path = join(project, name);
          return `${name} ${statSync(path).isFile() ? readFileSync(path, 'latin1') : ''}`;
        }),
    ],
    remove: () => {
      vi.unstubAllEnvs();
      vi.restoreAllMocks();
      rmSync(root, { recursive: true, force: true });
    },
  };
}
