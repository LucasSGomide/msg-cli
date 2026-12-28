import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { run } from '../../src/cli';

const EMAIL = 'ada@work.example';
const HOME_YML = `name: work\n\ngit:\n  name: Ada\n  email: ${EMAIL}\n`;
const allowed = { code: 0, out: '', err: '' };

let root: string;
let work: string;
let shop: string;

beforeEach(async () => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'msg-guard-')));
  vi.stubEnv('HOME', join(root, 'user'));
  vi.stubEnv('MSG_HOMES', join(root, 'homes'));
  vi.stubEnv('GIT_CONFIG_GLOBAL', join(root, 'gitconfig'));
  vi.stubEnv('GIT_CONFIG_NOSYSTEM', '1');
  work = repository('homes/work', { 'home.yml': HOME_YML, '.gitignore': '.msg-local.json\n' });
  // Not `main`, so a refusal proves the target was read from the manifest.
  shop = repository('code/shop', { 'src/index.js': '' });
  await register(shop);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: 'pipe' }).trim();
}

/** A repository with one commit, on the branch `trunk`. */
function repository(path: string, files: Record<string, string> = {}, branch = 'trunk'): string {
  const dir = join(root, path);
  mkdirSync(dir, { recursive: true });
  git(dir, 'init', '--quiet', `--initial-branch=${branch}`);
  git(dir, 'config', 'user.name', 'Local');
  git(dir, 'config', 'user.email', EMAIL);
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), content);
  }
  git(dir, 'add', '.');
  git(dir, 'commit', '--quiet', '--allow-empty', '--message', 'first');
  return dir;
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

async function register(repo: string, ...flags: string[]): Promise<void> {
  expect(await msg(work, 'link', repo, ...flags, '-y')).toMatchObject({ code: 0 });
}

const guard = (cwd: string, ...args: string[]) => msg(cwd, 'guard', ...args);

/** One `error:` line that names the repository and the branch it is on. */
function refusal(repo: string, target: string) {
  return {
    code: 1,
    out: '',
    err: expect.stringMatching(
      new RegExp(`^error: (?=.*${escape(repo)}\\b)(?=.*\\b${escape(target)}\\b).*\\n$`),
    ),
  };
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

/** Takes `target` out of the project's manifest, as in a project made before it was written. */
function dropTarget(project = 'shop'): void {
  const manifest = join(work, project, 'project.yml');
  const text = readFileSync(manifest, 'utf8');
  expect(text).toMatch(/^target: trunk$/m);
  writeFileSync(manifest, text.replace(/^target: .*\n/m, ''));
}

describe('msg guard', () => {
  describe('on the target branch', () => {
    it('refuses an edit of code with one error line that names the repository and the branch', async () => {
      expect(await guard(shop, join(shop, 'src/core/foo.ts'))).toEqual(refusal(shop, 'trunk'));
    });

    it.each([
      'lib/util.js',
      'app/main.py',
      'test/foo.test.ts',
      'tests/bar_spec.rb',
      'packages/api/src/new/folder/handler.ts',
      'package.json',
      'packages/api/package.json',
      'package-lock.json',
      'pnpm-lock.yaml',
      'yarn.lock',
      'Makefile',
      'vitest.config.ts',
    ])('treats %s as code', async (file) => {
      expect((await guard(shop, join(shop, file))).code).toBe(1);
    });

    it.each(['docs/prompts/01-thing.md', 'README.md', 'CHANGELOG.md', 'src', 'config.yml'])(
      'lets %s through',
      async (file) => {
        expect(await guard(shop, join(shop, file))).toEqual(allowed);
      },
    );

    it('refuses several files when one of them is code', async () => {
      expect((await guard(shop, 'README.md', 'src/app.ts', 'docs/a.md')).code).toBe(1);
      expect(await guard(shop, 'README.md', 'docs/a.md')).toEqual(allowed);
    });

    it('reads a relative file from the root, and judges it from the top of the repository', async () => {
      expect((await guard(join(shop, 'src'), 'notes.md')).code).toBe(1);
      expect(await guard(join(shop, 'src'), '../notes.md')).toEqual(allowed);
      expect((await guard(root, '--root', shop, 'src/app.ts')).code).toBe(1);
      expect(await guard(root, '--root', shop, 'notes.md')).toEqual(allowed);
    });

    it('takes a file whose name starts with a dash after --', async () => {
      expect((await guard(shop, '--', 'src/-y')).code).toBe(1);
      expect(await guard(shop, '--', '-y')).toEqual(allowed);
    });

    it('judges a path from the top of a repository kept under a folder named src', async () => {
      const nested = repository('src/nested');
      await register(nested);

      expect(await guard(nested, join(nested, 'README.md'))).toEqual(allowed);
      expect(await guard(nested, join(nested, 'src/foo.ts'))).toEqual(refusal(nested, 'trunk'));
    });

    it('lets a file of a repository kept inside it through', async () => {
      const inner = repository('code/shop/vendor/inner');

      expect(await guard(shop, join(inner, 'src/foo.ts'))).toEqual(allowed);
      expect(await guard(shop, join(inner, 'package.json'))).toEqual(allowed);
    });

    it('lets a file of a worktree kept inside it through', async () => {
      git(shop, 'worktree', 'add', '--quiet', '-b', 'fix', 'trees/fix');

      expect(await guard(shop, join(shop, 'trees/fix/src/foo.ts'))).toEqual(allowed);
    });

    it('lets a file outside every repository, and one in the home, through', async () => {
      expect(await guard(shop, join(root, 'elsewhere/src/foo.ts'))).toEqual(allowed);
      expect(await guard(shop, join(work, 'shop/src/foo.ts'))).toEqual(allowed);
    });
  });

  it('lets code through on another branch', async () => {
    git(shop, 'checkout', '--quiet', '-b', 'feat/01-first');

    expect(await guard(shop, join(shop, 'src/core/foo.ts'))).toEqual(allowed);
  });

  it('lets code through on a detached HEAD, which is never the target', async () => {
    git(shop, 'checkout', '--quiet', '--detach');

    expect(await guard(shop, join(shop, 'src/core/foo.ts'))).toEqual(allowed);
  });

  it('judges a linked worktree by the branch that worktree is on', async () => {
    git(shop, 'checkout', '--quiet', '-b', 'feat/01-first');
    git(shop, 'worktree', 'add', '--quiet', '../shop-trunk', 'trunk');
    const tree = join(root, 'code/shop-trunk');

    expect(await guard(tree, join(tree, 'src/foo.ts'))).toEqual(refusal(tree, 'trunk'));
    expect(await guard(shop, join(shop, 'src/foo.ts'))).toEqual(allowed);
    expect(await guard(shop, join(tree, 'src/foo.ts'))).toEqual(refusal(tree, 'trunk'));
  });

  it('refuses, from a linked worktree, code of the checkout that is on the target branch', async () => {
    git(shop, 'worktree', 'add', '--quiet', '-b', 'feat/01-first', '../shop-first');
    const tree = join(root, 'code/shop-first');

    expect(await guard(tree, join(shop, 'src/foo.ts'))).toEqual(refusal(shop, 'trunk'));
    expect(await guard(tree, join(tree, 'src/foo.ts'))).toEqual(allowed);
    expect(await guard(tree, join(shop, 'README.md'))).toEqual(allowed);
  });

  it('refuses on the target branch of a repository that has a tag of the same name', async () => {
    git(shop, 'tag', 'trunk');

    expect(await guard(shop, join(shop, 'src/core/foo.ts'))).toEqual(refusal(shop, 'trunk'));
  });

  it('lets code through in a repository that is not registered', async () => {
    const other = repository('code/other', {}, 'main');

    expect(await guard(other, join(other, 'src/foo.ts'))).toEqual(allowed);
  });

  it('lets code through when msg cannot tell which project the repository belongs to', async () => {
    const play = repository('homes/play', { 'home.yml': HOME_YML, 'shop/project.yml': '' });
    writeFileSync(
      join(play, '.msg-local.json'),
      JSON.stringify({ projects: { shop: { path: shop } } }),
    );
    expect((await msg(shop, 'where')).code).toBe(1);

    expect(await guard(shop, join(shop, 'src/foo.ts'))).toEqual(allowed);
  });

  it('lets everything through from the project folder in the home', async () => {
    const project = join(work, 'shop');

    expect(await guard(project, join(project, 'src/foo.ts'))).toEqual(allowed);
    expect(await guard(project, join(shop, 'src/foo.ts'))).toEqual(allowed);
  });

  it('lets everything through from a folder outside every repository, or one that does not exist', async () => {
    expect(await guard(root, join(shop, 'src/foo.ts'))).toEqual(allowed);
    expect(await guard(root, '--root', join(root, 'gone'), join(shop, 'src/foo.ts'))).toEqual(
      allowed,
    );
  });

  describe('in a project with no target', () => {
    beforeEach(() => dropTarget());

    it('takes the branch origin/HEAD points at', async () => {
      git(shop, 'branch', 'develop');
      git(shop, 'update-ref', 'refs/remotes/origin/develop', 'HEAD');
      git(shop, 'symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/develop');
      const file = join(shop, 'src/foo.ts');

      expect(await guard(shop, file)).toEqual(allowed);
      git(shop, 'checkout', '--quiet', 'develop');
      expect(await guard(shop, file)).toEqual(refusal(shop, 'develop'));
    });

    it('takes main when the repository has no origin/HEAD', async () => {
      const file = join(shop, 'src/foo.ts');

      expect(await guard(shop, file)).toEqual(allowed);
      git(shop, 'checkout', '--quiet', '-b', 'main');
      expect(await guard(shop, file)).toEqual(refusal(shop, 'main'));
    });
  });

  it('takes the target of the manifest over the branch origin/HEAD points at', async () => {
    git(shop, 'branch', 'develop');
    git(shop, 'update-ref', 'refs/remotes/origin/develop', 'HEAD');
    git(shop, 'symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/develop');
    const file = join(shop, 'src/foo.ts');

    expect((await guard(shop, file)).code).toBe(1);
    git(shop, 'checkout', '--quiet', 'develop');
    expect(await guard(shop, file)).toEqual(allowed);
  });

  it('exits 2 when no file is named', async () => {
    const result = await guard(shop);

    expect(result).toMatchObject({ code: 2, out: '' });
    expect(result.err).toMatch(/^error: .*\n$/);
  });
});
