import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterAll, describe, expect, it } from 'vitest';

import { renderManifest } from '../../src/core/manifest';
import { scaffold, type ProjectContent } from '../../src/core/scaffold';
import { renderStandards, stubStandards } from '../../src/core/standards';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
const BIN = join(REPO, 'dist', 'cli.js');

const PACKAGE = JSON.parse(readFileSync(join(REPO, 'package.json'), 'utf8')) as { version: string };

/** A project as `msg new` writes it: with the stubs, or with the standards msg renders. */
function content(start: 'empty' | 'opinionated'): ProjectContent {
  const choices = { parts: 'both', auth: true, database: 'neon' } as const;
  const sst = { region: 'us-east-1', stages: ['dev', 'production'] };
  const project = start === 'empty' ? { start, ...choices } : { start, ...choices, ...sst };
  return {
    manifest: renderManifest({ version: '9.9.9', target: 'main', project }),
    standards:
      start === 'empty' ? stubStandards() : renderStandards({ ...choices, ...sst, app: 'shop' }),
  };
}

const dirs: string[] = [];
afterAll(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function temp(): string {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'msg-bin-')));
  dirs.push(dir);
  return dir;
}

/**
 * npm installs a bin as `node_modules/.bin/<name>`, a **symlink** to the real
 * file. `import.meta.url` is already resolved but `process.argv[1]` is the
 * symlink path, so an entry-point guard comparing them raw is false for every
 * installed user and the CLI exits 0 having done nothing.
 *
 * Nothing else in the suite catches that: importing `run` directly bypasses the
 * guard entirely, and running dist/cli.js by its real path passes.
 */
describe.runIf(existsSync(BIN))('the built bin, invoked through a symlink', () => {
  function linkedRun(args: string[]) {
    const dir = temp();
    const link = join(dir, 'msg');
    symlinkSync(BIN, link);
    const env = {
      ...process.env,
      HOME: dir,
      MSG_HOMES: join(dir, 'homes'),
      GIT_CONFIG_GLOBAL: join(dir, 'gitconfig'),
      GIT_CONFIG_NOSYSTEM: '1',
    };
    return spawnSync(process.execPath, [link, ...args], { encoding: 'utf8', env });
  }

  it('prints the version', () => {
    const result = linkedRun(['--version']);
    expect(result.status).toBe(0);
    expect(result.stdout.trim()).toBe(PACKAGE.version);
  });

  it('prints usage with no arguments', () => {
    const result = linkedRun([]);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('msg check');
  });

  it('passes check on a scaffolded project, which a second scaffold leaves alone', () => {
    const home = temp();
    writeFileSync(join(home, 'home.yml'), 'name: work\n');
    const root = join(home, 'shop');
    const empty = content('empty');
    const paths = [
      'project.yml',
      'docs/naming.md',
      'docs/architecture.md',
      'docs/stack.md',
      'docs/design.md',
      'docs/roadmap/README.md',
      'docs/tasks/README.md',
    ];
    const contents = () =>
      readdirSync(root, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => join(entry.parentPath, entry.name))
        .sort()
        .map((path) => [relative(root, path), readFileSync(path, 'utf8')]);

    expect(scaffold(root, empty).changes).toEqual(
      paths.map((path) => ({ path, action: 'created' })),
    );
    const written = contents();
    expect(written.map(([path]) => path)).toEqual([...paths].sort());

    const checked = linkedRun(['check', '--root', root]);
    expect(checked.status, checked.stderr).toBe(0);

    expect(scaffold(root, content('opinionated')).changes).toEqual(
      paths.map((path) => ({ path, action: 'kept' })),
    );
    expect(contents()).toEqual(written);
  });

  it('leaves a scaffolded project passing the engine check', () => {
    const root = temp();
    scaffold(root, content('opinionated'));
    mkdirSync(join(root, 'scripts'));
    const engine = join(root, 'scripts', 'roadmap-sync.mjs');
    copyFileSync(join(REPO, 'templates', 'scripts', 'roadmap-sync.mjs'), engine);

    const sync = spawnSync(process.execPath, [engine, '--check'], { encoding: 'utf8' });

    expect(sync.status, sync.stdout + sync.stderr).toBe(0);
    expect(sync.stdout).toContain('roadmap tables are up to date');
  });

  it('exits 2 on an unknown flag', () => {
    const result = linkedRun(['check', '--frobnicate']);
    expect(result.status).toBe(2);
  });
});
