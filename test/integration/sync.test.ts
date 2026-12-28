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
const ITEM = '# 01 — First\n\n**Depends on:** — · **Estimate:** 3 · **Status:** not-started\n';
const WROTE = '  wrote   docs/roadmap/README.md\n';
const STALE = '  stale   docs/roadmap/README.md\n';
const UP_TO_DATE = { code: 0, out: '  roadmap tables are up to date\n', err: '' };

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

function addItem(): void {
  const doc = join(project, 'docs/roadmap/01-first/README.md');
  mkdirSync(dirname(doc), { recursive: true });
  writeFileSync(doc, ITEM);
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
  it('rewrites the roadmap table, and then has nothing to do', async () => {
    await msg(repo, 'sync');
    addItem();

    expect(await msg(repo, 'sync')).toEqual({ code: 0, out: WROTE, err: '' });
    expect(readFileSync(join(project, 'docs/roadmap/README.md'), 'utf8')).toContain('First');
    expect(await msg(repo, 'sync')).toEqual({
      code: 0,
      out: '  nothing to do — every table already matches the docs\n',
      err: '',
    });
  });

  it('reports a stale table with --check and changes nothing', async () => {
    await msg(repo, 'sync');
    expect(await msg(repo, 'sync', '--check')).toEqual(UP_TO_DATE);

    addItem();
    const before = snapshot(project);

    expect(await msg(repo, 'sync', '--check')).toEqual({
      code: 1,
      out: STALE,
      err: '\n1 file(s) stale, 0 problem(s). Run `msg sync`.\n',
    });
    expect(snapshot(project)).toEqual(before);
  });

  it('passes --check on a project link just created', async () => {
    expect(await msg(repo, 'sync', '--check')).toEqual(UP_TO_DATE);
  });

  it('reports a standards doc that does not exist', async () => {
    rmSync(join(project, 'docs/naming.md'));

    const result = await msg(repo, 'sync');

    expect(result.code).toBe(1);
    expect(result.out).toContain(
      '  problem project.yml standards.naming -> docs/naming.md points at nothing\n',
    );
  });

  it('reports a rule doc that an older manifest names under areas', async () => {
    const manifest = join(project, 'project.yml');
    writeFileSync(manifest, `${readFileSync(manifest, 'utf8')}\nareas:\n  Auth: docs/auth.md\n`);

    const result = await msg(repo, 'sync', '--check');

    expect(result.code).toBe(1);
    expect(result.out).toBe('  problem project.yml areas.Auth -> docs/auth.md points at nothing\n');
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

    expect(result.code).toBe(0);
    expect(result.out).toContain(WROTE);
  });

  it('commits nothing and writes nothing into the repository', async () => {
    addItem();
    git(home, 'add', '.');
    git(home, 'commit', '--quiet', '--message', 'item');
    const head = git(home, 'rev-parse', 'HEAD');
    const before = snapshot(repo);

    await msg(repo, 'sync');

    expect(git(home, 'rev-parse', 'HEAD')).toBe(head);
    expect(git(home, 'status', '--porcelain')).toContain(' M shop/docs/roadmap/README.md\n');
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
        const doc = join(project, 'docs/roadmap/01-first/README.md');
        writeFileSync(doc, readFileSync(doc, 'utf8').replace('not-started', 'paused'));
      },
      /^error: 01-first: .+\n$/,
    ],
  ])('refuses with 1 and one error line when %s', async (_, arrange, line) => {
    arrange();
    const before = snapshot(project);

    for (const args of [[], ['--check']]) {
      expect(await msg(repo, 'sync', ...args)).toEqual({
        code: 1,
        out: '',
        err: expect.stringMatching(line),
      });
    }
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
