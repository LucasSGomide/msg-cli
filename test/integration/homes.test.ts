import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { run } from '../../src/cli';

let root: string;
let homes: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'msg-homes-cmd-'));
  homes = join(root, 'homes');
  vi.stubEnv('HOME', join(root, 'user'));
  vi.stubEnv('MSG_HOMES', homes);
  vi.stubEnv('GIT_CONFIG_GLOBAL', join(root, 'gitconfig'));
  vi.stubEnv('GIT_CONFIG_NOSYSTEM', '1');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

function write(path: string, content: string): void {
  mkdirSync(join(path, '..'), { recursive: true });
  writeFileSync(path, content);
}

function home(folder: string, yml: string): string {
  const dir = join(homes, folder);
  write(join(dir, 'home.yml'), yml);
  git(dir, 'init', '--quiet');
  return dir;
}

function git(cwd: string, ...args: string[]): void {
  execFileSync('git', args, { cwd });
}

async function msgHomes(): Promise<{ code: number; lines: string[] }> {
  let text = '';
  vi.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
    text += String(chunk);
    return true;
  });
  const code = await run(['homes']);
  return { code, lines: text.split('\n').slice(0, -1) };
}

describe('msg homes', () => {
  it('prints the identity and the stored remote of each home', async () => {
    const work = home(
      'work',
      'name: work\n\ngit:\n  name: Ada\n  email: ada@work.example\n  sshHost: github-work\n\ngithub:\n  account: ada-work\n',
    );
    git(work, 'remote', 'add', 'origin', 'git@github.com:acme/plans.git');
    git(work, 'config', 'url.git@github-work:.insteadOf', 'git@github.com:');
    const personal = home('personal', 'name: mine\n\ngit:\n  name: Ada\n  email: ada@me.example\n');

    expect(await msgHomes()).toEqual({
      code: 0,
      lines: [
        'mine',
        `  folder    ${personal}`,
        '  email     ada@me.example',
        '  alias     none',
        '  account   none',
        '  remote    local only',
        '  projects  none',
        'work',
        `  folder    ${work}`,
        '  email     ada@work.example',
        '  alias     github-work',
        '  account   ada-work',
        '  remote    git@github.com:acme/plans.git',
        '  projects  none',
      ],
    });
  });

  it('prints the folder name and `not set` for a home.yml with no name or email', async () => {
    home('bare', 'msg_version: 0.3.0\n');

    const { lines } = await msgHomes();

    expect(lines.slice(0, 1)).toEqual(['bare']);
    expect(lines).toContain('  email     not set');
  });

  it('prints each project with what this machine records for it', async () => {
    const here = join(root, 'code', 'web');
    const gone = join(root, 'code', 'gone');
    mkdirSync(here, { recursive: true });
    const recorded = home('a', 'name: a\n');
    for (const project of ['api', 'cli', 'web']) write(join(recorded, project, 'project.yml'), '');
    mkdirSync(join(recorded, 'notes'));
    write(
      join(recorded, '.msg-local.json'),
      JSON.stringify({ projects: { web: { path: here }, api: { path: gone } } }),
    );
    write(join(home('b', 'name: b\n'), 'web', 'project.yml'), '');
    const broken = home('c', 'name: c\n');
    write(join(broken, 'web', 'project.yml'), '');
    write(join(broken, '.msg-local.json'), '{ "projects":');
    home('d', 'name: d\n');

    const { lines } = await msgHomes();

    /** A project with no path on this machine, beside the command that gives it one. */
    const unattached = (name: string) =>
      expect.stringMatching(new RegExp(`^    ${name}  .*msg link <path>$`));
    expect(lines.filter((line) => /^\S|^ {2}projects|^ {4}/.test(line))).toEqual([
      'a',
      '  projects',
      `    api  ${gone}  missing`,
      unattached('cli'),
      `    web  ${here}`,
      'b',
      '  projects',
      unattached('web'),
      'c',
      '  projects',
      unattached('web'),
      'd',
      '  projects  none',
    ]);
  });

  it('names the command that creates a home when there is none', async () => {
    expect(await msgHomes()).toEqual({
      code: 0,
      lines: [`no home in ${homes} — create one with msg init <name>`],
    });
  });
});
