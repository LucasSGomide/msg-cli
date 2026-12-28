import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { run } from '../../src/cli';
import { designLine, readItem, sectionOf } from '../../src/core/item';
import { renderStandards, STANDARDS, stubStandards } from '../../src/core/standards';
import { readState } from '../../src/core/state';
import { readVersion } from '../../src/version';

const EMAIL = 'ada@work.example';
const HOME_YML = `name: work\n\ngit:\n  name: Ada\n  email: ${EMAIL}\n`;
const ADA = `Ada|${EMAIL}|Ada|${EMAIL}`;
const CREATED = [
  'project.yml',
  'docs/naming.md',
  'docs/architecture.md',
  'docs/stack.md',
  'docs/design.md',
  'docs/roadmap/README.md',
  'docs/tasks/README.md',
];
const NOW = '2026-12-27T12:00:00.000Z';
/** The item an opinionated start opens, in the project folder. */
const ITEM = 'docs/roadmap/01-build-the-working-repository';
const SEEDED = [`${ITEM}/README.md`, `${ITEM}/state.json`];

let root: string;
let work: string;
let fresh: string;

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'msg-new-')));
  vi.stubEnv('HOME', join(root, 'user'));
  vi.stubEnv('MSG_HOMES', join(root, 'homes'));
  vi.stubEnv('GIT_CONFIG_GLOBAL', join(root, 'gitconfig'));
  vi.stubEnv('GIT_CONFIG_NOSYSTEM', '1');
  vi.stubEnv('MSG_NOW', NOW);
  // Who commits on this machine is not who the home commits as, and git starts on no `main` here.
  write(
    join(root, 'gitconfig'),
    '[user]\n\tname = Machine\n\temail = machine@me.example\n[init]\n\tdefaultBranch = other\n',
  );
  work = repository('homes/work', { 'home.yml': HOME_YML, '.gitignore': '.msg-local.json\n' });
  fresh = join(root, 'code', 'fresh');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

function write(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
}

function emptyRepository(path: string, files: Record<string, string> = {}): string {
  const dir = join(root, path);
  mkdirSync(dir, { recursive: true });
  git(dir, 'init', '--quiet', '--initial-branch=trunk');
  git(dir, 'config', 'user.name', 'Local');
  git(dir, 'config', 'user.email', EMAIL);
  for (const [file, content] of Object.entries(files)) write(join(dir, file), content);
  return dir;
}

function repository(path: string, files: Record<string, string> = {}): string {
  const dir = emptyRepository(path, files);
  git(dir, 'add', '.');
  git(dir, 'commit', '--quiet', '--allow-empty', '--message', 'first');
  return dir;
}

/** Every file below `dir`, with what it holds and when it was written. */
function snapshot(dir: string): string[] {
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .map((name) => join(dir, name))
    .sort()
    .map((path) => {
      const stat = statSync(path);
      return `${path} ${stat.isFile() ? `${stat.mtimeMs} ${readFileSync(path, 'latin1')}` : ''}`;
    });
}

async function msg(
  cwd: string,
  ...args: string[]
): Promise<{ code: number; out: string[]; err: string }> {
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

const start = (...args: string[]) => msg(work, 'new', ...args, '-y');

const read = (file: string) => readFileSync(file, 'utf8');

/** The `project:` block of a project's manifest, and what stands above it. */
function manifest(project = 'fresh'): { head: string; project: string[] } {
  const text = read(join(work, project, 'project.yml'));
  const [head, block] = text.slice(text.indexOf('msg_version')).split('\nproject:\n');
  // The block ends at the first blank line. The `build` block follows it.
  return { head: head!, project: block!.split('\n\n')[0]!.split('\n') };
}

const standards = (project = 'fresh') =>
  Object.fromEntries(
    STANDARDS.map((name) => [name, read(join(work, project, 'docs', `${name}.md`))]),
  );

describe('msg new', () => {
  it('creates the folder, the repository and its first commit, then the project', async () => {
    vi.stubEnv('GIT_COMMITTER_EMAIL', 'other@me.example');
    const deep = join(root, 'code', 'not', 'there', 'fresh');

    const started = await start('../../code/not/there/fresh');

    expect(started).toEqual({
      code: 0,
      out: [
        `repository ${deep}`,
        `created ${deep}`,
        `initialised git in ${deep}`,
        `committed chore: start fresh in ${deep}`,
        'target main',
        'start opinionated',
        'parts both',
        'sign-in yes',
        'database neon',
        'region us-east-1',
        'stages dev, production',
        `created project ${work}/fresh`,
        ...[...CREATED, ...SEEDED].map((file) => `created ${file}`),
        `recorded ${deep} in .msg-local.json`,
        'committed chore: add project fresh',
        'item 01',
        ...(await msg(deep, 'next', '01')).out,
        `next: cd ${deep} && msg status`,
      ],
      err: '',
    });

    expect(readdirSync(deep)).toEqual(['.git']);
    expect(git(deep, 'symbolic-ref', '--short', 'HEAD')).toBe('main');
    expect(git(deep, 'config', '--local', 'user.name')).toBe('Ada');
    expect(git(deep, 'config', '--local', 'user.email')).toBe(EMAIL);
    expect(git(deep, 'log', '--format=%s|%an|%ae|%cn|%ce')).toBe(`chore: start fresh|${ADA}`);
    expect(git(deep, 'show', '--format=', '--name-only', 'HEAD')).toBe('');
    expect(git(deep, 'status', '--porcelain')).toBe('');

    expect(git(work, 'log', '-1', '--format=%s|%an|%ae|%cn|%ce')).toBe(
      `chore: add project fresh|${ADA}`,
    );
    expect(git(work, 'show', '--format=', '--name-only', 'HEAD').split('\n').sort()).toEqual(
      [...CREATED, ...SEEDED].map((file) => `fresh/${file}`).sort(),
    );
    expect(git(work, 'status', '--porcelain')).toBe('');
    expect((await msg(deep, 'where')).out).toEqual([join(work, 'fresh')]);
    expect((await msg(deep, 'sync', '--check')).code).toBe(0);
    expect((await msg(deep, 'check')).code).toBe(0);
  });

  it('starts the repository in a folder that is empty', async () => {
    mkdirSync(fresh, { recursive: true });

    const { code, out } = await start(fresh);

    expect(code).toBe(0);
    expect(out.slice(0, 3)).toEqual([
      `repository ${fresh}`,
      `initialised git in ${fresh}`,
      `committed chore: start fresh in ${fresh}`,
    ]);
    expect(git(fresh, 'log', '--format=%s|%an|%ae|%cn|%ce')).toBe(`chore: start fresh|${ADA}`);
  });

  it('takes a repository with no commit as it is, and commits nothing of it', async () => {
    emptyRepository('code/fresh', { 'README.md': 'mine\n' });
    git(fresh, 'add', 'README.md');

    const { code, out } = await start(fresh);

    expect(code).toBe(0);
    expect(out.slice(0, 3)).toEqual([
      `repository ${fresh}`,
      `committed chore: start fresh in ${fresh}`,
      'target trunk',
    ]);
    expect(manifest().head).toContain('\ntarget: trunk\n');
    expect(git(fresh, 'config', '--local', 'user.name')).toBe('Local');
    expect(git(fresh, 'log', '--format=%s|%an|%ae|%cn|%ce')).toBe(`chore: start fresh|${ADA}`);
    expect(git(fresh, 'show', '--format=', '--name-only', 'HEAD')).toBe('');
    expect(git(fresh, 'status', '--porcelain')).toBe('A  README.md');
    expect(read(join(fresh, 'README.md'))).toBe('mine\n');
  });

  it('starts a repository of its own in an empty folder inside another repository', async () => {
    const inner = join(repository('code/shop'), 'packages', 'api');
    mkdirSync(inner, { recursive: true });

    expect((await start(inner)).code).toBe(0);

    expect(git(inner, 'rev-parse', '--show-toplevel')).toBe(inner);
  });

  it.each([
    [['--name', 'store-2'], 'store-2'],
    [[], 'my-app-js'],
  ])('names the project of My_App.js with %j %s', async (args, name) => {
    expect((await start(join(root, 'code', 'My_App.js'), ...args)).code).toBe(0);

    expect(existsSync(join(work, name, 'project.yml'))).toBe(true);
    expect(git(join(root, 'code', 'My_App.js'), 'log', '--format=%s')).toBe(`chore: start ${name}`);
  });
});

describe('msg new, the start', () => {
  it('is opinionated by default: msg renders the four standards docs for what was chosen', async () => {
    expect((await start(fresh)).code).toBe(0);

    expect(manifest()).toEqual({
      head: [
        `msg_version: ${readVersion()}`,
        'target: main',
        '',
        'structure:',
        '  roadmap: docs/roadmap/',
        '  tasks: docs/tasks/',
        '',
        'standards:',
        '  naming: docs/naming.md',
        '  architecture: docs/architecture.md',
        '  stack: docs/stack.md',
        '  design: docs/design.md',
        '',
      ].join('\n'),
      project: [
        '  start: opinionated',
        '  parts: both',
        '  auth: yes',
        '  database: neon',
        '  region: us-east-1',
        '  stages: dev, production',
      ],
    });
    expect(standards()).toEqual(
      renderStandards({
        parts: 'both',
        auth: true,
        database: 'neon',
        app: 'fresh',
        region: 'us-east-1',
        stages: ['dev', 'production'],
      }),
    );
  });

  it('renders the docs for the choices the flags make', async () => {
    const { code, out } = await start(
      fresh,
      ...['--name', 'store', '--parts', 'api', '--no-auth', '--database', 'dynamodb'],
      ...['--region', 'eu-west-1', '--stages', 'dev, staging,production'],
    );

    expect(code).toBe(0);
    expect(out).toEqual(
      expect.arrayContaining([
        'start opinionated',
        'parts api',
        'sign-in no',
        'database dynamodb',
        'region eu-west-1',
        'stages dev, staging, production',
      ]),
    );
    expect(manifest('store').project).toEqual([
      '  start: opinionated',
      '  parts: api',
      '  auth: no',
      '  database: dynamodb',
      '  region: eu-west-1',
      '  stages: dev, staging, production',
    ]);
    expect(standards('store')).toEqual(
      renderStandards({
        parts: 'api',
        auth: false,
        database: 'dynamodb',
        app: 'store',
        region: 'eu-west-1',
        stages: ['dev', 'staging', 'production'],
      }),
    );
  });

  it('writes the four empty docs for an empty start, and no region or stages', async () => {
    const { code, out } = await start(fresh, '--start', 'empty', '--auth');

    expect(code).toBe(0);
    expect(out.filter((line) => /^(region|stages) /.test(line))).toEqual([]);
    expect(manifest().project).toEqual([
      '  start: empty',
      '  parts: both',
      '  auth: yes',
      '  database: neon',
    ]);
    expect(standards()).toEqual(stubStandards());
  });

  it('gives a web project no database', async () => {
    const { code, out } = await start(fresh, '--parts', 'web');

    expect(code).toBe(0);
    expect(out).toContain('database none');
    expect(manifest().project.slice(1, 4)).toEqual([
      '  parts: web',
      '  auth: yes',
      '  database: none',
    ]);
  });
});

describe('msg new, the first item', () => {
  it('opens item 01 for an opinionated start, written and waiting for its tasks', async () => {
    expect((await start(fresh)).code).toBe(0);

    const state = readState(join(work, 'fresh', ITEM))!;
    expect(state).toEqual({
      version: 1,
      item: '01',
      kind: 'setup',
      opened: NOW,
      steps: {
        idea: { done: NOW },
        design: { done: NOW, none: expect.stringMatching(/\S/) },
        item: { done: NOW },
      },
    });
    const doc = readItem(join(work, 'fresh', ITEM, 'README.md'));
    expect(sectionOf(doc, 'Design')!.lines.filter((line) => line !== '')).toEqual([
      designLine(state.steps.design!),
    ]);
    expect(await msg(fresh, 'next', '01')).toMatchObject({
      code: 0,
      out: [
        '01 — Build the working repository',
        expect.stringMatching(/^step +tasks /),
        expect.stringMatching(/^do +\/msg:tasks 01$/),
      ],
    });
    expect((await msg(fresh, 'status')).out).toEqual([
      expect.stringMatching(/^01 — Build the working repository .*tasks/),
    ]);
  });

  it('lists the item as being planned in the roadmap table it commits', async () => {
    await start(fresh);

    const table = git(work, 'show', 'HEAD:fresh/docs/roadmap/README.md');
    expect(table.slice(table.indexOf('\n## Being planned\n'))).toContain(
      '| [01](01-build-the-working-repository/README.md) | Build the working repository | setup | — | planning |',
    );
    expect((await msg(fresh, 'sync', '--check')).code).toBe(0);
  });

  it.each([
    [[]],
    [['--parts', 'api', '--no-auth', '--database', 'dynamodb']],
    [['--parts', 'web', '--stages', 'production']],
  ])('seeds an item that passes the item gate of the project of %j', async (args) => {
    expect((await start(fresh, ...args)).code).toBe(0);

    // Recording the item again runs its gate against the standards docs of the project.
    expect(await msg(fresh, 'done', '01', 'item')).toMatchObject({
      code: 0,
      out: expect.arrayContaining(['recorded item']),
      err: '',
    });
  });

  it('opens no item for an empty start', async () => {
    const { code, out } = await start(fresh, '--start', 'empty');

    expect(code).toBe(0);
    expect(out.filter((line) => line.startsWith('item '))).toEqual([]);
    // Only an opinionated start knows the checks of the project.
    expect(out.at(-2)).toBe('build.checks is empty — set it before the first build');
    expect(readdirSync(join(work, 'fresh', 'docs', 'roadmap'))).toEqual(['README.md']);
    expect(git(work, 'show', '--format=', '--name-only', 'HEAD').split('\n').sort()).toEqual(
      CREATED.map((file) => `fresh/${file}`).sort(),
    );
    expect((await msg(fresh, 'status')).out).toEqual(['nothing open in fresh']);
  });
});

describe('msg new, wrong arguments', () => {
  it.each([
    [['--start', 'seeded'], /start.*seeded/],
    [['--parts', 'none'], /parts.*none/],
    [['--database', 'mysql'], /database.*mysql/],
    [['--auth', '--no-auth'], /--auth.*--no-auth/],
    [['--parts', 'web', '--database', 'neon'], /--database neon/],
    [['--parts', 'web', '--database', 'dynamodb'], /--database dynamodb/],
    [['--start', 'empty', '--region', 'eu-west-1'], /--region/],
    [['--start', 'empty', '--stages', 'dev'], /--stages/],
    [['--region', 'Frankfurt'], /--region/],
    [['--stages', 'dev,Live!'], /--stages/],
    [['--stages', 'dev,dev'], /--stages/],
    [['--stages', ','], /--stages/],
    [['--name', 'My_App'], /--name/],
    [['--target', 'develop'], /--target/],
    [['App'], /one path/],
  ])('returns 2 for %j and writes nothing', async (args, named) => {
    const before = snapshot(root);

    const result = await start(fresh, ...args);

    expect(result).toMatchObject({ code: 2, out: [] });
    expect(result.err).toMatch(/^error: .+\n$/);
    expect(result.err).toMatch(named);
    expect(snapshot(root)).toEqual(before);
  });

  it('returns 2 without a path', async () => {
    expect(await start()).toEqual({
      code: 2,
      out: [],
      err: 'error: new needs a path — msg new <path>\n',
    });
  });
});

describe('msg new refuses', () => {
  async function expectRefused(cwd: string, path: string, message: string): Promise<void> {
    const before = snapshot(root);

    expect(await msg(cwd, 'new', path, '-y')).toEqual({
      code: 1,
      out: [],
      err: `error: ${message}\n`,
    });

    expect(snapshot(root)).toEqual(before);
  }

  it('a repository that has commits', async () => {
    const shop = repository('code/shop');

    await expectRefused(
      work,
      shop,
      `${shop} already has commits — register it with msg link ${shop}`,
    );
  });

  it('a folder that is not empty and is no repository', async () => {
    write(join(fresh, 'notes.md'), 'mine');

    await expectRefused(
      work,
      fresh,
      `${fresh} is not empty — pass a new folder, or link a repository with msg link <path>`,
    );
  });

  it('a file', async () => {
    write(fresh, 'mine');

    await expectRefused(
      work,
      fresh,
      `${fresh} is a file — pass a new folder, or link a repository with msg link <path>`,
    );
  });

  it('a home', async () => {
    await expectRefused(
      work,
      '.',
      `${work} is a home, not a code repository — pass the path of the repository to plan`,
    );
  });

  it.each([
    ['a new folder', () => {}],
    ['an empty folder', () => mkdirSync(join(work, 'fresh'))],
  ])('%s inside the home', async (_, arrange) => {
    arrange();

    await expectRefused(
      work,
      'fresh',
      `${work}/fresh is inside the home ${work} — pass a folder outside the home`,
    );
  });

  it('a repository with no commit that commits with another email', async () => {
    emptyRepository('code/fresh');
    git(fresh, 'config', 'user.email', 'ada@me.example');

    await expectRefused(
      work,
      fresh,
      `${fresh} commits as ada@me.example, the home work commits as ${EMAIL} — register it in a home with that email, or set user.email in the repository`,
    );
  });

  it('a repository with no commit that a home records', async () => {
    emptyRepository('code/fresh');
    write(join(work, '.msg-local.json'), JSON.stringify({ projects: { store: { path: fresh } } }));

    await expectRefused(
      work,
      fresh,
      `${fresh} is already registered as work/store — run msg where in it to see its folder`,
    );
  });

  it.each([
    ['its own path', 'code/fresh'],
    ['a link to its parent', 'linked/fresh'],
  ])('a path that is gone and that a home still records, given by %s', async (_, path) => {
    write(join(work, '.msg-local.json'), JSON.stringify({ projects: { store: { path: fresh } } }));
    mkdirSync(join(root, 'code'));
    symlinkSync(join(root, 'code'), join(root, 'linked'));

    await expectRefused(
      work,
      join(root, path),
      `${fresh} is gone and is still recorded as the repository of work/store — remove store from ${work}/.msg-local.json, or pass another path`,
    );
  });

  it('a path the system will not let it create, in one line', async () => {
    write(join(root, 'code'), 'a file');
    const before = snapshot(root);

    const result = await start(fresh);

    expect(result).toMatchObject({ code: 1, out: [] });
    expect(result.err).toMatch(/^error: .+\n$/);
    expect(result.err).toContain(fresh);
    expect(snapshot(root)).toEqual(before);
  });

  it('a project name that is the name of another folder of the home', async () => {
    mkdirSync(join(work, 'fresh'));

    await expectRefused(
      work,
      fresh,
      `${work}/fresh already exists — pick another name with --name <name>`,
    );
  });

  it('outside a home', async () => {
    await expectRefused(
      root,
      fresh,
      'not inside a home — cd into one of the homes that msg homes lists',
    );
  });

  it('a .msg-local.json that cannot be parsed', async () => {
    write(join(work, '.msg-local.json'), '{"projects":');

    await expectRefused(
      work,
      fresh,
      `${work}/.msg-local.json cannot be read — fix it or delete it, then run msg new again`,
    );
  });
});
