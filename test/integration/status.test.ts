import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { run } from '../../src/cli';
import { recordProject } from '../../src/core/projects';
import { newState, writeState } from '../../src/core/state';

const EMAIL = 'ada@work.example';
const NOW = '2026-12-27T12:00:00.000Z';
const NOTHING = { code: 0, out: 'nothing open in shop\n', err: '' };
const HALF = 'docs/tasks/01-first/01-half.md  3/5\n';
const TITLE = 'Share a list by link';
/** The item `msg item new` opens in a project that holds none. */
const SLUG = '01-share-a-list-by-link';
const OPEN = `01 — ${TITLE}  ·  idea  ·  /msg:idea 01\n`;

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
  vi.stubEnv('MSG_NOW', NOW);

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

/** An item written by hand: msg keeps no state for it. */
function addItem(slug: string, status = 'not-started'): void {
  const number = slug.slice(0, 2);
  write(
    `docs/roadmap/${slug}/README.md`,
    `# ${number} — Item\n\n**Depends on:** — · **Status:** ${status}\n`,
  );
}

/** Opens an item the way a session does, so that msg keeps its state. */
async function openItem(title = TITLE): Promise<void> {
  expect(await msg(repo, 'item', 'new', title)).toMatchObject({ code: 0, err: '' });
}

function boxes(ticked: number, open: number): string {
  return `${'- [x] done\n'.repeat(ticked)}${'- [ ] to do\n'.repeat(open)}`;
}

function addTask(path: string, ticked: number, open: number, above = ''): void {
  const number = path.slice(path.lastIndexOf('/') + 1).slice(0, 2);
  write(
    `docs/tasks/${path}`,
    `# ${number} — Task\n\n**Tier:** standard\n\n${above}## Acceptance criteria\n\n${boxes(ticked, open)}`,
  );
}

function addHalfDoneTask(): void {
  addItem('01-first');
  addTask('01-first/01-half.md', 3, 2);
}

describe('msg status', () => {
  it('lists an open item with the step that is due and the command that does it', async () => {
    await openItem();

    expect(await msg(repo, 'status')).toEqual({ code: 0, out: OPEN, err: '' });
  });

  it('lists an open item once, whatever its tasks say', async () => {
    await openItem();
    addTask(`${SLUG}/01-half.md`, 3, 2);

    expect((await msg(repo, 'status')).out).toBe(OPEN);
  });

  it('leaves out an item whose every step is recorded', async () => {
    await openItem();
    const done = { done: NOW };
    writeState(join(project, 'docs/roadmap', SLUG), {
      ...newState('01', 'feature', NOW),
      steps: {
        idea: done,
        design: { ...done, none: 'it has no screen' },
        item: done,
        tasks: done,
        review: { ...done, summary: 'no gap' },
        build: done,
      },
    });

    expect(await msg(repo, 'status')).toEqual(NOTHING);
  });

  it('lists an item msg keeps no state for by its half-ticked task, with the count', async () => {
    addHalfDoneTask();

    expect(await msg(repo, 'status')).toEqual({ code: 0, out: HALF, err: '' });
  });

  it('lists the items that are built and wait to ship on one last line, after those that need work', async () => {
    const done = { done: NOW };
    for (const [number, title] of [
      ['01', 'First'],
      ['02', 'Second'],
    ] as const) {
      await openItem(title);
      writeState(join(project, `docs/roadmap/${number}-${title.toLowerCase()}`), {
        ...newState(number, 'feature', NOW),
        steps: { build: done },
        build: {
          branch: `feat/${number}`,
          base: git(repo, 'rev-parse', 'HEAD').trim(),
          started: NOW,
          tasks: { '01': { status: 'accepted', attempts: [] } },
          ...done,
        },
      });
    }
    const waiting = 'built, waits to ship  ·  01 — First, 02 — Second  ·  msg ship <NN>\n';
    expect((await msg(repo, 'next')).out).toBe(waiting);

    await openItem();

    const line = `03 — ${TITLE}  ·  idea  ·  /msg:idea 03\n`;
    expect((await msg(repo, 'status')).out).toBe(`${line}${waiting}`);
    expect((await msg(repo, 'context')).out).toContain(`Run /msg:idea 03.\n- ${waiting}`);
    // What needs work is all that is asked for.
    expect(JSON.parse((await msg(repo, 'next', '--json')).out)).toMatchObject({ item: '03' });
    const all = JSON.parse((await msg(repo, 'status', '--json')).out) as { item: string }[];
    expect(all.map(({ item }) => item)).toEqual(['03', '01', '02']);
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

  it('lists the items by number, and nothing for a test-script.md', async () => {
    addHalfDoneTask();
    write('docs/tasks/01-first/test-script.md', boxes(1, 2));
    await openItem();
    addItem('03-third');
    addTask('03-third/01-half.md', 1, 1);

    expect((await msg(repo, 'status')).out).toBe(
      `${HALF}02 — ${TITLE}  ·  idea  ·  /msg:idea 02\ndocs/tasks/03-third/01-half.md  1/2\n`,
    );
  });

  it('names the project when nothing is open, also with no tasks folder', async () => {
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

  it.each([
    [
      'an item with a status the engine does not know',
      () => addItem('01-first', 'paused'),
      '01-first',
    ],
    [
      'a state that is not JSON',
      async () => {
        await openItem();
        write(`docs/roadmap/${SLUG}/state.json`, '{ "version":');
      },
      'state.json',
    ],
  ])('says in one line that it cannot read %s, and still returns 0', async (_, arrange, named) => {
    await arrange();

    const result = await msg(repo, 'status');

    expect(result).toMatchObject({ code: 0, err: '' });
    expect(result.out.split('\n')).toEqual([expect.stringContaining(named), '']);
    expect(result.out).not.toMatch(/^error: /);
  });
});

describe('msg status --quiet', () => {
  const SILENT = { code: 0, out: '', err: '' };

  it('prints exactly the lines the plain command prints', async () => {
    addHalfDoneTask();
    await openItem();
    const plain = await msg(repo, 'status');

    expect(plain.out).toBe(`${HALF}02 — ${TITLE}  ·  idea  ·  /msg:idea 02\n`);
    expect(await msg(repo, 'status', '--quiet')).toEqual(plain);
  });

  it('prints nothing when nothing is open', async () => {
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

describe('msg status --json', () => {
  const next = async (item: string) =>
    JSON.parse((await msg(repo, 'next', item, '--json')).out) as unknown;

  it('prints each open item as msg next --json prints it, in one array', async () => {
    await openItem();
    await openItem('Second');
    addItem('03-third');
    addTask('03-third/01-half.md', 1, 1);

    const result = await msg(repo, 'status', '--json');

    expect(result).toMatchObject({ code: 0, err: '' });
    expect(JSON.parse(result.out)).toEqual([await next('01'), await next('02')]);
  });

  it('prints an empty array when nothing is open', async () => {
    const result = await msg(repo, 'status', '--json');

    expect(result).toMatchObject({ code: 0, err: '' });
    expect(JSON.parse(result.out)).toEqual([]);
  });

  it('refuses with one error line when it cannot read the state of an item', async () => {
    await openItem();
    write(`docs/roadmap/${SLUG}/state.json`, '{ "version":');

    expect(await msg(repo, 'status', '--json')).toEqual({
      code: 1,
      out: '',
      err: expect.stringMatching(/^error: .*state\.json.*\n$/),
    });
  });

  it.each(['--all', '--quiet'])('returns 2 with %s', async (flag) => {
    await openItem();

    expect(await msg(repo, 'status', '--json', flag)).toEqual({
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
    await openItem();

    expect((await msg(root, 'status', '--all')).out).toBe(
      `work/shop\n  ${HALF}  02 — ${TITLE}  ·  idea  ·  /msg:idea 02\n`,
    );
  });

  it('says so under a project with nothing open', async () => {
    expect((await msg(root, 'status', '--all')).out).toBe('work/shop\n  nothing open\n');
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

    const { code, out, err } = await msg(root, 'status', '--all');

    expect({ code, err }).toEqual({ code: 0, err: '' });
    expect(out.split('\n')).toEqual([
      'work/shop',
      expect.stringMatching(/^ {2}\S.*01-first/),
      'work/zoo',
      '  nothing open',
      '',
    ]);
  });
});
