import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ADA, LATER, planningProject, type PlanningProject } from '../tools/planning-project';

const PROMPT = 'docs/prompts/02-clean-up.md';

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
      out: ['02 — Clean up  ·  not-started', '10 — Do it now  ·  in-progress', '1 parked: 03'],
      err: '',
    });
  });

  it('says so when nothing waits, also without the folder', async () => {
    expect(await p.msg(p.repo, 'exploration')).toEqual({
      code: 0,
      out: ['no exploration waits to run'],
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
  it('moves the state beside the verdict, which stays in the table', async () => {
    const path = 'docs/explorations/01-spike.md';
    const table = '| # | Idea | Est | Depends on | Verdict |\n|---|---|---|---|---|\n';
    p.write('docs/explorations/README.md', `# Explorations\n\n${table}`);
    p.write(path, '# 01 — A spike\n\n**Status:** in-progress · **Verdict:** blocked\n');

    expect(await p.msg(p.repo, 'exploration', '01', 'done')).toMatchObject({ code: 0, err: '' });

    expect(p.read(path)).toBe(
      '# 01 — A spike\n\n**Status:** done · **Verdict:** blocked\n**Executed:** 2026-12-27\n',
    );
    expect((await p.msg(p.repo, 'sync')).code).toBe(0);
    expect(p.read('docs/explorations/README.md')).toContain('| A spike |  | — | blocked |');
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
