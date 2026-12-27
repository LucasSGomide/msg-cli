import { execFileSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { run } from '../../src/cli';

let root: string;
let work: string;
let web: string;
let repo: string;

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'msg-where-')));
  vi.stubEnv('HOME', join(root, 'user'));
  vi.stubEnv('MSG_HOMES', join(root, 'homes'));
  vi.stubEnv('GIT_CONFIG_GLOBAL', join(root, 'gitconfig'));
  vi.stubEnv('GIT_CONFIG_NOSYSTEM', '1');
  repo = folder('code', 'web');
  git(repo, 'init', '--quiet');
  work = home('work', { web: repo });
  web = join(work, 'web');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

function folder(...parts: string[]): string {
  const dir = join(root, ...parts);
  mkdirSync(dir, { recursive: true });
  return dir;
}

/** A home that records each project at its path, with a project folder for each. */
function home(name: string, recorded: Record<string, string>): string {
  const dir = folder('homes', name);
  git(dir, 'init', '--quiet');
  writeFileSync(join(dir, 'home.yml'), `name: ${name}\n`);
  for (const project of Object.keys(recorded)) {
    writeFileSync(join(folder('homes', name, project), 'project.yml'), '');
  }
  const projects = Object.fromEntries(
    Object.entries(recorded).map(([project, path]) => [project, { path }]),
  );
  writeFileSync(join(dir, '.msg-local.json'), JSON.stringify({ projects }));
  return dir;
}

function git(cwd: string, ...args: string[]): void {
  execFileSync('git', args, { cwd });
}

async function where(
  cwd: string,
  ...args: string[]
): Promise<{ code: number; out: string; err: string }> {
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
  const code = await run(['where', ...args]);
  return { code, out, err };
}

const found = (dir: string) => ({ code: 0, out: `${dir}\n`, err: '' });
const refused = (message: string) => ({ code: 1, out: '', err: `error: ${message}\n` });

describe('msg where, in a home', () => {
  it.each(['.', 'docs/roadmap'])('prints the project folder from %s in it', async (inside) => {
    expect(await where(folder('homes', 'work', 'web', inside))).toEqual(found(web));
  });

  it.each(['.', 'notes'])('refuses %s, which is in no project', async (inside) => {
    const start = folder('homes', 'work', inside);

    expect(await where(start)).toEqual(
      refused(
        `${start} is not inside a project of the home ${work} — cd into one of its project folders, start a project with msg new <path>, or register a repository with msg link <path>`,
      ),
    );
  });
});

describe('msg where, in a repository', () => {
  it.each(['.', 'src/core'])('prints the project that records it from %s', async (inside) => {
    expect(await where(folder('code', 'web', inside))).toEqual(found(web));
  });

  it('finds the project when the start or the recorded path is a symbolic link', async () => {
    const link = join(root, 'link');
    symlinkSync(repo, link);
    expect(await where(link)).toEqual(found(web));

    home('work', { web: link });
    expect(await where(repo)).toEqual(found(web));
  });

  it('prints the same project in a linked worktree', async () => {
    const worktree = join(root, 'code', 'web-fix');
    const identity = ['-c', 'user.name=Ada', '-c', 'user.email=ada@work.example'];
    git(repo, ...identity, 'commit', '--quiet', '--allow-empty', '--message', 'first');
    git(repo, 'worktree', 'add', '--quiet', worktree);

    expect(await where(worktree)).toEqual(found(web));
  });

  it('finds a repository whose git folder is not named .git', async () => {
    const separate = folder('code', 'separate');
    git(separate, 'init', '--quiet', '--separate-git-dir', join(root, 'store'));
    const personal = home('personal', { separate });

    expect(await where(folder('code', 'separate', 'src'))).toEqual(
      found(join(personal, 'separate')),
    );
  });

  it('refuses a folder in no repository', async () => {
    const start = folder('code');

    expect(await where(start)).toEqual(
      refused(
        `${start} is not in a git repository — cd into a registered repository, or into a project folder of a home`,
      ),
    );
  });

  it('refuses a repository no home records', async () => {
    const other = folder('code', 'other');
    git(other, 'init', '--quiet');

    expect(await where(other)).toEqual(
      refused(`${other} is not registered in a home — cd into a home and run msg link ${other}`),
    );
  });

  it('refuses a repository two homes record and names both', async () => {
    home('personal', { site: repo });

    expect(await where(repo)).toEqual(
      refused(
        `${repo} is registered in two homes, as personal/site and work/web — remove it from the .msg-local.json of one`,
      ),
    );
  });

  it('ignores a recorded path that no longer exists', async () => {
    home('personal', { gone: join(root, 'code', 'gone') });

    expect(await where(repo)).toEqual(found(web));
  });

  it('refuses a recorded project whose folder holds no project.yml', async () => {
    unlinkSync(join(web, 'project.yml'));

    expect(await where(repo)).toEqual(
      refused(
        `${web} holds no project.yml — restore the folder, or remove web from ${work}/.msg-local.json`,
      ),
    );
  });
});

describe('msg where --root', () => {
  it('answers for the given folder, resolved against the working folder', async () => {
    expect(await where(folder('code'), '--root', 'web')).toEqual(found(web));
  });

  it('refuses a folder that does not exist', async () => {
    const gone = join(root, 'gone');

    expect(await where(repo, '--root', gone)).toEqual(
      refused(`${gone} does not exist — pass --root an existing folder`),
    );
  });
});
