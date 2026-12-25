import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { run } from '../../src/cli';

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
  git(repo, 'init', '--quiet');
  git(repo, 'config', 'user.name', 'Ada');
  git(repo, 'config', 'user.email', EMAIL);
  git(repo, 'commit', '--quiet', '--allow-empty', '--message', 'first');

  home = join(root, 'homes', 'work');
  project = join(home, 'shop');
  await msg(root, 'init', 'work', '--git-name', 'Ada', '--git-email', EMAIL, '-y');
  await msg(home, 'add-repo', repo, '-y');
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
    const paths = lines.filter((line) => /^ {2}(structure|areas)\./.test(line));
    expect(paths.map((line) => line.trim().split(' ')[0])).toEqual([
      'structure.roadmap',
      'structure.tasks',
      'structure.explorations',
      'structure.ditched',
      'areas.Design',
      'areas.Naming',
    ]);
    for (const line of paths) expect(line).toMatch(/ {2}ok$/);
    expect(lines.at(-1)).toBe('  project.yml is consistent');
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

  it('marks a rule doc that does not exist MISSING', async () => {
    rmSync(join(project, 'docs/naming.md'));

    const result = await msg(repo, 'check');

    expect(result.code).toBe(1);
    expect(result.out).toContain('  areas.Naming -> docs/naming.md  MISSING\n');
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
