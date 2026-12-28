import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { sectionsOf } from '../../src/core/item';
import { newState, writeState, type ItemState } from '../../src/core/state';
import { NOW, planningProject, type PlanningProject } from '../tools/planning-project';

const SLUG = '01-share-a-list-by-link';
const TASKS = `docs/tasks/${SLUG}`;
const FIRST = `${TASKS}/01-store-the-link.md`;

let p: PlanningProject;

beforeEach(async () => {
  p = await planningProject();
  await p.msg(p.repo, 'item', 'new', 'Share a list by link');
});

afterEach(() => p.remove());

const usageError = { code: 2, out: [], err: expect.stringMatching(/^error: .*\n$/) };
const refusal = { code: 1, out: [], err: expect.stringMatching(/^error: .*\n$/) };

/** Records steps of the item without their gates: what a task needs is the state. */
function record(steps: ItemState['steps'], slug = SLUG): void {
  const number = slug.slice(0, 2);
  writeState(join(p.project, 'docs/roadmap', slug), { ...newState(number, 'feature', NOW), steps });
}

const WRITTEN: ItemState['steps'] = {
  idea: { done: NOW },
  design: { done: NOW, none: 'no screen' },
  item: { done: NOW },
};

const add = (...args: string[]) => p.msg(p.repo, 'task', 'new', ...args);

describe('msg task new', () => {
  it('is refused until the step item is recorded, and writes nothing', async () => {
    record({ idea: { done: NOW }, design: { done: NOW, none: 'no screen' } });
    const before = p.snapshot();

    expect(await add('01', 'Store the link')).toEqual(refusal);
    expect(p.snapshot()).toEqual(before);
  });

  it('writes the task with its title, its header and three empty sections, and prints its path', async () => {
    record(WRITTEN);

    expect(await add('01', 'Store the link')).toEqual({
      code: 0,
      out: [join(p.project, FIRST)],
      err: '',
    });

    const text = p.read(FIRST);
    expect(text.split('\n').slice(0, 3)).toEqual([
      '# 01 — Store the link',
      '',
      '**Tier:** standard · **Kind:** code · **Depends on:** —',
    ]);
    expect(sectionsOf(text).map(({ title, text }) => [title, text])).toEqual([
      ['Context', ''],
      ['Acceptance criteria', ''],
      ['References', ''],
    ]);
  });

  it('takes the tier, the kind and the tasks it depends on', async () => {
    record(WRITTEN);
    await add('01', 'Store the link');
    await add('01', 'Show the link');

    const { out } = await add(
      ...['01', 'Describe the link', '--tier', 'light', '--kind', 'docs', '--depends-on', '2,01'],
    );

    expect(out).toEqual([join(p.project, TASKS, '03-describe-the-link.md')]);
    expect(p.read(`${TASKS}/03-describe-the-link.md`).split('\n')[2]).toBe(
      '**Tier:** light · **Kind:** docs · **Depends on:** 02, 01',
    );
  });

  it('makes no commit, and leaves the files for the session to fill in', async () => {
    record(WRITTEN);
    p.git(p.home, 'add', '.');
    p.git(p.home, 'commit', '--quiet', '--message', 'the state');
    const commits = p.commits();

    await add('01', 'Store the link');

    expect(p.commits()).toEqual(commits);
    expect(p.git(p.home, 'status', '--porcelain', '--untracked-files=all').split('\n')).toEqual([
      `?? shop/${FIRST}`,
      `?? shop/${TASKS}/README.md`,
    ]);
  });

  it('creates the README of the folder, with a table the engine fills', async () => {
    record(WRITTEN);
    await add('01', 'Store the link');

    const readme = p.read(`${TASKS}/README.md`);
    expect(readme).toMatch(/^# 01 — Share a list by link\n/);
    expect(readme).toContain(`(../../roadmap/${SLUG}/README.md)`);

    expect((await p.msg(p.repo, 'sync')).code).toBe(0);
    expect(p.read(`${TASKS}/README.md`)).toContain(
      '| [01](01-store-the-link.md) | Store the link |',
    );
    expect((await p.msg(p.repo, 'sync', '--check')).code).toBe(0);
  });

  it('keeps the README that is there', async () => {
    record(WRITTEN);
    p.write(`${TASKS}/README.md`, 'Written by hand.\n');

    await add('01', 'Store the link');

    expect(p.read(`${TASKS}/README.md`)).toBe('Written by hand.\n');
    expect(readdirSync(join(p.project, TASKS)).sort()).toEqual([
      '01-store-the-link.md',
      'README.md',
    ]);
  });

  it.each([
    ['no item and no title', []],
    ['no title', ['01']],
    ['an item that is no number', ['first', 'Store the link']],
    ['a title with no letter and no digit', ['01', '—']],
    ['two titles', ['01', 'Store', 'the link']],
    ['an unknown tier', ['01', 'Store the link', '--tier', 'huge']],
    ['an unknown kind', ['01', 'Store the link', '--kind', 'feature']],
    ['a dependency that is no number', ['01', 'Store the link', '--depends-on', 'first']],
  ])('exits 2 and writes nothing, given %s', async (_, args) => {
    record(WRITTEN);
    const before = p.snapshot();

    expect(await add(...args)).toEqual(usageError);
    expect(p.snapshot()).toEqual(before);
  });

  it('exits 2 for an action it does not know', async () => {
    expect(await p.msg(p.repo, 'task')).toEqual(usageError);
    expect(await p.msg(p.repo, 'task', 'add', '01', 'Store the link')).toEqual(usageError);
  });

  it.each([
    ['an item that is not there', ['07', 'Store the link']],
    [
      'a dependency on a task that is not in the folder',
      ['01', 'Store the link', '--depends-on', '03'],
    ],
  ])('refuses %s, and writes nothing', async (_, args) => {
    record(WRITTEN);
    const before = p.snapshot();

    expect(await add(...args)).toEqual(refusal);
    expect(p.snapshot()).toEqual(before);
    expect(existsSync(join(p.project, TASKS))).toBe(false);
  });

  it('refuses an item msg keeps no state for', async () => {
    p.write(
      'docs/roadmap/02-by-hand/README.md',
      '# 02 — By hand\n\n**Depends on:** — · **Status:** not-started\n',
    );

    expect(await add('02', 'Store the link')).toEqual(refusal);
    expect(existsSync(join(p.project, 'docs/tasks/02-by-hand'))).toBe(false);
  });
});
