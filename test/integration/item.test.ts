import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { sectionsOf } from '../../src/core/item';
import { readState } from '../../src/core/state';
import { ADA, NOW, planningProject, type PlanningProject } from '../tools/planning-project';

const TITLE = 'Share a list by link';
const SLUG = '01-share-a-list-by-link';
const DOC = `docs/roadmap/${SLUG}/README.md`;

let p: PlanningProject;

beforeEach(async () => {
  p = await planningProject();
});

afterEach(() => p.remove());

const usageError = { code: 2, out: [], err: expect.stringMatching(/^error: .*\n$/) };
const refusal = { code: 1, out: [], err: expect.stringMatching(/^error: .*\n$/) };

describe('msg item new', () => {
  it('opens the first item as 01, with its document and its state, and says what is due', async () => {
    const result = await p.msg(p.repo, 'item', 'new', TITLE);

    expect(result).toMatchObject({ code: 0, err: '' });
    expect(result.out.slice(0, 3)).toEqual([
      'item 01',
      `created ${join(p.project, DOC)}`,
      `01 — ${TITLE}`,
    ]);
    expect(result.out.slice(2)).toEqual((await p.msg(p.repo, 'next', '01')).out);
    expect(readState(join(p.project, 'docs/roadmap', SLUG))).toEqual({
      version: 1,
      item: '01',
      kind: 'feature',
      opened: NOW,
      steps: {},
    });
  });

  it('writes the title, a header that says planning, and eight empty sections', async () => {
    await p.msg(p.repo, 'item', 'new', TITLE);

    const text = p.read(DOC);
    expect(text.split('\n').slice(0, 3)).toEqual([
      `# 01 — ${TITLE}`,
      '',
      '**Kind:** feature · **Depends on:** — · **Status:** planning',
    ]);
    expect(sectionsOf(text).map(({ title, text }) => [title, text])).toEqual([
      ['Problem', ''],
      ['User needs', ''],
      ['Requirements', ''],
      ['Out of scope', ''],
      ['Design', ''],
      ['Rules', ''],
      ['Work', ''],
      ['Decisions', ''],
    ]);
  });

  it('puts the item in the roadmap table, so that the tables are up to date', async () => {
    await p.msg(p.repo, 'item', 'new', TITLE);

    expect(p.read('docs/roadmap/README.md')).toContain(`[01](${SLUG}/README.md)`);
    expect((await p.msg(p.repo, 'sync', '--check')).code).toBe(0);
  });

  it('commits the item in the home as the home commits, and leaves the home clean', async () => {
    const before = p.commits().length;

    await p.msg(p.repo, 'item', 'new', TITLE);

    expect(p.commits()).toHaveLength(before + 1);
    expect(p.commits()[0]).toBe(`${ADA}|docs: open item 01, ${TITLE}`);
    expect(p.git(p.home, 'status', '--porcelain')).toBe('');
    expect(p.git(p.home, 'show', '--name-only', '--format=', 'HEAD').split('\n').sort()).toEqual([
      'shop/docs/roadmap/01-share-a-list-by-link/README.md',
      'shop/docs/roadmap/01-share-a-list-by-link/state.json',
      'shop/docs/roadmap/README.md',
    ]);
  });

  it('commits nothing else that is changed in the home, and pushes nothing', async () => {
    const remote = join(p.root, 'remote.git');
    p.git(p.root, 'init', '--quiet', '--bare', remote);
    p.git(p.home, 'remote', 'add', 'origin', remote);
    p.git(p.home, 'push', '--quiet', '--no-verify', 'origin', 'HEAD:refs/heads/main');
    const pushed = p.git(remote, 'rev-parse', 'refs/heads/main');
    await p.msg(p.repo, 'item', 'new', 'Another item');
    p.write('docs/architecture.md', 'A rule a person staged.\n');
    p.git(p.home, 'add', 'shop/docs/architecture.md');
    p.write('docs/naming.md', 'A rule a person is still writing.\n');
    p.edit(
      'docs/roadmap/01-another-item/README.md',
      '## Problem\n',
      '## Problem\n\nHalf a thought.\n',
    );

    await p.msg(p.repo, 'item', 'new', TITLE);

    expect(p.git(p.home, 'status', '--porcelain').split('\n')).toEqual([
      'M  shop/docs/architecture.md',
      ' M shop/docs/naming.md',
      ' M shop/docs/roadmap/01-another-item/README.md',
    ]);
    expect(p.git(remote, 'rev-parse', 'refs/heads/main')).toBe(pushed);
    expect(p.git(p.home, 'rev-parse', 'HEAD')).not.toBe(pushed);
  });

  it('takes the kind and the items it depends on', async () => {
    await p.msg(p.repo, 'item', 'new', 'First');
    await p.msg(p.repo, 'item', 'new', 'Second');

    const result = await p.msg(
      p.repo,
      ...['item', 'new', 'Set the project up', '--kind', 'setup', '--depends-on', '2, 01'],
    );

    expect(result.code).toBe(0);
    expect(p.read('docs/roadmap/03-set-the-project-up/README.md').split('\n')[2]).toBe(
      '**Kind:** setup · **Depends on:** 02, 01 · **Status:** planning',
    );
    expect(readState(join(p.project, 'docs/roadmap/03-set-the-project-up'))?.kind).toBe('setup');
    expect((await p.msg(p.repo, 'sync', '--check')).code).toBe(0);
  });

  it('counts the number a title carries, when a hand gave an item another than its folder has', async () => {
    p.write(
      'docs/roadmap/01-first/README.md',
      '# 02 — First, titled two\n\n**Depends on:** — · **Status:** not-started\n',
    );

    const result = await p.msg(p.repo, 'item', 'new', 'Second');

    expect(result).toMatchObject({ code: 0, err: '' });
    expect(result.out[0]).toBe('item 03');
    expect((await p.msg(p.repo, 'sync', '--check')).code).toBe(0);
  });

  it('writes the title without the spaces around it', async () => {
    await p.msg(p.repo, 'item', 'new', `  ${TITLE}  `);

    expect(p.read(DOC)).toMatch(new RegExp(`^# 01 — ${TITLE}\n`));
  });

  it.each([
    ['from a folder of the repository', () => ({ cwd: join(p.repo, 'src'), args: [] })],
    ['from the folder of the project', () => ({ cwd: join(p.project, 'docs'), args: [] })],
    ['given --root', () => ({ cwd: p.root, args: ['--root', p.repo] })],
  ])('opens the item when run %s', async (_, place) => {
    mkdirSync(join(p.repo, 'src'), { recursive: true });
    const { cwd, args } = place();

    expect((await p.msg(cwd, 'item', 'new', TITLE, ...args)).code).toBe(0);
    expect(existsSync(join(p.project, DOC))).toBe(true);
  });

  it.each([
    ['no title', ['item', 'new']],
    ['a title with no letter and no digit', ['item', 'new', '— ! —']],
    ['a title of two lines', ['item', 'new', 'Share\na list']],
    ['a title that would add a cell to the tables', ['item', 'new', 'Share | a list']],
    ['two titles', ['item', 'new', 'Share', 'a list']],
    ['an unknown kind', ['item', 'new', TITLE, '--kind', 'epic']],
    ['a hotfix, which is never planned', ['item', 'new', TITLE, '--kind', 'hotfix']],
    ['a dependency that is no number', ['item', 'new', TITLE, '--depends-on', 'auth']],
    ['no action', ['item']],
    ['an unknown action', ['item', 'open', TITLE]],
  ])('exits 2 and writes nothing, given %s', async (_, args) => {
    const before = p.snapshot();

    expect(await p.msg(p.repo, ...args)).toEqual(usageError);
    expect(p.snapshot()).toEqual(before);
  });

  it('refuses a dependency on a number no item has, and writes nothing', async () => {
    await p.msg(p.repo, 'item', 'new', 'First');
    const before = p.snapshot();

    expect(await p.msg(p.repo, 'item', 'new', TITLE, '--depends-on', '01,07')).toEqual(refusal);
    expect(p.snapshot()).toEqual(before);
  });

  it('refuses when the engine cannot read the docs, and writes nothing', async () => {
    p.write('docs/roadmap/01-broken/README.md', 'No title here.\n');
    const before = p.snapshot();

    expect(await p.msg(p.repo, 'item', 'new', TITLE)).toEqual(refusal);
    expect(p.snapshot()).toEqual(before);
  });

  it('refuses a folder that belongs to no project', async () => {
    expect(await p.msg(p.root, 'item', 'new', TITLE)).toEqual(refusal);
  });

  it('leaves no item when git refuses the commit, so that a second try opens one item', async () => {
    // As where a commit is signed and nobody can sign.
    p.git(p.home, 'config', 'gpg.program', 'false');
    p.git(p.home, 'config', 'commit.gpgsign', 'true');
    const before = p.snapshot();

    const result = await p.msg(p.repo, 'item', 'new', TITLE);

    expect(result).toEqual(refusal);
    expect(result.err).toContain(p.home);
    expect(p.snapshot()).toEqual(before);
    expect(p.git(p.home, 'status', '--porcelain')).toBe('');

    p.git(p.home, 'config', 'commit.gpgsign', 'false');
    expect((await p.msg(p.repo, 'item', 'new', TITLE)).out[0]).toBe('item 01');
    expect((await p.msg(p.repo, 'next')).out[0]).toBe(`01 — ${TITLE}`);
  });

  it('refuses before it writes when the home names nobody to commit as', async () => {
    writeFileSync(join(p.home, 'home.yml'), 'name: work\n');
    const before = p.snapshot();

    expect(await p.msg(p.repo, 'item', 'new', TITLE)).toEqual(refusal);
    expect(p.snapshot()).toEqual(before);
  });
});
