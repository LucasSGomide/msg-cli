import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterAll, describe, expect, it } from 'vitest';

import { scaffold } from '../../src/core/scaffold';
import { areasForShape } from '../../src/core/shapes';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
const BIN = join(REPO, 'dist', 'cli.js');

const dirs: string[] = [];
afterAll(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function temp(): string {
  const dir = mkdtempSync(join(tmpdir(), 'msg-bin-'));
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
  function linkedRun(args: string[], cwd?: string) {
    const dir = temp();
    const link = join(dir, 'msg');
    symlinkSync(BIN, link);
    const env = {
      ...process.env,
      HOME: dir,
      MSG_HOMES: join(dir, 'homes'),
      GIT_CONFIG_GLOBAL: join(dir, 'gitconfig'),
    };
    return spawnSync(process.execPath, [link, ...args], { encoding: 'utf8', cwd, env });
  }

  it('prints the version', () => {
    const result = linkedRun(['--version']);
    expect(result.status).toBe(0);
    expect(result.stdout.trim()).toMatch(/^\d+\.\d+\.\d+/);
  });

  it('prints usage with no arguments', () => {
    const result = linkedRun([]);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('msg check');
  });

  it('no longer knows init, and writes nothing', () => {
    const cwd = temp();
    const result = linkedRun(['init'], cwd);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('unknown command');
    expect(readdirSync(cwd)).toEqual([]);
  });

  it('passes check on a scaffolded project, which a second scaffold leaves alone', () => {
    const root = temp();
    const options = { root, areas: areasForShape('both'), seed: false, version: '9.9.9' };
    const paths = [
      'project.yml',
      'docs/roadmap/README.md',
      'docs/explorations/README.md',
      'docs/ditched/README.md',
      'docs/tasks/README.md',
      'docs/prompts/README.md',
      'docs/architecture-api.md',
      'docs/architecture-web.md',
      'docs/stack-api.md',
      'docs/stack-web.md',
      'docs/auth.md',
      'docs/design.md',
      'docs/naming.md',
      'docs/requirements.md',
    ];
    const contents = () =>
      readdirSync(root, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => join(entry.parentPath, entry.name))
        .sort()
        .map((path) => [relative(root, path), readFileSync(path, 'utf8')]);

    expect(scaffold(options).changes).toEqual(paths.map((path) => ({ path, action: 'created' })));
    const written = contents();
    expect(written.map(([path]) => path)).toEqual([...paths].sort());

    const checked = linkedRun(['check', '--root', root]);
    expect(checked.status, checked.stderr).toBe(0);

    expect(scaffold(options).changes).toEqual(paths.map((path) => ({ path, action: 'kept' })));
    expect(contents()).toEqual(written);
  });

  it('leaves a scaffolded project passing the engine check', () => {
    const root = temp();
    scaffold({ root, areas: areasForShape('both'), seed: true, version: '9.9.9' });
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
