import { readdirSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { sectionsOf } from '../../src/core/item';
import {
  breakHome,
  build,
  code,
  commit,
  due,
  fill,
  head,
  must,
  p,
  project,
  refusal,
  state,
  task,
  tools,
} from '../tools/build-session';
import { ADA, LATER } from '../tools/planning-project';

afterEach(() => p.remove());

const TITLE = 'Links of a deleted list still open';
const SLUG = '01-links-of-a-deleted-list-still-open';
const DOC = `docs/roadmap/${SLUG}/README.md`;
const FILE = `docs/tasks/${SLUG}/${SLUG}.md`;
const BRANCH = `hotfix/${SLUG}`;

const hotfix = (...args: string[]) => p.msg(p.repo, 'hotfix', ...args);

const fillDoc = () =>
  fill(DOC, {
    Problem: 'A link opens a list its owner deleted, since the last release.',
    Cause: 'Nothing reads whether the list is deleted.',
    Fix: 'A link of a deleted list is refused.',
  });
const fillTask = () =>
  fill(FILE, {
    Context: 'A link opens a list its owner deleted.',
    'Acceptance criteria': '- [ ] A link of a deleted list opens nothing.',
    References: '- `src/links.js`',
  });

describe('msg hotfix new', () => {
  it('refuses a project that names no test or no check, and a repository with changes, and opens nothing', async () => {
    await project({ test: null });
    const before = p.snapshot();
    expect(await hotfix('new', TITLE)).toEqual({
      ...refusal,
      err: expect.stringContaining('build.test'),
    });

    p.edit('project.yml', 'build:\n', `build:\n  test: node ${tools('run.js')}\n`);
    p.edit('project.yml', /^ {2}checks: .*\n/m, '');
    expect(await hotfix('new', TITLE)).toEqual({
      ...refusal,
      err: expect.stringContaining('build.checks'),
    });

    p.edit('project.yml', 'build:\n', `build:\n  checks: node ${tools('check.js')} types\n`);
    code('notes.txt', 'mine\n');
    expect(await hotfix('new', TITLE)).toEqual({
      ...refusal,
      err: expect.stringContaining('uncommitted changes'),
    });
    expect(p.snapshot().map((line) => line.split(' ')[0])).toEqual(
      before.map((line) => line.split(' ')[0]),
    );
  });

  it('opens an item of the kind hotfix with one task, commits both, and asks for its problem', async () => {
    await project();

    const result = await hotfix('new', TITLE);

    expect(result).toEqual({
      code: 0,
      out: [join(p.project, DOC), join(p.project, FILE), 'fill them in, then: msg hotfix ready 01'],
      err: '',
    });
    const text = p.read(DOC);
    expect(text.split('\n').slice(0, 3)).toEqual([
      `# 01 — ${TITLE}`,
      '',
      '**Kind:** hotfix · **Depends on:** — · **Status:** not-started',
    ]);
    expect(sectionsOf(text).map(({ title }) => title)).toEqual([
      'Problem',
      'Cause',
      'Fix',
      'Decisions',
    ]);
    expect(p.read(FILE)).toContain('**Kind:** fix');
    expect(readdirSync(join(p.project, `docs/tasks/${SLUG}`))).toEqual([`${SLUG}.md`]);
    expect(state()).toMatchObject({ kind: 'hotfix', steps: {} });
    expect(p.commits()[0]).toBe(`${ADA}|docs: open hotfix 01, ${TITLE}`);
    expect(p.git(p.home, 'status', '--porcelain')).toBe('');
    expect((await p.msg(p.repo, 'check')).code).toBe(0);
    expect((await p.msg(p.repo, 'next', '01')).out.slice(1, 3)).toEqual([
      'step  problem (1 of 2)',
      'do    /msg:hotfix 01',
    ]);
  });

  it('opens nothing when the home cannot commit', async () => {
    await project();
    const before = p.snapshot();
    breakHome();

    expect(await hotfix('new', TITLE)).toEqual(refusal);

    expect(p.snapshot()).toEqual(before);
  });

  it('is never asked for a planning step', async () => {
    await project();
    must(await hotfix('new', TITLE));

    for (const args of [
      ['done', '01', 'idea'],
      ['done', '01', 'problem'],
      ['task', 'new', '01', 'More'],
    ]) {
      expect(await p.msg(p.repo, ...args)).toEqual({
        ...refusal,
        err: expect.stringMatching(/msg (hot)?fix (ready|new) 01/),
      });
    }
    expect(await build()).toEqual({ ...refusal, err: expect.stringContaining('step problem') });
  });
});

describe('msg hotfix ready', () => {
  it('refuses a hotfix whose document or task is not filled in, and lists why', async () => {
    await project();
    must(await hotfix('new', TITLE));
    fillTask();
    const before = p.snapshot();

    const result = await hotfix('ready', '01');

    expect(result).toMatchObject({ code: 1, err: expect.stringMatching(/^error: .*\n$/) });
    expect(result.out).toEqual(
      ['Problem', 'Cause', 'Fix'].map((title) => expect.stringContaining(`## ${title}`)),
    );
    expect(p.snapshot()).toEqual(before);

    fillDoc();
    p.edit(FILE, '- [ ] A link', '- [x] A link');
    expect(await hotfix('ready', '01')).toMatchObject({
      code: 1,
      out: [expect.stringContaining('ticked')],
    });
    p.edit(FILE, '- [x] A link', '- [ ] A link');
    p.edit(FILE, '**Kind:** fix', '**Kind:** docs');
    expect(await hotfix('ready', '01')).toMatchObject({ code: 1, err: refusal.err });
    expect(state().steps).toEqual({});
  });

  it('records the problem and starts the branch of the hotfix from the target branch', async () => {
    await project();
    const main = head();
    p.git(p.repo, 'checkout', '--quiet', '-b', 'other');
    commit('other.txt', 'other\n');
    must(await hotfix('new', TITLE));
    fillDoc();
    fillTask();

    code('notes.txt', 'mine\n');
    expect(await hotfix('ready', '01')).toEqual(refusal);
    expect(state().steps).toEqual({});
    p.git(p.repo, 'clean', '--quiet', '--force');

    const result = must(await hotfix('ready', '01'));

    expect(p.commits()[0]).toBe(`${ADA}|docs: item 01, problem done`);
    expect(p.git(p.home, 'show', `HEAD:shop/${FILE}`)).toContain('opens nothing');
    expect(p.git(p.repo, 'branch', '--show-current')).toBe(BRANCH);
    expect(head()).toBe(main);
    expect(result.out).toEqual((await build()).out);
    expect((await p.msg(p.repo, 'status')).out).toEqual([
      `01 — ${TITLE}  ·  build · task 01 of 01  ·  /msg:build 01`,
    ]);

    expect(await hotfix('ready', '01')).toEqual(refusal);

    // Its test must be seen to fail: a change of tests alone is no hotfix.
    await due();
    code('test/links.test.js', '// passes\n');
    must(await build('--done', 'implement'));
    expect(task().attempts[0]).toMatchObject({ outcome: 'not red' });
  });

  it('builds no hotfix whose test command was taken away, before its build or during it', async () => {
    await project();
    must(await hotfix('new', TITLE));
    fillDoc();
    fillTask();
    const manifest = p.read('project.yml');
    const refused = { ...refusal, err: expect.stringContaining('build.test') };
    p.edit('project.yml', /^ {2}test: .*\n/m, '');
    const before = p.snapshot();

    expect(await hotfix('ready', '01')).toEqual(refused);
    expect(p.snapshot()).toEqual(before);

    p.write('project.yml', manifest);
    must(await hotfix('ready', '01'));
    p.edit('project.yml', /^ {2}test: .*\n/m, '');
    expect(await build()).toEqual(refused);
  });

  it('records nothing when the target branch is not there, or when the home cannot commit', async () => {
    await project();
    must(await hotfix('new', TITLE));
    fillDoc();
    fillTask();
    const before = p.snapshot();
    p.git(p.repo, 'branch', '--move', 'main', 'trunk');
    expect(await hotfix('ready', '01')).toEqual({
      ...refusal,
      err: expect.stringContaining('main'),
    });
    expect(p.snapshot()).toEqual(before);

    p.git(p.repo, 'branch', '--move', 'trunk', 'main');
    breakHome();
    expect(await hotfix('ready', '01')).toEqual(refusal);
    expect(p.snapshot()).toEqual(before);
    expect(p.git(p.repo, 'branch', '--format=%(refname:short)')).toBe('main');
  });

  it('commits the problem once, however often its branch cannot start', async () => {
    await project();
    must(await hotfix('new', TITLE));
    fillDoc();
    fillTask();
    // Git keeps no branch `hotfix/…` beside a branch `hotfix`.
    p.git(p.repo, 'branch', 'hotfix');
    expect(await hotfix('ready', '01')).toEqual(refusal);
    const commits = p.commits();
    vi.stubEnv('MSG_NOW', LATER);

    expect(await hotfix('ready', '01')).toEqual(refusal);

    expect(p.commits()).toEqual(commits);
  });

  it('refuses an item that is no hotfix', async () => {
    await project();
    must(await p.msg(p.repo, 'item', 'new', 'Share a list'));

    expect(await hotfix('ready', '01')).toEqual(refusal);
  });
});
