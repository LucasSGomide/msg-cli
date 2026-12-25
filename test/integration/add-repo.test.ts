import { execFileSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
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
import { basename, dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { run } from '../../src/cli';
import { readVersion } from '../../src/version';

const EMAIL = 'ada@work.example';
const HOME_YML = `name: work\n\ngit:\n  name: Ada\n  email: ${EMAIL}\n`;
const API_DOCS = ['docs/architecture-api.md', 'docs/stack-api.md', 'docs/naming.md'];
const CREATED = [
  'project.yml',
  'docs/roadmap/README.md',
  'docs/explorations/README.md',
  'docs/ditched/README.md',
  'docs/tasks/README.md',
  'docs/prompts/README.md',
  ...API_DOCS,
  'docs/requirements.md',
];

let root: string;
let work: string;
let shop: string;

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'msg-add-repo-')));
  vi.stubEnv('HOME', join(root, 'user'));
  vi.stubEnv('MSG_HOMES', join(root, 'homes'));
  vi.stubEnv('GIT_CONFIG_GLOBAL', join(root, 'gitconfig'));
  vi.stubEnv('GIT_CONFIG_NOSYSTEM', '1');
  work = repository('homes/work', { 'home.yml': HOME_YML, '.gitignore': '.msg-local.json\n' });
  shop = repository('code/shop', {
    'package.json': '{"dependencies":{"express":"5"}}',
    'src/index.js': '',
  });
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
  git(dir, 'init', '--quiet');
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

const addRepo = (...args: string[]) => msg(work, 'add-repo', ...args, '-y');

const local = () => JSON.parse(readFileSync(join(work, '.msg-local.json'), 'utf8'));

describe('msg add-repo', () => {
  it('creates the project with the areas of the repository and empty rule docs', async () => {
    expect((await addRepo('../../code/shop')).code).toBe(0);

    const project = join(work, 'shop');
    for (const file of CREATED) expect(existsSync(join(project, file)), file).toBe(true);
    const manifest = readFileSync(join(project, 'project.yml'), 'utf8');
    expect(manifest).toContain(`msg_version: ${readVersion()}\n`);
    expect(manifest).toContain(
      'areas:\n  Back-end: docs/architecture-api.md\n  API stack: docs/stack-api.md\n  Naming: docs/naming.md\n\n',
    );
    expect(manifest).not.toContain('harnesses');
    for (const doc of API_DOCS) {
      expect(readFileSync(join(project, doc), 'utf8')).toContain('<!-- Nothing here yet.');
    }
  });

  it.each([
    ['a subfolder', () => join(shop, 'src')],
    [
      'a linked worktree',
      () => {
        git(shop, 'worktree', 'add', '--quiet', '../shop-fix');
        return join(root, 'code', 'shop-fix');
      },
    ],
  ])('records the main repository for %s and keeps the other entries', async (_, prepare) => {
    const other = { path: join(root, 'code', 'other'), note: 'kept' };
    write(join(work, '.msg-local.json'), JSON.stringify({ projects: { other }, extra: 1 }));

    expect((await addRepo(prepare())).code).toBe(0);

    expect(local()).toEqual({ projects: { other, shop: { path: shop } }, extra: 1 });
    expect((await msg(shop, 'where')).out).toEqual([join(work, 'shop')]);
  });

  it('commits the project folder alone with the identity of home.yml', async () => {
    git(work, 'config', 'user.email', 'other@me.example');
    vi.stubEnv('GIT_COMMITTER_EMAIL', 'other@me.example');
    write(join(work, 'staged.md'), 'staged');
    git(work, 'add', 'staged.md');
    write(join(work, '.gitignore'), '.msg-local.json\n.env\n');

    expect((await addRepo(shop)).code).toBe(0);

    expect(git(work, 'log', '-1', '--format=%s|%an|%ae|%cn|%ce')).toBe(
      `chore: add project shop|Ada|${EMAIL}|Ada|${EMAIL}`,
    );
    expect(git(work, 'show', '--format=', '--name-only', 'HEAD').split('\n').sort()).toEqual(
      CREATED.map((file) => `shop/${file}`).sort(),
    );
    expect(git(work, 'status', '--porcelain').split('\n')).toEqual([
      'M .gitignore',
      'A  staged.md',
    ]);
  });

  it("prints git's own message when the commit fails, and keeps what it wrote", async () => {
    const hook = join(work, '.git', 'hooks', 'pre-commit');
    write(hook, '#!/bin/sh\necho "the hook says no" >&2\nexit 1\n');
    chmodSync(hook, 0o755);

    expect(await addRepo(shop)).toMatchObject({ code: 1, err: 'the hook says no\n' });

    expect(git(work, 'log', '--format=%s')).toBe('first');
    expect(existsSync(join(work, 'shop', 'project.yml'))).toBe(true);
    expect(local().projects).toEqual({ shop: { path: shop } });
  });

  it('writes nothing into the repository', async () => {
    const before = snapshot(shop);

    expect((await addRepo(shop)).code).toBe(0);

    expect(snapshot(shop)).toEqual(before);
    expect(git(shop, 'status', '--porcelain')).toBe('');
  });

  it('prints what it decided, the signs, what it wrote and the next command', async () => {
    write(join(shop, 'apps/admin/package.json'), 'not json');

    expect(await addRepo(shop)).toEqual({
      code: 0,
      out: [
        `repository ${shop}`,
        'shape api (inferred)',
        'areas Back-end, API stack, Naming',
        'sign api: express in package.json',
        'skipped apps/admin/package.json — cannot be read',
        'rule docs empty',
        `created project ${work}/shop`,
        ...CREATED.map((file) => `created ${file}`),
        `recorded ${shop} in .msg-local.json`,
        'committed chore: add project shop',
        `next: cd ${shop} && msg where`,
      ],
      err: '',
    });
  });

  it('prints signs none for a repository without any', async () => {
    expect((await addRepo(repository('code/notes'))).out.slice(1, 5)).toEqual([
      'shape docs-only (inferred)',
      'areas Design, Naming',
      'signs none',
      'rule docs empty',
    ]);
  });
});

describe('msg add-repo, new or existing', () => {
  const read = (file: string) => readFileSync(file, 'utf8');
  const template = (name: string) => read(join(import.meta.dirname, '../../templates/docs', name));

  async function expectWrongArguments(args: string[], message: string): Promise<void> {
    const before = snapshot(root);

    expect(await addRepo(...args)).toEqual({ code: 2, out: [], err: `error: ${message}\n` });

    expect(snapshot(root)).toEqual(before);
  }

  it('registers a repository with no commit as new', async () => {
    const { code, out } = await addRepo(emptyRepository('code/fresh'));

    expect(code).toBe(0);
    expect(out.slice(1, 4)).toEqual(['shape docs-only', 'areas Design, Naming', 'rule docs empty']);
  });

  it('creates the areas of the chosen shape and seeds the rule docs', async () => {
    const { code, out } = await addRepo(shop, '--new', '--shape', 'api', '--no-auth', '--seed');

    expect(code).toBe(0);
    expect(out).toContain('areas Back-end, API stack, Naming');
    expect(out).toContain('rule docs seeded with the defaults');
    for (const doc of API_DOCS) {
      expect(read(join(work, 'shop', doc))).toBe(template(basename(doc)));
    }
  });

  it('includes auth and leaves the rule docs empty by default', async () => {
    const { code, out } = await addRepo(shop, '--new', '--shape', 'web');

    expect(code).toBe(0);
    expect(out).toContain('areas Front-end, Web stack, Auth, Design, Naming');
    expect(read(join(work, 'shop', 'docs/auth.md'))).toContain('<!-- Nothing here yet.');
  });

  it('takes the shape found in a new repository and prints no signs', async () => {
    write(join(shop, 'apps/admin/package.json'), 'not json');

    const { code, out } = await addRepo(shop, '--new');

    expect(code).toBe(0);
    expect(out.slice(1, 4)).toEqual([
      'shape api',
      'areas Back-end, API stack, Auth, Naming',
      'rule docs empty',
    ]);
    expect(out.filter((line) => /^(signs?|skipped) /.test(line))).toEqual([]);
  });

  it('infers the shape of an existing repository with no commit', async () => {
    const { code, out } = await addRepo(emptyRepository('code/fresh'), '--existing');

    expect(code).toBe(0);
    expect(out).toContain('shape docs-only (inferred)');
  });

  it.each([
    [['--existing', '--shape', 'api']],
    [['--existing', '--auth']],
    [['--existing', '--no-auth']],
    [['--existing', '--seed']],
    [['--existing', '--no-seed']],
    [['--shape', 'api']],
  ])('returns 2 for %j on an existing repository', async (args) => {
    const path = args.includes('--existing') ? emptyRepository('code/fresh') : shop;

    await expectWrongArguments(
      [path, ...args],
      '--shape, --auth and --seed describe a new project — pass --new, or leave them out',
    );
  });

  it.each([
    [['--new', '--existing'], '--new and --existing contradict each other'],
    [['--auth', '--no-auth'], '--auth and --no-auth contradict each other'],
    [['--seed', '--no-seed'], '--seed and --no-seed contradict each other'],
    [['--shape', 'cli'], "unknown shape 'cli'. Known: api, web, both, docs-only"],
    [
      ['--new', '--shape', 'docs-only', '--auth'],
      '--auth and --no-auth mean nothing for the shape docs-only',
    ],
  ])('returns 2 for %j', async (args, message) => {
    await expectWrongArguments([shop, ...args], message);
  });
});

describe('msg add-repo, the project name', () => {
  it.each([
    [['--name', 'store-2'], 'store-2'],
    [[], 'my-app-js'],
  ])('for My_App.js and %j is %s', async (args, name) => {
    expect((await addRepo(repository('code/My_App.js'), ...args)).code).toBe(0);

    expect(existsSync(join(work, name, 'project.yml'))).toBe(true);
  });

  it.each([
    [
      () => [shop, '--name', 'My_App'],
      'a project name is lowercase letters, digits and dashes, starting with a letter or a digit — pass --name <name>',
    ],
    [() => [], 'add-repo needs a path — msg add-repo <path>'],
  ])('returns 2 for wrong arguments', async (args, message) => {
    const before = snapshot(root);

    expect(await addRepo(...args())).toEqual({ code: 2, out: [], err: `error: ${message}\n` });

    expect(snapshot(root)).toEqual(before);
  });
});

describe('msg add-repo refuses', () => {
  async function expectRefused(cwd: string, path: string, message: string): Promise<void> {
    const before = snapshot(root);

    expect(await msg(cwd, 'add-repo', path, '-y')).toEqual({
      code: 1,
      out: [],
      err: `error: ${message}\n`,
    });

    expect(snapshot(root)).toEqual(before);
  }

  it.each([
    ['another email', 'ada@me.example', 'ada@me.example'],
    ['no email', undefined, 'no email'],
  ])('a repository that commits with %s', async (_, email, printed) => {
    git(shop, 'config', '--unset', 'user.email');
    if (email) git(shop, 'config', 'user.email', email);

    await expectRefused(
      work,
      shop,
      `${shop} commits as ${printed}, the home work commits as ${EMAIL} — register it in a home with that email, or set user.email in the repository`,
    );
  });

  it('outside a home', async () => {
    await expectRefused(
      root,
      shop,
      'not inside a home — cd into one of the homes that msg homes lists',
    );
  });

  it.each([
    ['name', `git:\n  email: ${EMAIL}\n`],
    ['email', 'git:\n  name: Ada\n'],
  ])('a home without a git %s', async (field, homeYml) => {
    write(join(work, 'home.yml'), homeYml);

    await expectRefused(
      work,
      shop,
      `${work}/home.yml holds no git ${field} — add git.${field} to it and run msg init work again`,
    );
  });

  it('a path that does not exist', async () => {
    await expectRefused(
      work,
      '../gone',
      `${root}/homes/gone does not exist — pass the path of a git repository`,
    );
  });

  it('a path in no git working tree', async () => {
    await expectRefused(
      work,
      root,
      `${root} is not in a git working tree — pass the path of a git repository`,
    );
  });

  it('a home', async () => {
    await expectRefused(
      work,
      '.',
      `${work} is a home, not a code repository — pass the path of the repository to plan`,
    );
  });

  it.each(['work', 'mine'])('a repository the home %s records', async (name) => {
    const home = join(root, 'homes', name);
    write(join(home, 'home.yml'), HOME_YML);
    write(join(home, '.msg-local.json'), JSON.stringify({ projects: { store: { path: shop } } }));

    await expectRefused(
      work,
      shop,
      `${shop} is already registered as ${basename(home)}/store — run msg where in it to see its folder`,
    );
  });

  it('a project name that is taken', async () => {
    mkdirSync(join(work, 'shop'));

    await expectRefused(
      work,
      shop,
      `${work}/shop already exists — pick another name with --name <name>`,
    );
  });

  it('a .msg-local.json that cannot be parsed', async () => {
    write(join(work, '.msg-local.json'), '{"projects":');

    await expectRefused(
      work,
      shop,
      `${work}/.msg-local.json cannot be read — fix it or delete it, then run msg add-repo again`,
    );
  });
});
