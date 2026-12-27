import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { run } from '../../src/cli';
import { recordProject } from '../../src/core/projects';

const EMAIL = 'ada@work.example';
const NOTHING = { code: 0, out: 'nothing half done in shop\n', err: '' };
const HALF = 'docs/tasks/01-first/01-half.md  3/5\n';

let root: string;
let home: string;
let project: string;
let repo: string;

beforeEach(async () => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'msg-status-')));
  vi.stubEnv('HOME', join(root, 'user'));
  vi.stubEnv('MSG_HOMES', join(root, 'homes'));
  vi.stubEnv('GIT_CONFIG_GLOBAL', join(root, 'gitconfig'));
  vi.stubEnv('GIT_CONFIG_NOSYSTEM', '1');

  repo = join(root, 'code', 'shop');
  mkdirSync(join(repo, 'src'), { recursive: true });
  git(repo, 'init', '--quiet');
  git(repo, 'config', 'user.name', 'Ada');
  git(repo, 'config', 'user.email', EMAIL);
  git(repo, 'commit', '--quiet', '--allow-empty', '--message', 'first');

  home = join(root, 'homes', 'work');
  project = join(home, 'shop');
  await msg(root, 'init', 'work', '--git-name', 'Ada', '--git-email', EMAIL, '-y');
  await msg(home, 'link', repo, '-y');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8' });
}

async function msg(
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
  const code = await run(args);
  return { code, out, err };
}

function write(path: string, text: string): void {
  const file = join(project, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}

function addItem(slug: string, status = 'not-started'): void {
  const number = slug.slice(0, 2);
  write(
    `docs/roadmap/${slug}/README.md`,
    `# ${number} — Item\n\n**Depends on:** — · **Estimate:** 3 · **Status:** ${status}\n`,
  );
}

function boxes(ticked: number, open: number): string {
  return `${'- [x] done\n'.repeat(ticked)}${'- [ ] to do\n'.repeat(open)}`;
}

function addTask(path: string, ticked: number, open: number, above = ''): void {
  const number = path.slice(path.lastIndexOf('/') + 1).slice(0, 2);
  write(
    `docs/tasks/${path}`,
    `# ${number} — Task\n\n**Scope:** back-end\n\n${above}## Acceptance criteria\n\n${boxes(ticked, open)}`,
  );
}

function addHalfDoneTask(): void {
  addItem('01-first');
  addTask('01-first/01-half.md', 3, 2);
}

describe('msg status', () => {
  it('lists a task file with some of its boxes ticked, with the count', async () => {
    addHalfDoneTask();

    expect(await msg(repo, 'status')).toEqual({ code: 0, out: HALF, err: '' });
  });

  it('leaves out a task that is not started and one that is done', async () => {
    addHalfDoneTask();
    addTask('01-first/02-untouched.md', 0, 2);
    addTask('01-first/03-finished.md', 2, 0);

    expect((await msg(repo, 'status')).out).toBe(HALF);
  });

  it('does not count a box above the acceptance criteria', async () => {
    addItem('01-first');
    addTask('01-first/01-half.md', 3, 2, boxes(1, 1));

    expect((await msg(repo, 'status')).out).toBe(HALF);
  });

  it("lists a script's open steps after the task files of its folder", async () => {
    addHalfDoneTask();
    write('docs/tasks/01-first/test-script.md', boxes(1, 2));
    addItem('02-second');
    addTask('02-second/01-half.md', 1, 1);
    write('docs/tasks/02-second/test-script.md', boxes(2, 0));

    expect((await msg(repo, 'status')).out).toBe(
      `${HALF}docs/tasks/01-first/test-script.md  2 open\ndocs/tasks/02-second/01-half.md  1/2\n`,
    );
  });

  it('names the project when nothing is half done, also with no tasks folder', async () => {
    expect(await msg(repo, 'status')).toEqual(NOTHING);

    rmSync(join(project, 'docs/tasks'), { recursive: true, force: true });

    expect(await msg(repo, 'status')).toEqual(NOTHING);
  });

  it.each([
    [
      'run in a linked worktree',
      () => {
        const worktree = join(root, 'code', 'shop-fix');
        git(repo, 'worktree', 'add', '--quiet', worktree);
        return { cwd: worktree, args: [] };
      },
    ],
    ['run inside the project folder', () => ({ cwd: join(project, 'docs'), args: [] })],
    ['given --root', () => ({ cwd: root, args: ['--root', join(repo, 'src')] })],
  ])('lists the same lines when %s', async (_, place) => {
    addHalfDoneTask();
    const { cwd, args } = place();

    expect(await msg(cwd, 'status', ...args)).toEqual({ code: 0, out: HALF, err: '' });
  });

  it('refuses a repository no home records', async () => {
    const other = join(root, 'code', 'other');
    mkdirSync(other);
    git(other, 'init', '--quiet');

    expect(await msg(other, 'status')).toEqual({
      code: 1,
      out: '',
      err: `error: ${other} is not registered in a home — cd into a home and run msg link ${other}\n`,
    });
  });

  it('says why it cannot read the docs, and still returns 0', async () => {
    addItem('01-first', 'paused');

    expect(await msg(repo, 'status')).toEqual({
      code: 0,
      out: "cannot read the docs — 01-first: status 'paused' not one of not-started, in-progress, parked, done\n",
      err: '',
    });
  });
});

describe('msg status --quiet', () => {
  const SILENT = { code: 0, out: '', err: '' };

  it('prints exactly the lines the plain command prints', async () => {
    addHalfDoneTask();
    const plain = await msg(repo, 'status');

    expect(plain.out).toBe(HALF);
    expect(await msg(repo, 'status', '--quiet')).toEqual(plain);
  });

  it('prints nothing when nothing is half done', async () => {
    expect(await msg(repo, 'status', '--quiet')).toEqual(SILENT);
  });

  function unregistered(): string {
    const other = join(root, 'code', 'other');
    mkdirSync(other);
    git(other, 'init', '--quiet');
    return other;
  }

  it.each([
    ['a repository no home has registered', () => ({ cwd: unregistered(), args: [] })],
    [
      'a repository registered in two homes',
      async () => {
        await msg(root, 'init', 'play', '--git-name', 'Ada', '--git-email', EMAIL, '-y');
        recordProject(join(root, 'homes', 'play'), 'shop', repo);
        return { cwd: repo, args: [] };
      },
    ],
    ['a folder in no git repository', () => ({ cwd: root, args: [] })],
    ['a --root that does not exist', () => ({ cwd: repo, args: ['--root', join(root, 'gone')] })],
  ])('prints nothing and succeeds for %s', async (_, place) => {
    const { cwd, args } = await place();

    expect(await msg(cwd, 'status', '--quiet', ...args)).toEqual(SILENT);
  });

  it('refuses --all', async () => {
    expect(await msg(repo, 'status', '--quiet', '--all')).toEqual({
      code: 2,
      out: '',
      err: expect.stringMatching(/^error: .*\n$/),
    });
  });
});

describe('msg status --all', () => {
  async function addProject(name: string, homeName = 'work'): Promise<string> {
    const folder = join(root, 'code', name);
    mkdirSync(folder);
    git(folder, 'init', '--quiet');
    git(folder, 'config', 'user.name', 'Ada');
    git(folder, 'config', 'user.email', EMAIL);
    git(folder, 'commit', '--quiet', '--allow-empty', '--message', 'first');
    await msg(join(root, 'homes', homeName), 'link', folder, '-y');
    return folder;
  }

  it('heads each project of each home, homes first and then projects by name', async () => {
    await msg(root, 'init', 'play', '--git-name', 'Ada', '--git-email', EMAIL, '-y');
    await addProject('blog', 'play');
    await addProject('api');

    const { code, out } = await msg(root, 'status', '--all');

    expect(code).toBe(0);
    expect(out.split('\n').filter((line) => /^\S/.test(line))).toEqual([
      'play/blog',
      'work/api',
      'work/shop',
    ]);
  });

  it('indents the lines of a project under its heading by two spaces', async () => {
    addHalfDoneTask();
    write('docs/tasks/01-first/test-script.md', boxes(1, 2));

    expect((await msg(root, 'status', '--all')).out).toBe(
      `work/shop\n  ${HALF}  docs/tasks/01-first/test-script.md  2 open\n`,
    );
  });

  it('says so under a project with nothing half done', async () => {
    expect((await msg(root, 'status', '--all')).out).toBe('work/shop\n  nothing half done\n');
  });

  it('lists a project whose repository folder was deleted', async () => {
    addHalfDoneTask();
    rmSync(repo, { recursive: true, force: true });

    expect((await msg(root, 'status', '--all')).out).toBe(`work/shop\n  ${HALF}`);
  });

  it('prints the same from any folder, also with a --root that does not exist', async () => {
    addHalfDoneTask();
    const inside = await msg(home, 'status', '--all');

    expect(inside).toEqual({ code: 0, out: `work/shop\n  ${HALF}`, err: '' });
    expect(await msg(root, 'status', '--all')).toEqual(inside);
    expect(await msg(root, 'status', '--all', '--root', join(root, 'gone'))).toEqual(inside);
  });

  it('names the homes folder, new and link when there is no project', async () => {
    rmSync(project, { recursive: true, force: true });

    expect(await msg(root, 'status', '--all')).toEqual({
      code: 0,
      out: `no project in ${join(root, 'homes')} — start one with msg new <path>, or register a repository with msg link <path>\n`,
      err: '',
    });
  });

  it('lists the projects after one whose docs it cannot read', async () => {
    addItem('01-first', 'paused');
    await addProject('zoo');

    expect(await msg(root, 'status', '--all')).toEqual({
      code: 0,
      out: "work/shop\n  cannot read the docs — 01-first: status 'paused' not one of not-started, in-progress, parked, done\nwork/zoo\n  nothing half done\n",
      err: '',
    });
  });
});
