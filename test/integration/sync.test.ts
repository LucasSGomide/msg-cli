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

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { run } from '../../src/cli';

const EMAIL = 'ada@work.example';
const DOC = 'docs/roadmap/01-first/README.md';
const WROTE = `  status  roadmap 01 not-started -> in-progress\n  wrote   ${DOC}\n`;

let root: string;
let home: string;
let project: string;
let repo: string;

beforeEach(async () => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'msg-sync-')));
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
  mkdirSync(dirname(join(project, path)), { recursive: true });
  writeFileSync(join(project, path), text);
}

/** An item whose status is behind: a person ticked one of the two boxes of its task. */
function addItem(deps = '—'): void {
  write(DOC, `# 01 — First\n\n**Depends on:** ${deps} · **Status:** not-started\n`);
  write(
    'docs/tasks/01-first/01-one.md',
    '# 01 — One\n\n**Depends on:** —\n\n## Acceptance criteria\n\n- [x] One.\n- [ ] Two.\n',
  );
}

/** Every file below `dir`, with what it holds and when it was written. */
function snapshot(dir: string): string[] {
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .sort()
    .map((name) => {
      const path = join(dir, name);
      const stat = statSync(path);
      return `${name} ${stat.isFile() ? `${stat.mtimeMs} ${readFileSync(path, 'latin1')}` : ''}`;
    });
}

describe('msg sync', () => {
  it('writes the status that the boxes of the tasks give, and then has nothing to do', async () => {
    addItem();

    expect(await msg(repo, 'sync')).toEqual({ code: 0, out: WROTE, err: '' });
    expect(readFileSync(join(project, DOC), 'utf8')).toContain('**Status:** in-progress\n');
    expect(await msg(repo, 'sync')).toEqual({
      code: 0,
      out: expect.stringMatching(/^ {2}nothing to do .*\n$/),
      err: '',
    });
  });

  it.each([
    ['is out of date', '# Old\n\n## Ready\n\n| # | Item |\n|---|---|\n| 07 | Gone |\n'],
    ['holds no table', 'Written by hand.\n'],
  ])('leaves an old table file that %s as it is, in each folder', async (_, text) => {
    addItem();
    write('docs/explorations/01-spike.md', '# 01 — Spike\n\n**Status:** done\n');
    write('docs/ditched/01-idea.md', '# 01 — Idea\n\n**Ditched:** 2026-01-01\n');
    const tables = ['roadmap', 'tasks', 'explorations', 'ditched', 'tasks/01-first'].map(
      (folder) => `docs/${folder}/README.md`,
    );
    for (const table of tables) write(table, text);

    expect(await msg(repo, 'sync')).toEqual({ code: 0, out: WROTE, err: '' });

    for (const table of tables) {
      expect(readFileSync(join(project, table), 'utf8'), table).toBe(text);
    }
  });

  it('prints no problem for an item that depends on one that does not exist', async () => {
    addItem('09');

    expect(await msg(repo, 'sync')).toEqual({ code: 0, out: WROTE, err: '' });
  });

  it.each([
    ['in a project', () => repo],
    ['outside a project', () => root],
  ])('refuses --check and names msg check, %s', async (_, cwd) => {
    addItem();
    const before = snapshot(project);

    expect(await msg(cwd(), 'sync', '--check')).toEqual({
      code: 2,
      out: '',
      err: expect.stringMatching(/^error: .*msg check.*\n$/),
    });
    expect(snapshot(project)).toEqual(before);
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
  ])('acts on the project when %s', async (_, place) => {
    addItem();
    const { cwd, args } = place();

    const result = await msg(cwd, 'sync', ...args);

    expect(result).toEqual({ code: 0, out: WROTE, err: '' });
  });

  it('commits nothing and writes nothing into the repository', async () => {
    addItem();
    git(home, 'add', '.');
    git(home, 'commit', '--quiet', '--message', 'item');
    const head = git(home, 'rev-parse', 'HEAD');
    const before = snapshot(repo);

    await msg(repo, 'sync');

    expect(git(home, 'rev-parse', 'HEAD')).toBe(head);
    expect(git(home, 'status', '--porcelain')).toContain(` M shop/${DOC}\n`);
    expect(snapshot(repo)).toEqual(before);
  });

  it.each([
    [
      'the roadmap folder is missing',
      () => rmSync(join(project, 'docs/roadmap'), { recursive: true }),
      /^error: docs\/roadmap\/ .+\n$/,
    ],
    [
      'an item has a status it does not know',
      () => {
        addItem();
        write('docs/roadmap/02-broken/README.md', '# 02 — Broken\n\n**Status:** paused\n');
      },
      /^error: 02-broken: .+\n$/,
    ],
  ])('refuses with 1 and one error line when %s', async (_, arrange, line) => {
    arrange();
    const before = snapshot(project);

    expect(await msg(repo, 'sync')).toEqual({
      code: 1,
      out: '',
      err: expect.stringMatching(line),
    });
    expect(snapshot(project)).toEqual(before);
  });

  it('refuses a repository no home records, and a --root that does not exist', async () => {
    const other = join(root, 'code', 'other');
    mkdirSync(other);
    git(other, 'init', '--quiet');
    const gone = join(root, 'gone');

    expect(await msg(other, 'sync')).toEqual({
      code: 1,
      out: '',
      err: `error: ${other} is not registered in a home — cd into a home and run msg link ${other}\n`,
    });
    expect(await msg(repo, 'sync', '--root', gone)).toEqual({
      code: 1,
      out: '',
      err: `error: ${gone} does not exist — pass --root an existing folder\n`,
    });
  });
});
