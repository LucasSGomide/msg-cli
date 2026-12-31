import { spawnSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ADA, LATER, planningProject, type PlanningProject } from '../tools/planning-project';

const PROMPT = 'docs/prompts/02-clean-up.md';
const CLI = fileURLToPath(new URL('../../dist/cli.js', import.meta.url));

let p: PlanningProject;

beforeEach(async () => {
  p = await planningProject();
  const prompt = (title: string, status: string) =>
    `# Goal: ${title}\n\n**Status:** ${status}\n\n## Context\n\nWhy.\n`;
  p.write('docs/prompts/README.md', '# Prompts\n');
  p.write('docs/prompts/01-first.md', prompt('Go first', 'done'));
  p.write(PROMPT, prompt('Clean up', 'not-started'));
  p.write('docs/prompts/03-later.md', prompt('Do it later', 'parked'));
  p.write('docs/prompts/10-now.md', prompt('Do it now', 'in-progress'));
  p.git(p.home, 'add', '.');
  p.git(p.home, 'commit', '--quiet', '--message', 'the prompts');
});

afterEach(() => p.remove());

const refusal = { code: 1, out: [], err: expect.stringMatching(/^error: .*\n$/) };
const usageError = { code: 2, out: [], err: expect.stringMatching(/^error: .*\n$/) };

describe('msg prompt', () => {
  it('lists what is still to run, and the parked ones in one line', async () => {
    expect(await p.msg(p.repo, 'prompt')).toEqual({
      code: 0,
      out: [
        '02 — Clean up  ·  not-started  ·  /msg:run-prompt 02',
        '10 — Do it now  ·  in-progress  ·  /msg:run-prompt 10',
        '1 parked: 03',
      ],
      err: '',
    });
  });

  it('names no next step for a document with no known state', async () => {
    p.write('docs/prompts/04-old.md', '# Goal: Old\n\n**Status:** ran on Monday\n');

    const { out } = await p.msg(p.repo, 'prompt');

    expect(out).toContain('04 — Old  ·  no known state, msg check says why');
  });

  it('prints every prompt as JSON, with a next step on those still to run', async () => {
    p.write('docs/prompts/04-old.md', '# Goal: Old\n\n**Status:** ran on Monday\n');
    const entry = (number: string, title: string, file: string, state: string | null) => ({
      number,
      title,
      doc: join(p.home, 'shop/docs/prompts', file),
      state,
      do: state === 'not-started' || state === 'in-progress' ? `/msg:run-prompt ${number}` : null,
    });

    const { code, out } = await p.msg(p.repo, 'prompt', '--json');

    expect(code).toBe(0);
    expect(JSON.parse(out.join('\n'))).toStrictEqual([
      entry('01', 'Go first', '01-first.md', 'done'),
      entry('02', 'Clean up', '02-clean-up.md', 'not-started'),
      entry('03', 'Do it later', '03-later.md', 'parked'),
      entry('04', 'Old', '04-old.md', null),
      entry('10', 'Do it now', '10-now.md', 'in-progress'),
    ]);
  });

  it.each([
    ['a number', ['02']],
    ['a number and a state', ['02', 'parked']],
    ['a remark', ['--note', 'x']],
  ])('exits 2 and changes nothing, given --json beside %s', async (_, args) => {
    const before = p.snapshot();

    expect(await p.msg(p.repo, 'prompt', '--json', ...args)).toEqual(usageError);
    expect(p.snapshot()).toEqual(before);
  });

  it('says so when nothing waits, also without the folder', async () => {
    rmSync(join(p.project, 'docs/prompts'), { recursive: true });

    expect(await p.msg(p.repo, 'prompt')).toEqual({
      code: 0,
      out: ['no prompt waits to run'],
      err: '',
    });
    expect(await p.msg(p.repo, 'exploration')).toEqual({
      code: 0,
      out: ['no exploration waits to run — start one with /msg:run-exploration <question>'],
      err: '',
    });
  });

  it('moves a prompt through its run, and commits that file alone in the home', async () => {
    p.write('docs/prompts/10-now.md', 'changed by someone else');

    expect(await p.msg(p.repo, 'prompt', '2', 'in-progress')).toMatchObject({ code: 0, err: '' });
    vi.stubEnv('MSG_NOW', LATER);
    expect(await p.msg(p.repo, 'prompt', '02', 'done', '--note', 'left task 3')).toEqual({
      code: 0,
      out: ['prompt 02: in-progress -> done'],
      err: '',
    });

    expect(p.read(PROMPT).split('\n## ')[0]).toBe(
      '# Goal: Clean up\n\n**Status:** done\n**Executed:** 2026-12-28\n**Note:** left task 3\n',
    );
    expect(p.commits().slice(0, 2)).toEqual([
      `${ADA}|docs: prompt 02 is done`,
      `${ADA}|docs: prompt 02 is in-progress`,
    ]);
    expect(p.git(p.home, 'status', '--porcelain')).toBe('M shop/docs/prompts/10-now.md');
  });

  it.each([
    ['done before it started', '02', 'done', /start it/],
    ['back to not-started during its run', '10', 'not-started', /parked/],
    ['into a run while it is parked', '03', 'in-progress', /not-started/],
    ['to parked after it ran', '01', 'parked', /in-progress/],
    ['to where it is', '03', 'parked', /already/],
  ])('refuses to move one %s, says why, and changes nothing', async (_, number, to, why) => {
    const before = p.snapshot();

    const result = await p.msg(p.repo, 'prompt', number, to);

    expect(result).toEqual(refusal);
    expect(result.err).toMatch(why);
    expect(p.snapshot()).toEqual(before);
  });

  it('refuses a number no prompt has, one that two have, and a state it cannot read', async () => {
    p.write('docs/prompts/03-twice.md', '# Goal: Twice\n\n**Status:** parked\n');
    p.write('docs/prompts/04-old.md', '# Goal: Old\n\n**Status:** ran on Monday\n');

    for (const number of ['07', '03', '04']) {
      expect(await p.msg(p.repo, 'prompt', number, 'not-started')).toEqual(refusal);
    }
  });

  it('leaves the prompt as it was when the home cannot commit', async () => {
    p.git(p.home, 'config', 'commit.gpgSign', 'true');
    p.git(p.home, 'config', 'gpg.program', 'false');
    const before = p.snapshot();

    expect(await p.msg(p.repo, 'prompt', '02', 'parked')).toEqual(refusal);
    expect(p.snapshot()).toEqual(before);
  });

  it.each([
    ['a number and no state', ['02']],
    ['a state msg does not know', ['02', 'planning']],
    ['a number that is none', ['two', 'done']],
    ['a remark and no move', ['--note', 'x']],
    ['a remark of two lines', ['02', 'parked', '--note', 'a\nb']],
  ])('exits 2, given %s', async (_, args) => {
    expect(await p.msg(p.repo, 'prompt', ...args)).toEqual(usageError);
  });
});

describe('msg exploration', () => {
  it('names /msg:run-exploration as the next step, in the list and as JSON', async () => {
    p.write('docs/explorations/01-spike.md', '# 01 — A spike\n\n**Status:** not-started\n');

    expect((await p.msg(p.repo, 'exploration')).out).toEqual([
      '01 — A spike  ·  not-started  ·  /msg:run-exploration 01',
    ]);
    const { out } = await p.msg(p.repo, 'exploration', '--json');
    expect(JSON.parse(out.join('\n'))).toMatchObject([{ do: '/msg:run-exploration 01' }]);
  });

  it('prints an empty array as JSON when the project has none', async () => {
    const empty = { code: 0, out: ['[]'], err: '' };

    expect(await p.msg(p.repo, 'exploration', '--json')).toEqual(empty);
    p.write('docs/explorations/README.md', '# Explorations\n');
    expect(await p.msg(p.repo, 'exploration', '--json')).toEqual(empty);
  });

  const DOC = 'docs/explorations/01-spike.md';
  const TABLE = 'docs/explorations/README.md';
  const EMPTY_TABLE =
    '# Explorations\n\n| # | Idea | Est | Depends on | Verdict |\n|---|---|---|---|---|\n';
  const spike = '# 01 — A spike\n\n**Status:** in-progress · **Verdict:** —\n';

  function commitSpike(table?: string): void {
    p.write(DOC, spike);
    if (table !== undefined) p.write(TABLE, table);
    p.git(p.home, 'add', '.');
    p.git(p.home, 'commit', '--quiet', '--message', 'a spike');
  }

  it('commits the table, with the verdict a run wrote, together with the document', async () => {
    commitSpike(EMPTY_TABLE);
    p.edit(DOC, '**Verdict:** —', '**Verdict:** blocked');

    expect(await p.msg(p.repo, 'exploration', '01', 'done')).toMatchObject({ code: 0, err: '' });

    expect(p.read(DOC)).toBe(
      '# 01 — A spike\n\n**Status:** done · **Verdict:** blocked\n**Executed:** 2026-12-27\n',
    );
    expect(p.read(TABLE)).toContain('| A spike |  | — | blocked |');
    expect(p.commits()[0]).toBe(`${ADA}|docs: exploration 01 is done`);
    expect(p.git(p.home, 'show', '--name-only', '--format=', 'HEAD').split('\n')).toEqual([
      `shop/${DOC}`,
      `shop/${TABLE}`,
    ]);
    expect(p.git(p.home, 'status', '--porcelain')).toBe('');
  });

  it('moves one in a project with no table, and creates none', async () => {
    commitSpike();

    expect(await p.msg(p.repo, 'exploration', '01', 'done')).toMatchObject({ code: 0, err: '' });

    expect(existsSync(join(p.project, TABLE))).toBe(false);
  });

  it.each([
    [
      'the home cannot commit',
      EMPTY_TABLE,
      () => {
        p.git(p.home, 'config', 'commit.gpgSign', 'true');
        p.git(p.home, 'config', 'gpg.program', 'false');
      },
    ],
    ['the table cannot be made', '# Explorations\n', () => {}],
  ])('leaves the document and the table as they were when %s', async (_, table, breakIt) => {
    commitSpike(table);
    breakIt();
    const before = p.snapshot();

    expect(await p.msg(p.repo, 'exploration', '01', 'done')).toEqual(refusal);
    expect(p.snapshot()).toEqual(before);
  });
});

describe('msg exploration new', () => {
  const FOLDER = 'docs/explorations';
  const TABLE = `${FOLDER}/README.md`;
  const EMPTY_TABLE =
    '# Explorations\n\n| # | Idea | Est | Depends on | Verdict |\n|---|---|---|---|---|\n';
  const head = (number: string, title: string) =>
    `# ${number} — ${title}\n\n**Status:** not-started\n\n## Question\n`;
  const committed = () => p.git(p.home, 'show', '--name-only', '--format=', 'HEAD').split('\n');
  const commitTable = (text: string) => {
    p.write(TABLE, text);
    p.git(p.home, 'add', '.');
    p.git(p.home, 'commit', '--quiet', '--message', 'the table');
  };

  it('makes the folder and the document, and prints the number, the path and what runs it', async () => {
    expect(await p.msg(p.repo, 'exploration', 'new', 'Share a list')).toEqual({
      code: 0,
      out: [
        'exploration 01',
        `created ${join(p.project, FOLDER, '01-share-a-list.md')}`,
        'do    /msg:run-exploration 01',
      ],
      err: '',
    });
    expect(p.read(`${FOLDER}/01-share-a-list.md`)).toBe(head('01', 'Share a list'));
    expect(existsSync(join(p.project, TABLE))).toBe(false);
  });

  it('writes the question as it was given', async () => {
    const question = 'Can we "share" a list?\n\n  - with {{a}} link, $& and \'all\'';

    await p.msg(p.repo, 'exploration', 'new', 'Share', '--question', question);

    expect(p.read(`${FOLDER}/01-share.md`)).toBe(`${head('01', 'Share')}${question}\n`);
  });

  it('reads the question from standard input', () => {
    const question = 'Can we "share" a list?\nAn answer is a \'yes\' or a no.\n';

    const { status } = spawnSync(
      process.execPath,
      [CLI, 'exploration', 'new', 'Share', '--question', '-'],
      { cwd: p.repo, input: question, encoding: 'utf8' },
    );

    expect(status).toBe(0);
    expect(p.read(`${FOLDER}/01-share.md`)).toBe(`${head('01', 'Share')}${question}`);
  });

  it('numbers after the explorations and the ditched ideas, not the roadmap items', async () => {
    await p.msg(p.repo, 'item', 'new', 'Store the link');
    await p.msg(p.repo, 'item', 'new', 'Share the link');
    expect((await p.msg(p.repo, 'exploration', 'new', 'First')).out[0]).toBe('exploration 01');
    p.write('docs/ditched/07-no.md', '# 07 — No\n\n**Ditched:** 2026-12-01\n');

    expect((await p.msg(p.repo, 'exploration', 'new', 'Second')).out[0]).toBe('exploration 08');
  });

  it('commits the document with the table, and nothing else', async () => {
    commitTable(EMPTY_TABLE);
    p.write('docs/prompts/10-now.md', 'changed by someone else');

    await p.msg(p.repo, 'exploration', 'new', 'Share');

    expect(p.commits()[0]).toBe(`${ADA}|docs: open exploration 01, Share`);
    expect(committed()).toEqual([`shop/${FOLDER}/01-share.md`, `shop/${TABLE}`]);
    expect(p.read(TABLE)).toContain('| [01](01-share.md) | Share |');
    expect(p.git(p.home, 'status', '--porcelain')).toBe('M shop/docs/prompts/10-now.md');
  });

  it('lists the new one with its next step, and msg check finds no problem', async () => {
    await p.msg(p.repo, 'exploration', 'new', 'Share');

    expect((await p.msg(p.repo, 'exploration')).out).toEqual([
      '01 — Share  ·  not-started  ·  /msg:run-exploration 01',
    ]);
    expect((await p.msg(p.repo, 'check')).code).toBe(0);
  });

  it.each([
    ['of two lines', 'a\nb'],
    ['with no letter or digit', '?!'],
    ['with a |', 'a | b'],
  ])('refuses a title %s, and makes nothing', async (_, title) => {
    const before = p.snapshot();

    expect(await p.msg(p.repo, 'exploration', 'new', title)).toEqual(usageError);
    expect(p.snapshot()).toEqual(before);
  });

  it.each([
    ['no title', ['exploration', 'new']],
    ['two titles', ['exploration', 'new', 'a', 'b']],
    ['an empty question', ['exploration', 'new', 'a', '--question', ' \n ']],
    ['--question without new', ['exploration', '--question', 'why']],
    ['msg prompt new', ['prompt', 'new', 'a']],
  ])('exits 2 and changes nothing, given %s', async (_, args) => {
    const before = p.snapshot();

    expect(await p.msg(p.repo, ...args)).toEqual(usageError);
    expect(p.snapshot()).toEqual(before);
  });

  it('names /msg:write-prompt for msg prompt new', async () => {
    expect((await p.msg(p.repo, 'prompt', 'new', 'a')).err).toContain('/msg:write-prompt');
  });

  const cannotCommit = () => {
    p.git(p.home, 'config', 'commit.gpgSign', 'true');
    p.git(p.home, 'config', 'gpg.program', 'false');
  };

  it.each([
    ['the home cannot commit, with no folder yet', undefined, cannotCommit],
    ['the home cannot commit, with a table', EMPTY_TABLE, cannotCommit],
    ['the table cannot be made', '# Explorations\n', () => {}],
  ])('leaves the project as it was when %s', async (_, table, breakIt) => {
    if (table !== undefined) commitTable(table);
    breakIt();
    const before = p.snapshot();

    expect(await p.msg(p.repo, 'exploration', 'new', 'Share')).toEqual(refusal);
    expect(p.snapshot()).toEqual(before);
  });
});

describe('msg check', () => {
  it('reports a document with no state, and one with a word that is no state', async () => {
    p.write('docs/prompts/04-old.md', '# Goal: Old\n\n**Status:** not executed\n');
    p.write('docs/explorations/01-spike.md', '# 01 — A spike\n\n**Verdict:** blocked\n');

    const { code, out } = await p.msg(p.repo, 'check');

    expect(code).toBe(1);
    expect(out.filter((line) => line.startsWith('  problem  '))).toEqual([
      expect.stringMatching(/docs\/prompts\/04-old\.md .*`not executed`.*not-started, in-progress/),
      expect.stringMatching(/docs\/explorations\/01-spike\.md has no state.*not-started/),
    ]);
  });
});
