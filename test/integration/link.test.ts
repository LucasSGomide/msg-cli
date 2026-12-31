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
import { STANDARDS } from '../../src/core/standards';
import { readVersion } from '../../src/version';

const EMAIL = 'ada@work.example';
const HOME_YML = `name: work\n\ngit:\n  name: Ada\n  email: ${EMAIL}\n`;
const CREATED = [
  'project.yml',
  'docs/naming.md',
  'docs/architecture.md',
  'docs/stack.md',
  'docs/design.md',
];

let root: string;
let work: string;
let shop: string;

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'msg-link-')));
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

const link = (...args: string[]) => msg(work, 'link', ...args, '-y');

const read = (file: string) => readFileSync(file, 'utf8');
const local = () => JSON.parse(read(join(work, '.msg-local.json')));

/** What `project.yml` holds below its opening comment. */
const manifest = (project = 'shop') => {
  const text = read(join(work, project, 'project.yml'));
  return text.slice(text.indexOf('msg_version'));
};

describe('msg link', () => {
  it('creates the project with a manifest, four empty standards docs', async () => {
    expect((await link('../../code/shop')).code).toBe(0);

    const project = join(work, 'shop');
    expect(
      readdirSync(project, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => join(entry.parentPath, entry.name).slice(project.length + 1))
        .sort(),
    ).toEqual([...CREATED].sort());
    expect(manifest().split('\n# ')[0]).toBe(
      [
        `msg_version: ${readVersion()}`,
        'target: trunk',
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
        'project:',
        '  start: linked',
        '  parts: api',
        '  auth: no',
        '  database: none',
        '',
      ].join('\n'),
    );
    for (const name of STANDARDS) {
      expect(read(join(project, 'docs', `${name}.md`)), name).toBe(
        read(join(import.meta.dirname, '../../templates/standards/empty', `${name}.md`)),
      );
    }
    expect((await msg(shop, 'check')).code).toBe(0);
  });

  it('leaves every command working with no item and no folder for the roadmap or the tasks', async () => {
    expect((await link(shop)).code).toBe(0);
    expect(existsSync(join(work, 'shop', 'docs/roadmap'))).toBe(false);
    expect(existsSync(join(work, 'shop', 'docs/tasks'))).toBe(false);

    for (const command of ['check', 'status', 'next', 'context', 'sync', 'prompt', 'exploration']) {
      expect(await msg(shop, command), command).toMatchObject({ code: 0, err: '' });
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

    expect((await link(prepare())).code).toBe(0);

    expect(local()).toEqual({ projects: { other, shop: { path: shop } }, extra: 1 });
    expect((await msg(shop, 'where')).out).toEqual([join(work, 'shop')]);
  });

  it('commits the project folder alone with the identity of home.yml', async () => {
    git(work, 'config', 'user.email', 'other@me.example');
    vi.stubEnv('GIT_COMMITTER_EMAIL', 'other@me.example');
    write(join(work, 'staged.md'), 'staged');
    git(work, 'add', 'staged.md');
    write(join(work, '.gitignore'), '.msg-local.json\n.env\n');

    expect((await link(shop)).code).toBe(0);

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

    expect(await link(shop)).toMatchObject({ code: 1, err: 'the hook says no\n' });

    expect(git(work, 'log', '--format=%s')).toBe('first');
    expect(existsSync(join(work, 'shop', 'project.yml'))).toBe(true);
    expect(local().projects).toEqual({ shop: { path: shop } });
  });

  it('writes nothing into the repository', async () => {
    const before = snapshot(shop);

    expect((await link(shop)).code).toBe(0);

    expect(snapshot(shop)).toEqual(before);
    expect(git(shop, 'status', '--porcelain')).toBe('');
  });

  it('prints what it decided, the signs, what it wrote and the next command', async () => {
    write(join(shop, 'apps/admin/package.json'), 'not json');

    expect(await link(shop)).toEqual({
      code: 0,
      out: [
        `repository ${shop}`,
        'target trunk',
        'parts api (inferred)',
        'sign api: express in package.json',
        'skipped apps/admin/package.json — cannot be read',
        `created project ${work}/shop`,
        ...CREATED.map((file) => `created ${file}`),
        `recorded ${shop} in .msg-local.json`,
        'committed chore: add project shop',
        'build.checks is empty — set it before the first build',
        `next: cd ${shop} && msg status`,
      ],
      err: '',
    });
  });

  it('records sign-in when the code shows it, and no part for a repository without signs', async () => {
    write(join(shop, 'package.json'), '{"dependencies":{"react":"19","express":"5","jose":"6"}}');

    expect((await link(shop)).out).toContain('parts both (inferred)');
    expect(manifest()).toContain('  parts: both\n  auth: yes\n  database: none\n');

    expect((await link(repository('code/notes'))).out.slice(2, 4)).toEqual([
      'parts none (inferred)',
      'signs none',
    ]);
    expect(manifest('notes')).toContain('  parts: none\n  auth: no\n  database: none\n');
  });
});

describe('msg link, the target branch', () => {
  const target = async (...args: string[]) => {
    const { code, out } = await link(shop, ...args);
    expect(code).toBe(0);
    expect(manifest()).toContain(`\n${out[1]!.replace(' ', ': ')}\n`);
    return out[1];
  };

  it('is the branch origin/HEAD points at', async () => {
    git(shop, 'remote', 'add', 'origin', join(root, 'elsewhere'));
    git(shop, 'symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/release/next');

    expect(await target()).toBe('target release/next');
  });

  it('is the current branch of a repository with no origin/HEAD', async () => {
    git(shop, 'checkout', '--quiet', '-b', 'feat/01-thing');

    expect(await target()).toBe('target feat/01-thing');
  });

  it('is main when no branch is checked out', async () => {
    git(shop, 'checkout', '--quiet', '--detach');

    expect(await target()).toBe('target main');
  });

  it('is the one --target names, whatever the repository says', async () => {
    git(shop, 'remote', 'add', 'origin', join(root, 'elsewhere'));
    git(shop, 'symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/develop');

    expect(await target('--target', 'stable')).toBe('target stable');
  });
});

describe('msg link, a project that is in the home already', () => {
  /** The home as a second machine clones it: the project folder, and no path for it. */
  async function cloned(recorded?: string): Promise<void> {
    expect((await link(shop)).code).toBe(0);
    const projects = recorded === undefined ? {} : { shop: { path: recorded } };
    write(join(work, '.msg-local.json'), JSON.stringify({ projects }));
  }

  it.each([
    ['no path', undefined],
    ['a path that is not on this machine', '/gone/shop'],
  ])('attaches the repository when %s is recorded, and writes nothing else', async (_, path) => {
    await cloned(path);
    const copy = repository('code/shop-copy');
    const head = git(work, 'rev-parse', 'HEAD');
    const before = snapshot(join(work, 'shop'));

    expect(await link(copy, '--name', 'shop')).toEqual({
      code: 0,
      out: [
        `repository ${copy}`,
        `recorded ${copy} in .msg-local.json`,
        `attached ${copy} to the project shop`,
      ],
      err: '',
    });

    expect(local()).toEqual({ projects: { shop: { path: copy } } });
    expect(snapshot(join(work, 'shop'))).toEqual(before);
    expect(git(work, 'rev-parse', 'HEAD')).toBe(head);
    expect(git(work, 'status', '--porcelain')).toBe('');
    expect((await msg(copy, 'where')).out).toEqual([join(work, 'shop')]);
  });

  it('opens item 01 in a fresh clone of the home', async () => {
    expect((await link(shop)).code).toBe(0);
    const clone = join(root, 'homes', 'clone');
    git(root, 'clone', '--quiet', work, clone);
    rmSync(work, { recursive: true, force: true });
    expect((await msg(clone, 'link', shop, '--name', 'shop', '-y')).code).toBe(0);

    const opened = await msg(shop, 'item', 'new', 'Send the invoice');

    expect(opened).toMatchObject({ code: 0, err: '' });
    expect(existsSync(join(clone, 'shop', 'docs/roadmap/01-send-the-invoice/README.md'))).toBe(
      true,
    );
  });

  it('refuses a name that is linked to a repository on this machine', async () => {
    expect((await link(shop)).code).toBe(0);
    const other = repository('code/other');
    const before = snapshot(root);

    expect(await link(other, '--name', 'shop')).toEqual({
      code: 1,
      out: [],
      err: `error: the project shop is already linked to ${shop} — pick another name with --name <name>\n`,
    });

    expect(snapshot(root)).toEqual(before);
  });

  it('returns 2 for --target, which the project already has', async () => {
    await cloned();
    const before = snapshot(root);

    const result = await link(shop, '--target', 'stable');

    expect(result).toMatchObject({ code: 2, out: [] });
    expect(result.err).toMatch(/^error: --target .*\n$/);
    expect(snapshot(root)).toEqual(before);
  });
});

describe('msg link, the project name', () => {
  it.each([
    [['--name', 'store-2'], 'store-2'],
    [[], 'my-app-js'],
  ])('for My_App.js and %j is %s', async (args, name) => {
    expect((await link(repository('code/My_App.js'), ...args)).code).toBe(0);

    expect(existsSync(join(work, name, 'project.yml'))).toBe(true);
  });

  it.each([
    [
      () => [shop, '--name', 'My_App'],
      'a project name is lowercase letters, digits and dashes, starting with a letter or a digit — pass --name <name>',
    ],
    [() => [], 'link needs a path — msg link <path>'],
    [() => [shop, '--target', 'not a branch'], '--target takes the name of a branch'],
    [() => [shop, '--target', ''], '--target takes the name of a branch'],
    [
      () => [shop, '--parts', 'web'],
      '--parts describes a project that msg new starts — msg link reads a repository that exists, leave it out',
    ],
    [() => [shop, 'App'], 'link takes one path — put a path that holds a space in quotes'],
  ])('returns 2 for wrong arguments', async (args, message) => {
    const before = snapshot(root);

    expect(await link(...args())).toEqual({ code: 2, out: [], err: `error: ${message}\n` });

    expect(snapshot(root)).toEqual(before);
  });
});

describe('msg link refuses', () => {
  async function expectRefused(cwd: string, path: string, message: string): Promise<void> {
    const before = snapshot(root);

    expect(await msg(cwd, 'link', path, '-y')).toEqual({
      code: 1,
      out: [],
      err: `error: ${message}\n`,
    });

    expect(snapshot(root)).toEqual(before);
  }

  it('a repository with no commit', async () => {
    const fresh = emptyRepository('code/fresh');

    await expectRefused(work, fresh, `${fresh} has no commit yet — start it with msg new ${fresh}`);
  });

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

  it('a project name that is the name of another folder of the home', async () => {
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
      `${work}/.msg-local.json cannot be read — fix it or delete it, then run msg link again`,
    );
  });
});

describe('msg link, the account behind origin', () => {
  const fix = () => `run git -C ${shop} remote set-url origin git@github-work:acme/shop.git`;

  beforeEach(() => {
    write(
      join(root, 'user/.ssh/config'),
      'Host github-work\n  HostName github.com\n\nHost github-own\n  HostName github.com\n\nHost lab\n  HostName gitlab.com\n',
    );
    write(
      join(work, 'home.yml'),
      `${HOME_YML}  sshHost: github-work\n\ngithub:\n  account: ada-work\n`,
    );
  });

  const warnings = (out: string[]) => out.filter((line) => line.startsWith('warning: '));

  it.each([
    ['git@github-work:acme/shop.git'],
    ['git@gitlab.com:acme/shop.git'],
    ['git@lab:acme/shop.git'],
    ['https://gitlab.com/acme/shop.git'],
    ['/srv/git/shop.git'],
  ])('says nothing of %s', async (address) => {
    git(shop, 'remote', 'add', 'origin', address);

    const { code, out } = await link(shop);

    expect(code).toBe(0);
    expect(warnings(out)).toEqual([]);
  });

  it('warns of an HTTPS address, and never prints what signs in with it', async () => {
    git(shop, 'remote', 'add', 'origin', 'https://ada:s3cret@github.com/acme/shop.git');
    const config = read(join(shop, '.git/config'));

    const { code, out } = await link(shop);

    expect(code).toBe(0);
    expect(warnings(out)).toEqual([
      `warning: origin of ${shop} is an HTTPS address, so git may sign in as another account than ada-work — ${fix()}`,
    ]);
    expect(out.join('\n')).not.toContain('s3cret');
    expect(read(join(shop, '.git/config'))).toBe(config);
  });

  it.each([
    ['github.com', 'git@github.com:acme/shop.git'],
    ['github-own', 'ssh://git@github-own/acme/shop.git'],
  ])('warns of an SSH address through %s', async (host, address) => {
    git(shop, 'remote', 'add', 'origin', address);

    expect(warnings((await link(shop)).out)).toEqual([
      `warning: origin of ${shop} goes through ${host}, not the SSH alias github-work of the home, so git may sign in as another account than ada-work — ${fix()}`,
    ]);
  });

  it('names no command for a home without an alias', async () => {
    write(join(work, 'home.yml'), `${HOME_YML}\ngithub:\n  account: ada-work\n`);
    git(shop, 'remote', 'add', 'origin', 'https://github.com/acme/shop.git');

    expect(warnings((await link(shop)).out)).toEqual([
      `warning: origin of ${shop} is an HTTPS address, so git may sign in as another account than ada-work`,
    ]);
  });

  it('says nothing for a home without an account', async () => {
    write(join(work, 'home.yml'), HOME_YML);
    git(shop, 'remote', 'add', 'origin', 'https://github.com/acme/shop.git');

    expect(warnings((await link(shop)).out)).toEqual([]);
  });
});
