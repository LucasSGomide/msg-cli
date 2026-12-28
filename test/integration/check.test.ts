import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { run } from '../../src/cli';
import { readVersion } from '../../src/version';

const EMAIL = 'ada@work.example';

let root: string;
let home: string;
let project: string;
let repo: string;

beforeEach(async () => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'msg-check-')));
  vi.stubEnv('HOME', join(root, 'user'));
  vi.stubEnv('MSG_HOMES', join(root, 'homes'));
  vi.stubEnv('GIT_CONFIG_GLOBAL', join(root, 'gitconfig'));
  vi.stubEnv('GIT_CONFIG_NOSYSTEM', '1');

  repo = join(root, 'code', 'shop');
  mkdirSync(join(repo, 'src'), { recursive: true });
  git(repo, 'init', '--quiet', '--initial-branch=trunk');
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

describe('msg check', () => {
  it("reports on the project.yml of the repository's project", async () => {
    const result = await msg(repo, 'check');

    expect(result).toMatchObject({ code: 0, err: '' });
    const lines = result.out.trimEnd().split('\n');
    expect(lines.slice(0, 2)).toEqual([`  msg_version -> ${readVersion()}`, '  target -> trunk']);
    const paths = lines.filter((line) => /^ {2}(structure|standards|areas)\./.test(line));
    expect(paths.map((line) => line.trim().split(' ')[0])).toEqual([
      'structure.roadmap',
      'structure.tasks',
      'standards.naming',
      'standards.architecture',
      'standards.stack',
      'standards.design',
    ]);
    for (const line of paths) expect(line).toMatch(/ {2}ok$/);
    expect(lines.filter((line) => line.startsWith('  project.'))).toEqual([
      '  project.start -> linked',
      '  project.parts -> none',
      '  project.auth -> no',
      '  project.database -> none',
      '  project.yml is consistent',
    ]);
    expect(lines.indexOf('  project.start -> linked')).toBe(lines.indexOf(paths.at(-1)!) + 1);
    expect(result.out).not.toContain('note:');
  });

  it('reports on the project when run inside the project folder', async () => {
    const manifest = join(project, 'project.yml');
    const text = readFileSync(manifest, 'utf8');
    writeFileSync(manifest, text.replace(/^msg_version: .*$/m, 'msg_version: 9.9.9'));
    const previous = process.cwd();
    // The working folder has to move for real: a relative read ignores a mocked `process.cwd`.
    process.chdir(join(project, 'docs'));
    try {
      const result = await msg(join(project, 'docs'), 'check');

      expect(result).toMatchObject({ code: 0, err: '' });
      expect(result.out).toContain('  msg_version -> 9.9.9\n');
    } finally {
      process.chdir(previous);
    }
  });

  it('reports on the project when given --root', async () => {
    const expected = await msg(repo, 'check');

    expect(await msg(root, 'check', '--root', join(repo, 'src'))).toEqual(expected);
    expect(expected.code).toBe(0);
  });

  it('marks a standards doc that does not exist MISSING', async () => {
    rmSync(join(project, 'docs/naming.md'));

    const result = await msg(repo, 'check');

    expect(result.code).toBe(1);
    expect(result.out).toContain('  standards.naming -> docs/naming.md  MISSING\n');
  });

  it('fails on a command of the build block that no shell can read', async () => {
    const manifest = join(project, 'project.yml');
    writeFileSync(manifest, `${readFileSync(manifest, 'utf8')}  checks: sh -c "npm test\n`);

    const result = await msg(repo, 'check');

    expect(result.code).toBe(1);
    expect(result.err).toMatch(/^error: build\.checks .*\n$/);
  });

  describe('on a manifest written before the four standards docs', () => {
    const NOTE =
      '  note: this project holds the old rule docs — /msg:improve brings it to the four standards docs\n';
    const old = (areas: string) =>
      writeFileSync(
        join(project, 'project.yml'),
        `msg_version: 0.4.0\n\nstructure:\n  roadmap: docs/roadmap/\n\n${areas}`,
      );

    it('reads the areas, and says how to move to the standards docs', async () => {
      old('areas:\n  Naming: docs/naming.md\n');

      const result = await msg(repo, 'check');

      expect(result).toMatchObject({ code: 0, err: '' });
      expect(result.out).toContain('  target -> not recorded\n');
      expect(result.out).toContain('  areas.Naming -> docs/naming.md  ok\n');
      expect(result.out).toContain(NOTE);
      expect(result.out).not.toContain('  project.start');
    });

    it('still fails on an area whose doc does not exist', async () => {
      old('areas:\n  Naming: docs/naming.md\n  Back-end: docs/back-end.md\n');

      const result = await msg(repo, 'check');

      expect(result.code).toBe(1);
      expect(result.out).toContain('  areas.Back-end -> docs/back-end.md  MISSING\n');
      expect(result.out).toContain(NOTE);
    });

    it('says nothing of the old docs once the manifest names the standards', async () => {
      old('standards:\n  naming: docs/naming.md\n\nareas:\n  Stack: docs/stack.md\n');

      const result = await msg(repo, 'check');

      expect(result.code).toBe(0);
      expect(result.out).toContain('  standards.naming -> docs/naming.md  ok\n');
      expect(result.out).toContain('  areas.Stack -> docs/stack.md  ok\n');
      expect(result.out).not.toContain('note:');
    });
  });

  it('refuses a project.yml outside every home and registered repository', async () => {
    const loose = join(root, 'loose');
    mkdirSync(loose);
    writeFileSync(join(loose, 'project.yml'), 'msg_version: 0.3.0\n');

    expect(await msg(loose, 'check')).toEqual({
      code: 1,
      out: '',
      err: `error: ${loose} is not in a git repository — cd into a registered repository, or into a project folder of a home\n`,
    });
  });
});
