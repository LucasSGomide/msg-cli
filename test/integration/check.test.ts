import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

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

  it.each([
    ['nothing', ''],
    ['a folder', ' docs'],
  ])('fails on a standard that names %s', async (_, value) => {
    const manifest = join(project, 'project.yml');
    const text = readFileSync(manifest, 'utf8');
    writeFileSync(manifest, text.replace(/^ {2}stack:.*$/m, `  stack:${value}`));

    const result = await msg(repo, 'check');

    expect(result.code).toBe(1);
    expect(result.out).toMatch(/^ {2}problem {2}.*standards\.stack/m);
  });

  it('fails on a command of the build block that no shell can read', async () => {
    const manifest = join(project, 'project.yml');
    writeFileSync(manifest, `${readFileSync(manifest, 'utf8')}  checks: sh -c "npm test\n`);

    const result = await msg(repo, 'check');

    expect(result.code).toBe(1);
    expect(result.out).toMatch(/^ {2}problem {2}build\.checks /m);
    expect(result.err).toMatch(/^error: .*\n$/);
  });

  const write = (path: string, text: string) => {
    mkdirSync(dirname(join(project, path)), { recursive: true });
    writeFileSync(join(project, path), text);
  };
  /** An item written by hand, and a task of it with one box. */
  const item = (slug: string, status: string, box: ' ' | 'x', cites: [string, string]) => {
    const number = slug.slice(0, 2);
    write(
      `docs/roadmap/${slug}/README.md`,
      `# ${number} — Item\n\n**Depends on:** — · **Status:** ${status}\n\nIt follows ${cites[0]}.\n`,
    );
    write(
      `docs/tasks/${slug}/01-task.md`,
      `# 01 — Task\n\n**Tier:** standard\n\n## Acceptance criteria\n\n- [${box}] It follows ${cites[1]}.\n`,
    );
  };

  describe('on the rules of the standards docs', () => {
    /** A standards doc whose first lines show how a rule is cited, as the docs of msg do. */
    const doc = (title: string, ...lines: string[]) =>
      `# ${title}\n\nCite a rule by its id, as \`A-99\`.\n\n## Rules\n\n${lines.join('\n')}\n`;
    const problems = async () => {
      const { code, out, err } = await msg(repo, 'check');
      const found = out.split('\n').filter((line) => line.startsWith('  problem  '));
      expect(code).toBe(found.length > 0 ? 1 : 0);
      expect(err).toMatch(found.length > 0 ? /^error: .*\n$/ : /^$/);
      return found;
    };

    beforeEach(() => {
      write('docs/architecture.md', doc('Architecture', '- **A-1** One.', '- **A-2** Two.'));
      write('docs/stack.md', doc('Stack', '- **S-1** One, which A-1 asks for.'));
    });

    it('names an id that is defined twice, in one doc or in two', async () => {
      write('docs/stack.md', doc('Stack', '- **S-1** One.', '- **S-1** Again.', '- **A-2** Two.'));

      const found = await problems();

      expect(found).toHaveLength(2);
      expect(found[0]).toMatch(/docs\/architecture\.md line 8 .*docs\/stack\.md line 9.*A-2/);
      expect(found[1]).toMatch(/docs\/stack\.md line 7 .*docs\/stack\.md line 8.*S-1/);
    });

    it('names a line that starts like a rule and is none, and not each place that cites it', async () => {
      write(
        'docs/stack.md',
        doc('Stack', '- **S-1** One, as S-12.', '- **S-2 Two.** Bold.', '- **S12** No hyphen.'),
      );

      expect(await problems()).toEqual([
        expect.stringContaining('docs/stack.md line 8'),
        expect.stringContaining('docs/stack.md line 9'),
      ]);
    });

    it('names an id that a standards doc, an open item or an open task cites and none defines', async () => {
      write('docs/stack.md', doc('Stack', '- **S-1** One, which A-7 asks for.'));
      item('01-open', 'not-started', ' ', ['N-7', 'D-7']);

      expect(await problems()).toEqual([
        expect.stringMatching(/docs\/stack\.md .*A-7/),
        expect.stringMatching(/docs\/roadmap\/01-open\/README\.md .*N-7/),
        expect.stringMatching(/docs\/tasks\/01-open\/01-task\.md .*D-7/),
      ]);
    });

    it('leaves history alone: an item that is done, and a task that is ticked', async () => {
      item('01-done', 'done', 'x', ['A-7', 'S-7']);
      item('02-half', 'in-progress', 'x', ['A-1', 'S-7']);
      write(
        'docs/tasks/02-half/02-open.md',
        '# 02 — Open\n\n**Tier:** light\n\n## Acceptance criteria\n\n- [ ] It follows A-2.\n',
      );

      expect(await problems()).toEqual([]);
    });

    it('does not judge what is cited while a standards doc is missing', async () => {
      item('01-open', 'not-started', ' ', ['A-1', 'S-1']);
      rmSync(join(project, 'docs/stack.md'));

      expect(await problems()).toEqual([expect.stringContaining('standards.stack')]);
    });

    it('says in one problem that it cannot read an item, and still judges the standards docs', async () => {
      write('docs/roadmap/01-broken/README.md', 'No title here.\n');
      write('docs/stack.md', doc('Stack', '- **S-1** One, which A-7 asks for.'));

      expect(await problems()).toEqual([
        expect.stringMatching(/docs\/stack\.md .*A-7/),
        expect.stringContaining('01-broken'),
      ]);
    });

    it('notes a doc of more than 230 lines, and does not fail', async () => {
      const rules = (count: number) => Array.from({ length: count }, (_, n) => `- **N-${n}** One.`);
      write('docs/naming.md', doc('Naming', ...rules(224)));
      expect((await msg(repo, 'check')).out).not.toContain('note:');

      write('docs/naming.md', doc('Naming', ...rules(225)));

      const { code, out, err } = await msg(repo, 'check');
      expect({ code, err }).toEqual({ code: 0, err: '' });
      expect(out).toMatch(/^ {2}note: docs\/naming\.md .*231/m);
    });

    it('prints the problems and the notes as JSON, and keeps the exit code', async () => {
      const manifest = join(project, 'project.yml');
      expect(JSON.parse((await msg(repo, 'check', '--json')).out)).toEqual({
        problems: [],
        notes: [],
      });
      const text = readFileSync(manifest, 'utf8');
      writeFileSync(manifest, text.replace(/^build:.*$/m, 'autopilot:\n  checks: npm test'));
      write('docs/stack.md', doc('Stack', '- **S-1** One, which A-7 asks for.'));

      const { code, out, err } = await msg(repo, 'check', '--json');

      expect(code).toBe(1);
      expect(err).toMatch(/^error: .*\n$/);
      expect(JSON.parse(out)).toEqual({
        problems: [expect.stringContaining('A-7')],
        notes: [expect.stringContaining('autopilot')],
      });
    });
  });

  describe('on a manifest written before the four standards docs', () => {
    const NOTE =
      '  note: this project holds the old rule docs — /msg:improve brings it to the four standards docs\n';
    const old = (areas: string) =>
      writeFileSync(
        join(project, 'project.yml'),
        `msg_version: 0.4.0\n\nstructure:\n  roadmap: docs/roadmap/\n\n${areas}`,
      );

    it('reads the areas, judges no rule, and says how to move to the standards docs', async () => {
      old('areas:\n  Naming: docs/naming.md\n');
      item('01-open', 'not-started', ' ', ['A-7', 'S-7']);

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
      write('docs/stack.md', '# Stack\n\n- **S-1** One.\n- **S-1** Again.\n');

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

describe('msg check, the account behind origin', () => {
  it('notes an address of another account, whatever this session alone tells git', async () => {
    await msg(root, 'init', 'work', '--gh-account', 'ada-work');
    const homeYml = join(home, 'home.yml');
    const text = readFileSync(homeYml, 'utf8');
    writeFileSync(homeYml, text.replace(/^( {2}email: .*)$/m, '$1\n  sshHost: github-work'));
    git(repo, 'remote', 'add', 'origin', 'git@github.com:acme/shop.git');
    vi.stubEnv('GIT_CONFIG_COUNT', '1');
    vi.stubEnv('GIT_CONFIG_KEY_0', 'url.git@github-work:.insteadOf');
    vi.stubEnv('GIT_CONFIG_VALUE_0', 'git@github.com:');

    const { code, out } = await msg(repo, 'check');

    expect(code).toBe(0);
    expect(out).toContain(`  note: origin of ${repo} goes through github.com, not the SSH alias`);
  });
});
