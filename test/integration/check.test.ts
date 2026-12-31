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
    for (const line of paths.slice(2)) expect(line).toMatch(/ {2}ok$/);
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

  it('says none yet of a folder of structure that is not there, and passes', async () => {
    const manifest = join(project, 'project.yml');
    const text = readFileSync(manifest, 'utf8');
    writeFileSync(
      manifest,
      text.replace(
        /^structure:$/m,
        'structure:\n  explorations: docs/explorations/\n  ditched: docs/ditched/',
      ),
    );

    const result = await msg(repo, 'check');

    expect(result).toMatchObject({ code: 0, err: '' });
    for (const name of ['roadmap', 'tasks', 'explorations', 'ditched']) {
      expect(result.out).toContain(`  structure.${name} -> docs/${name}/  none yet\n`);
    }
    expect(result.out).not.toContain('note:');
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

  const problems = async () => {
    const { code, out, err } = await msg(repo, 'check');
    const found = out.split('\n').filter((line) => line.startsWith('  problem  '));
    expect(code).toBe(found.length > 0 ? 1 : 0);
    expect(err).toMatch(found.length > 0 ? /^error: .*\n$/ : /^$/);
    return found;
  };

  describe('on the rules of the standards docs', () => {
    /** A standards doc whose first lines show how a rule is cited, as the docs of msg do. */
    const doc = (title: string, ...lines: string[]) =>
      `# ${title}\n\nCite a rule by its id, as \`A-99\`.\n\n## Rules\n\n${lines.join('\n')}\n`;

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

    it('says in one problem that it cannot read an item, and still judges the rest', async () => {
      item('01-broken', 'someday', ' ', ['A-1', 'A-1']);
      item('02-open', 'not-started', ' ', ['N-7', 'A-1']);
      const other = 'docs/roadmap/02-open/README.md';
      write(other, readFileSync(join(project, other), 'utf8').replace('on:** —', 'on:** 09'));

      expect(await problems()).toEqual([
        expect.stringMatching(/docs\/roadmap\/02-open\/README\.md .*N-7/),
        expect.stringMatching(/docs\/roadmap\/01-broken\/README\.md.*someday/),
        expect.stringMatching(/docs\/roadmap\/02-open\/README\.md.* 09/),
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

  describe('on the items and the tasks', () => {
    const doc = (slug: string, deps = '—', status = 'not-started') =>
      write(
        `docs/roadmap/${slug}/README.md`,
        `# ${slug.slice(0, 2)} — Item\n\n**Depends on:** ${deps} · **Status:** ${status}\n`,
      );
    const task = (path: string, box: ' ' | 'x', says = 'One.') =>
      write(
        `docs/tasks/${path}`,
        `# 01 — Task\n\n**Tier:** standard\n\n## Acceptance criteria\n\n- [${box}] ${says}\n`,
      );

    it('names the document of each item with a dependency that is wrong', async () => {
      doc('01-word', 'later');
      doc('02-ghost', '09');
      doc('03-self', '03');
      doc('04-early', '01', 'done');

      expect(await problems()).toEqual([
        expect.stringMatching(/docs\/roadmap\/01-word\/README\.md.*later/),
        expect.stringMatching(/docs\/roadmap\/02-ghost\/README\.md.* 09/),
        expect.stringMatching(/docs\/roadmap\/03-self\/README\.md.*itself/),
        expect.stringMatching(/docs\/roadmap\/04-early\/README\.md.* 01/),
      ]);
    });

    it('names a folder with no document, an item in a single file, and a number used twice', async () => {
      write('docs/roadmap/01-empty/notes.md', 'A note.\n');
      doc('02-one');
      doc('02-two');
      write('docs/roadmap/03-old.md', '# 03 — Old\n\n**Status:** not-started\n');

      expect(await problems()).toEqual([
        expect.stringContaining('docs/roadmap/01-empty'),
        expect.stringMatching(/docs\/roadmap\/02-two\/README\.md.*02-one/),
        expect.stringContaining('docs/roadmap/03-old.md'),
      ]);
    });

    it('names a task folder with no item or with another name, and a task with no criteria', async () => {
      doc('01-renamed');
      task('01-old-name/01-task.md', ' ');
      doc('02-open');
      write('docs/tasks/02-open/01-bare.md', '# 01 — Bare\n\n**Tier:** light\n');
      task('09-gone/01-task.md', ' ');

      expect(await problems()).toEqual([
        expect.stringMatching(/docs\/tasks\/01-old-name.*01-renamed/),
        expect.stringContaining('docs/tasks/02-open/01-bare.md'),
        expect.stringContaining('docs/tasks/09-gone'),
      ]);
    });

    it('names msg sync for a status that its tasks do not give, and does not write it', async () => {
      doc('01-ticked');
      doc('02-planning', '—', 'planning');
      doc('03-parked', '—', 'parked');
      for (const slug of ['01-ticked', '02-planning', '03-parked']) task(`${slug}/01-task.md`, 'x');
      const path = join(project, 'docs/roadmap/01-ticked/README.md');
      const before = readFileSync(path, 'utf8');

      expect(await problems()).toEqual([
        expect.stringMatching(/docs\/roadmap\/01-ticked\/README\.md.*msg sync/),
      ]);
      expect(readFileSync(path, 'utf8')).toBe(before);
    });

    it('holds what is wrong with an item in the JSON', async () => {
      doc('01-ghost', '09');

      expect(JSON.parse((await msg(repo, 'check', '--json')).out)).toEqual({
        problems: [expect.stringContaining('docs/roadmap/01-ghost/README.md')],
        notes: [],
      });
    });

    it('says in one problem that it cannot read a task, and still judges the rest', async () => {
      doc('01-open');
      write('docs/tasks/01-open/01-broken.md', 'No title here.\n');
      task('01-open/02-task.md', ' ', 'It follows A-7.');
      doc('02-ghost', '09');

      expect(await problems()).toEqual([
        expect.stringMatching(/docs\/tasks\/01-open\/02-task\.md .*A-7/),
        expect.stringContaining('docs/tasks/01-open/01-broken.md'),
        expect.stringContaining('docs/roadmap/02-ghost/README.md'),
      ]);
    });

    it('says nothing of what only follows from a document it left out', async () => {
      doc('01-broken', '—', 'someday');
      task('01-broken/01-task.md', ' ');
      doc('02-after', '01');
      doc('03-one');
      doc('03-two');
      task('03-two/01-task.md', 'x');
      write('docs/roadmap/04-empty/notes.md', 'A note.\n');
      task('04-empty/01-task.md', ' ');
      doc('05-after', '04');
      doc('06-half');
      task('06-half/01-task.md', 'x');
      write('docs/tasks/06-half/02-broken.md', 'No title here.\n');

      expect(await problems()).toEqual([
        expect.stringContaining('docs/roadmap/01-broken/README.md'),
        expect.stringContaining('docs/roadmap/03-two/README.md'),
        expect.stringContaining('docs/roadmap/04-empty'),
        expect.stringContaining('docs/tasks/06-half/02-broken.md'),
      ]);
    });

    it('notes a roadmap folder of another name that is not there, and passes', async () => {
      const manifest = join(project, 'project.yml');
      const text = readFileSync(manifest, 'utf8');
      writeFileSync(manifest, text.replace('roadmap: docs/roadmap/', 'roadmap: docs/raodmap/'));
      task('01-open/01-task.md', ' ');

      expect(await problems()).toEqual([]);
      expect((await msg(repo, 'check')).out).toMatch(/^ {2}note: .*docs\/raodmap\//m);
    });

    it('finds what is wrong with an item, and nothing in the old table files', async () => {
      doc('01-ghost', '09');
      task('01-ghost/01-task.md', ' ');
      write('docs/roadmap/README.md', '# Roadmap\n\n## Ready\n\n_(none)_\n');
      write('docs/tasks/README.md', 'No table at all.\n');
      write('docs/tasks/01-ghost/README.md', 'No table at all.\n');

      expect(await problems()).toEqual([
        expect.stringContaining('docs/roadmap/01-ghost/README.md'),
      ]);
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
