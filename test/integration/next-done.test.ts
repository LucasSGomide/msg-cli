import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { readItem, sectionOf } from '../../src/core/item';
import { readState, STEPS, type ItemState } from '../../src/core/state';
import {
  ADA,
  NOW,
  planningProject,
  type PlanningProject,
  type Result,
} from '../tools/planning-project';

const TITLE = 'Share a list by link';
const SLUG = '01-share-a-list-by-link';
const FOLDER = `docs/roadmap/${SLUG}`;
const DOC = `${FOLDER}/README.md`;
const PAGE = `${FOLDER}/design.html`;
const TASKS = `docs/tasks/${SLUG}`;
const TASK = `${TASKS}/01-store-the-link.md`;
const LATER = '2026-12-28T09:00:00.000Z';

const IDEA = {
  Problem: 'Nobody can read a list without an account.',
  'User needs': '- **UN1** As a list owner, I need to share a list, so that others can read it.',
  Requirements:
    '- **FR1** (UN1) The owner can create a link to a list.\n- **FR2** (UN1) Anyone with the link can read the list.',
  'Out of scope': '- Editing through a link.',
};
const ITEM = {
  Rules: '- A-12: the link is created by a command handler.',
  Work: 'A new route, `POST /lists/:id/links`.',
};
const TASK_BODY = {
  Context: 'The link needs a token.',
  'Acceptance criteria':
    '- [ ] (FR1) Creating a link stores a token that cannot be guessed.\n- [ ] (FR2) (read) The page of a link has no form.',
  References: '- The item, Rules and Work.',
};
const HTML =
  '<!doctype html>\n<html lang="en">\n<head><title>Share a list</title></head>\n<body><h1>Share</h1></body>\n</html>\n';
const HASH = createHash('sha256').update(HTML).digest('hex');

let p: PlanningProject;

afterEach(() => p.remove());

const usageError = { code: 2, out: [], err: expect.stringMatching(/^error: .*\n$/) };
const refusal = { code: 1, out: [], err: expect.stringMatching(/^error: .*\n$/) };

/** Writes text under the headings of a file that msg made with empty sections. */
function fill(path: string, sections: Record<string, string>): void {
  for (const [title, text] of Object.entries(sections)) {
    p.edit(path, `## ${title}\n`, `## ${title}\n\n${text}\n`);
  }
}

const done = (...args: string[]) => p.msg(p.repo, 'done', '01', ...args);
const next = (...args: string[]) => p.msg(p.repo, 'next', ...args);
const state = (slug = SLUG) => readState(join(p.project, 'docs/roadmap', slug))!;
const designLine = () =>
  sectionOf(readItem(join(p.project, DOC)), 'Design')!.lines.filter((line) => line !== '');

/** What a session does for each step, ending in the `msg done` that records it. */
const STEP: Record<string, () => Promise<Result>> = {
  idea: async () => {
    fill(DOC, IDEA);
    return done('idea');
  },
  design: async () => {
    p.write(PAGE, HTML);
    return done('design');
  },
  validate: () => done('validate', '--by', 'Ana'),
  item: async () => {
    fill(DOC, ITEM);
    return done('item');
  },
  tasks: async () => {
    await p.msg(p.repo, 'task', 'new', '01', 'Store the link');
    fill(TASK, TASK_BODY);
    return done('tasks');
  },
  review: () => done('review', '--summary', 'no gap found'),
};

/** What the home holds that is not committed. The rule `start` writes is always there. */
const changes = () => p.git(p.home, 'status', '--porcelain');

/** Makes git refuse every commit in the home, as where a commit is signed and nobody can sign. */
function refuseCommits(refuse: boolean): void {
  p.git(p.home, 'config', 'gpg.program', 'false');
  p.git(p.home, 'config', 'commit.gpgsign', String(refuse));
}

/** Does every step up to and including `last`. */
async function reach(last: (typeof STEPS)[number]): Promise<void> {
  for (const step of STEPS.slice(0, STEPS.indexOf(last) + 1)) {
    const result = await STEP[step]!();
    expect(result, `${step}: ${result.out.join('\n')}${result.err}`).toMatchObject({ code: 0 });
  }
}

async function start(parts: 'both' | 'api' = 'both'): Promise<void> {
  p = await planningProject(parts);
  // One rule, so that an item has a rule to cite.
  p.write(
    'docs/architecture.md',
    '# Architecture\n\n- **A-12** A command handler changes state.\n',
  );
  await p.msg(p.repo, 'item', 'new', TITLE);
}

describe('a whole item, from msg item new to the review', () => {
  beforeEach(() => start());

  it('names each step in turn, records it, and ends at the build', async () => {
    const due: string[] = [];
    for (const step of STEPS.slice(0, -1)) {
      due.push((await next('01')).out[1]!);
      const result = await STEP[step]!();
      expect(result.out[0], result.out.join('\n') + result.err).toBe(`recorded ${step}`);
      expect(result.out.slice(1)).toEqual((await next('01')).out);
    }

    expect(due.map((line) => line.replace(/^step +/, ''))).toEqual([
      'idea (1 of 7)',
      'design (2 of 7)',
      'validate (3 of 7)',
      'item (4 of 7)',
      'tasks (5 of 7)',
      'review (6 of 7)',
    ]);
    expect((await next('01')).out.slice(0, 3)).toEqual([
      `01 — ${TITLE}`,
      expect.stringMatching(/^step +build \(7 of 7\)$/),
      expect.stringMatching(/^do +\/msg:build 01$/),
    ]);
    expect(state().steps).toEqual({
      idea: { done: NOW },
      design: { done: NOW, file: 'design.html', hash: HASH },
      validate: { done: NOW, hash: HASH, by: 'Ana' },
      item: { done: NOW },
      tasks: { done: NOW },
      review: { done: NOW, summary: 'no gap found' },
    });
  });

  it('commits each step in the home as the home commits, and leaves the home clean', async () => {
    p.git(p.home, 'add', '.');
    p.git(p.home, 'commit', '--quiet', '--message', 'the rule');
    const before = p.commits().length;

    await reach('review');

    expect(p.commits().slice(0, -before)).toEqual(
      ['review', 'tasks', 'item', 'validate', 'design', 'idea'].map(
        (step) => `${ADA}|docs: item 01, ${step} done`,
      ),
    );
    expect(p.git(p.home, 'status', '--porcelain')).toBe('');
  });

  it('commits the tasks with the step that checks them', async () => {
    await reach('tasks');

    const files = p.git(p.home, 'show', '--name-only', '--format=', 'HEAD').split('\n');
    expect(files).toEqual(expect.arrayContaining([`shop/${TASK}`, `shop/${FOLDER}/state.json`]));
    expect((await p.msg(p.repo, 'check')).code).toBe(0);
  });

  it('commits what the sync wrote for another item, and puts it back when git refuses the commit', async () => {
    await reach('review');
    // A criterion ticked by hand: the status of the item is now behind.
    p.edit(TASK, '- [ ] (FR1)', '- [x] (FR1)');
    p.git(p.home, 'add', '.');
    p.git(p.home, 'commit', '--quiet', '--message', 'one criterion built');
    const before = p.snapshot();

    refuseCommits(true);
    expect(await p.msg(p.repo, 'item', 'new', 'Send a summary')).toEqual(refusal);
    expect(p.snapshot()).toEqual(before);

    refuseCommits(false);
    expect((await p.msg(p.repo, 'item', 'new', 'Send a summary')).code).toBe(0);
    expect(changes()).toBe('');
    expect(readItem(join(p.project, DOC)).status).toBe('in-progress');
    expect(p.git(p.home, 'show', '--name-only', '--format=', 'HEAD').split('\n')).toEqual(
      expect.arrayContaining([`shop/${DOC}`]),
    );
  });

  it('works where the table files were removed, and makes none in the folder of the roadmap', async () => {
    const table = 'docs/roadmap/README.md';
    await reach('tasks');
    for (const path of [table, 'docs/tasks/README.md', `${TASKS}/README.md`]) {
      rmSync(join(p.project, path), { force: true });
    }

    expect((await STEP.review!()).code).toBe(0);
    p.edit(TASK, '- [ ] (FR1)', '- [x] (FR1)');
    expect((await p.msg(p.repo, 'sync')).code).toBe(0);
    expect((await p.msg(p.repo, 'item', 'new', 'Send a summary')).code).toBe(0);

    expect(readItem(join(p.project, DOC)).status).toBe('in-progress');
    expect(existsSync(join(p.project, table))).toBe(false);
  });

  it('leaves an old table file that a person changed out of the commit, in each folder', async () => {
    const tables = ['docs/roadmap/README.md', 'docs/tasks/README.md', `${TASKS}/README.md`];
    await reach('tasks');
    for (const table of tables) p.write(table, 'Old.\n');
    p.git(p.home, 'add', '.');
    p.git(p.home, 'commit', '--quiet', '--message', 'the old tables');
    for (const table of tables) p.write(table, 'Changed by hand.\n');

    expect((await STEP.review!()).code).toBe(0);

    expect(tables.map((table) => p.read(table))).toEqual(tables.map(() => 'Changed by hand.\n'));
    expect(
      changes()
        .split('\n')
        .map((line) => line.trim()),
    ).toEqual([...tables].sort().map((table) => `M shop/${table}`));
  });

  it('leaves an old table file that git does not know yet out of the commit', async () => {
    await reach('tasks');
    p.write(`${TASKS}/README.md`, 'Old.\n');

    expect((await STEP.review!()).code).toBe(0);

    expect(changes().split('\n')).toContain(`?? shop/${TASKS}/README.md`);
  });

  it('commits a new task file, a changed one and the removal of a deleted one', async () => {
    await reach('item');
    const second = `${TASKS}/02-show-the-link.md`;
    const third = `${TASKS}/03-end-the-link.md`;
    for (const title of ['Store the link', 'Show the link']) {
      await p.msg(p.repo, 'task', 'new', '01', title);
    }
    fill(TASK, TASK_BODY);
    fill(second, TASK_BODY);
    p.git(p.home, 'add', '.');
    p.git(p.home, 'commit', '--quiet', '--message', 'two tasks');

    await p.msg(p.repo, 'task', 'new', '01', 'End the link');
    fill(third, TASK_BODY);
    p.edit(TASK, 'needs a token', 'needs a long token');
    rmSync(join(p.project, second));

    expect((await done('tasks')).code).toBe(0);
    expect(changes()).toBe('');
  });

  it('ends the planning with the review: the status is no longer planning', async () => {
    await reach('tasks');
    expect(readItem(join(p.project, DOC)).status).toBe('planning');

    await STEP.review!();

    expect(readItem(join(p.project, DOC)).status).toBe('not-started');
    expect((await p.msg(p.repo, 'check')).code).toBe(0);
  });

  it('refuses to close the build, which msg build closes', async () => {
    await reach('review');
    const before = p.snapshot();

    expect(await done('build')).toEqual(refusal);
    expect(p.snapshot()).toEqual(before);
  });
});

describe('msg done', () => {
  beforeEach(() => start());

  it('lists every problem of the gate, exits 1 with one error, and writes nothing', async () => {
    const before = p.snapshot();

    const result = await done('idea');

    expect(result.code).toBe(1);
    // An item that was just opened has no problem written, no user need and no requirement.
    expect(result.err).toMatch(/^error: .*\b3 problems\n$/);
    expect(result.out).toHaveLength(3);
    for (const line of result.out) expect(line).toMatch(/^ {2}problem {2}docs\/roadmap\/01-/);
    expect(p.snapshot()).toEqual(before);
  });

  it('counts one problem as one', async () => {
    fill(DOC, { ...IDEA, Problem: '' });

    const result = await done('idea');

    expect(result.out).toHaveLength(1);
    expect(result.err).toMatch(/\b1 problem\n$/);
  });

  it.each(['design', 'validate', 'item', 'tasks', 'review'])(
    'refuses the step %s while an earlier one is due, and writes nothing',
    async (step) => {
      const before = p.snapshot();
      const flags = step === 'review' ? ['--summary', 'no gap'] : [];

      const result = await done(step, ...flags);

      expect(result).toEqual(refusal);
      expect(result.err).toContain('idea');
      expect(p.snapshot()).toEqual(before);
    },
  );

  it('records a step again: the gate runs again, and the time moves', async () => {
    await reach('item');
    vi.stubEnv('MSG_NOW', LATER);

    expect((await done('idea')).code).toBe(0);
    expect((await done('item')).code).toBe(0);
    expect(state().steps.idea).toEqual({ done: LATER });
    expect(state().steps.item).toEqual({ done: LATER });
    expect(state().steps.design).toEqual({ done: NOW, file: 'design.html', hash: HASH });
    expect(p.commits()[0]).toBe(`${ADA}|docs: item 01, item done`);

    p.edit(DOC, '## Out of scope\n', '## Later\n');
    expect((await done('item')).code).toBe(1);
  });

  it('removes the validation when the design is recorded again', async () => {
    await reach('item');

    expect((await done('design')).code).toBe(0);

    expect(state().steps.validate).toBeUndefined();
    expect(state().steps.item).toEqual({ done: NOW });
    expect(designLine()).toEqual(['**Design:** [design.html](design.html)']);
    expect((await next('01')).out[1]).toMatch(/validate \(3 of 7\)$/);
  });

  it('removes the review when the tasks are recorded again: the item is planned again', async () => {
    await reach('review');

    expect((await done('tasks')).code).toBe(0);

    expect(state().steps.review).toBeUndefined();
    expect(readItem(join(p.project, DOC)).status).toBe('planning');
    expect((await next('01')).out[1]).toMatch(/review \(6 of 7\)$/);
  });

  it('commits the design doc with the page, which may have added a component to it', async () => {
    await reach('idea');
    p.write(PAGE, HTML);
    p.edit('docs/design.md', /$/, '\n- Link row: one link of a list.\n');

    expect((await done('design')).code).toBe(0);

    expect(p.git(p.home, 'show', '--name-only', '--format=', 'HEAD').split('\n')).toContain(
      'shop/docs/design.md',
    );
  });

  it('writes the design line into the item: the page, then the artifact, then who validated', async () => {
    await reach('idea');
    p.write(PAGE, HTML);

    await done('design', '--artifact', 'https://claude.ai/artifact/abc');
    expect(designLine()).toEqual([
      '**Design:** [design.html](design.html) · **Artifact:** https://claude.ai/artifact/abc',
    ]);
    expect(state().steps.design).toEqual({
      done: NOW,
      file: 'design.html',
      hash: HASH,
      artifact: 'https://claude.ai/artifact/abc',
    });

    await done('validate', '--by', 'Ana Lima');
    expect(designLine()).toEqual([
      '**Design:** [design.html](design.html) · **Artifact:** https://claude.ai/artifact/abc · **Validated:** 2026-12-27 by Ana Lima',
    ]);
  });

  it('keeps what a person wrote under Design, and rewrites only its own line', async () => {
    await reach('idea');
    fill(DOC, { Design: 'The list, with a share button.' });
    p.write(PAGE, HTML);

    await done('design');
    await done('validate', '--unattended');

    expect(designLine()).toEqual([
      '**Design:** [design.html](design.html) · **Validated:** 2026-12-27 by nobody, unattended',
      'The list, with a share button.',
    ]);
    expect(state().steps.validate?.by).toBe('nobody, unattended');
  });

  it('records who validated as the home commits, when nobody is named', async () => {
    await reach('design');

    await done('validate');

    expect(state().steps.validate?.by).toBe('Ada');
  });

  it('records a design that is none with its reason, and never asks to validate it', async () => {
    await reach('idea');

    const result = await done('design', '--none', 'Only the API changes.');

    expect(result.code).toBe(0);
    expect(state().steps.design).toEqual({ done: NOW, none: 'Only the API changes.' });
    expect(designLine()).toEqual(['**Design:** none. Only the API changes.']);
    expect(result.out[2]).toMatch(/item \(4 of 7\)$/);

    p.write(PAGE, HTML);
    const validate = await done('validate');
    expect(validate.code).toBe(1);
    expect(validate.out).toHaveLength(1);
  });

  it('refuses the design when there is no page', async () => {
    await reach('idea');
    const before = p.snapshot();

    const result = await done('design');

    expect(result).toMatchObject({ code: 1, out: [expect.stringContaining(PAGE)] });
    expect(p.snapshot()).toEqual(before);
  });

  it('asks to validate again once the page changed, before any later step', async () => {
    await reach('item');
    p.write(PAGE, HTML.replace('Share</h1>', 'Share it</h1>'));

    const due = await next('01');
    expect(due.out[1]).toMatch(/validate \(3 of 7\)$/);
    expect(due.out).toHaveLength(4);
    expect(await done('item')).toEqual(refusal);

    expect((await done('validate', '--by', 'Ana')).code).toBe(0);
    expect((await next('01')).out[1]).toMatch(/tasks \(5 of 7\)$/);
  });

  it('refuses an item that cites a rule no standards doc defines', async () => {
    await reach('validate');
    fill(DOC, { ...ITEM, Work: 'A new route, as S-4 asks.' });

    const result = await done('item');

    expect(result).toMatchObject({ code: 1, out: [expect.stringContaining('S-4')] });
  });

  it('refuses the tasks when no criterion proves a requirement', async () => {
    await reach('item');
    await p.msg(p.repo, 'task', 'new', '01', 'Store the link');
    fill(TASK, {
      ...TASK_BODY,
      'Acceptance criteria': '- [ ] (FR1) Creating a link stores a token.',
    });
    const before = p.snapshot();

    const result = await done('tasks');

    expect(result).toMatchObject({ code: 1, out: [expect.stringContaining('FR2')] });
    expect(p.snapshot()).toEqual(before);
  });

  it('refuses the tasks when a criterion is ticked, until the review is recorded', async () => {
    await reach('tasks');
    p.edit(TASK, '- [ ] (FR1)', '- [x] (FR1)');

    expect((await done('review', '--summary', 'no gap')).code).toBe(1);

    p.edit(TASK, '- [x] (FR1)', '- [ ] (FR1)');
    expect((await done('review', '--summary', 'no gap')).code).toBe(0);
    p.edit(TASK, '- [ ] (FR1)', '- [x] (FR1)');
    expect((await done('tasks')).code).toBe(0);
    expect(readItem(join(p.project, DOC)).status).toBe('in-progress');
    // The item is being built: a task that is added now keeps the review.
    expect(state().steps.review).toBeDefined();
  });

  it.each([
    ['no step', []],
    ['a step msg does not know', ['ship']],
    ['a step and one word more', ['idea', 'now']],
    ['a flag of another step', ['idea', '--none', 'no screen']],
    ['a flag of another step, for the build', ['build', '--summary', 'done']],
    ['a reason that says nothing', ['design', '--none', ' ']],
    [
      'a reason and an artifact',
      ['design', '--none', 'no screen', '--artifact', 'https://a.example'],
    ],
    ['an artifact that is no address', ['design', '--artifact', 'the page']],
    ['a name and unattended', ['validate', '--by', 'Ana', '--unattended']],
    ['a review with no summary', ['review']],
  ])('exits 2 and writes nothing, given %s', async (_, args) => {
    const before = p.snapshot();

    expect(await done(...args)).toEqual(usageError);
    expect(p.snapshot()).toEqual(before);
  });

  it('exits 2 for an item that is no number', async () => {
    expect(await p.msg(p.repo, 'done', 'first', 'idea')).toEqual(usageError);
    expect(await p.msg(p.repo, 'done')).toEqual(usageError);
  });

  it('refuses an item that is not there, and one msg keeps no state for', async () => {
    p.write(
      'docs/roadmap/02-by-hand/README.md',
      '# 02 — By hand\n\n**Depends on:** — · **Status:** not-started\n',
    );

    expect(await p.msg(p.repo, 'done', '07', 'idea')).toEqual(refusal);
    expect(await p.msg(p.repo, 'done', '02', 'idea')).toEqual(refusal);
  });

  it('refuses a state it cannot read, and names the file', async () => {
    p.write(`${FOLDER}/state.json`, '{ "version": 1,');

    const result = await done('idea');

    expect(result).toEqual(refusal);
    expect(result.err).toContain(join(p.project, FOLDER, 'state.json'));
    expect(await next('01')).toEqual(result);
    expect(await next()).toEqual(result);
  });

  it('refuses with one line when the system will not let it read a file', async () => {
    mkdirSync(join(p.project, PAGE));

    expect(await next('01')).toEqual(refusal);
    expect(await done('idea')).toEqual(refusal);
  });

  it('refuses before it writes when the engine cannot read the docs', async () => {
    fill(DOC, IDEA);
    p.write('docs/roadmap/02-broken/README.md', 'No title here.\n');
    const before = p.snapshot();

    expect(await done('idea')).toEqual(refusal);
    expect(p.snapshot()).toEqual(before);
  });

  it('records nothing when git refuses the commit: the step can be reported again', async () => {
    await reach('idea');
    const committed = changes();
    p.write(PAGE, HTML);
    refuseCommits(true);
    const before = p.snapshot();
    const written = changes();

    const result = await done('design');

    expect(result).toEqual(refusal);
    expect(result.err).toContain(p.home);
    expect(p.snapshot()).toEqual(before);
    expect(changes()).toBe(written);
    expect((await next('01')).out[1]).toMatch(/design \(2 of 7\)$/);

    refuseCommits(false);
    expect((await done('design')).code).toBe(0);
    expect(changes()).toBe(committed);
  });

  it('waits for another git that is at work in the home, then records the step', async () => {
    const committed = changes();
    fill(DOC, IDEA);
    const lock = join(p.home, '.git/index.lock');
    writeFileSync(lock, '');
    // msg does not hand the turn back while it waits, so another program takes the lock away.
    spawn('sh', ['-c', 'sleep 0.5; rm -f "$0"', lock], { detached: true, stdio: 'ignore' }).unref();

    const result = await done('idea');

    expect(result).toMatchObject({ code: 0, err: '' });
    expect(p.commits()[0]).toBe(`${ADA}|docs: item 01, idea done`);
    expect(changes()).toBe(committed);
  });

  it('refuses an item whose title carries another number than its folder', async () => {
    p.edit(DOC, '# 01 —', '# 04 —');

    expect(await done('idea')).toEqual(refusal);
    expect(await next('01')).toEqual(refusal);
  });

  it('works from the folder of the project, and with --root', async () => {
    fill(DOC, IDEA);

    expect((await p.msg(join(p.project, 'docs'), 'done', '1', 'idea')).code).toBe(0);
    expect((await p.msg(p.root, 'done', '01', 'idea', '--root', p.repo)).code).toBe(0);
  });
});

describe('msg done, in a project with no web app', () => {
  beforeEach(() => start('api'));

  it('records the design as none with the idea, and goes on to the item', async () => {
    fill(DOC, IDEA);

    const result = await done('idea');

    expect(result.code).toBe(0);
    expect(result.out.slice(0, 2)).toEqual([
      'recorded idea',
      expect.stringMatching(/^recorded design/),
    ]);
    expect(result.out.at(-2)).toMatch(/item \(4 of 7\)$/);
    expect(state().steps.design).toMatchObject({ done: NOW });
    expect(state().steps.design?.none).toBeTruthy();
    expect(designLine()).toEqual([`**Design:** none. ${state().steps.design?.none}`]);
  });

  it('keeps a design that was recorded, when the idea is recorded again', async () => {
    fill(DOC, IDEA);
    await done('idea');
    await done('design', '--none', 'A command line has no screen.');

    expect((await done('idea')).out).not.toContainEqual(expect.stringMatching(/^recorded design/));
    expect(state().steps.design?.none).toBe('A command line has no screen.');
  });
});

describe('msg next', () => {
  beforeEach(() => start());

  it('prints the item, its step, the command and a note when there is one', async () => {
    expect(await next('01')).toEqual({
      code: 0,
      out: [
        `01 — ${TITLE}`,
        expect.stringMatching(/^step {2}idea \(1 of 7\)$/),
        expect.stringMatching(/^do {4}\/msg:[a-z]+ 01$/),
      ],
      err: '',
    });

    await reach('idea');

    const { out } = await next('1');
    expect(out).toHaveLength(4);
    expect(out[2]).toBe('do    /msg:design 01');
    expect(out[3]).toMatch(/^note {2}\S/);
  });

  it('prints the one open item when it is given no number', async () => {
    expect(await next()).toEqual(await next('01'));
  });

  it('prints one line for each when several are open, by number', async () => {
    await reach('idea');
    await p.msg(p.repo, 'item', 'new', 'Send a summary');

    const result = await next();

    expect(result).toMatchObject({ code: 0, err: '' });
    expect(result.out.map((line) => line.split(/\s+·\s+/))).toEqual([
      [`01 — ${TITLE}`, 'design', '/msg:design 01'],
      ['02 — Send a summary', 'idea', expect.stringMatching(/^\/msg:[a-z]+ 02$/)],
    ]);
  });

  it('says nothing is open when no item has a step due', async () => {
    rmSync(join(p.project, FOLDER, 'state.json'));

    const result = await next();

    expect(result).toMatchObject({ code: 0, err: '' });
    expect(result.out).toHaveLength(1);
    expect(result.out[0]).toContain('/msg:feature');
  });

  it('prints an item msg keeps no state for with no step and no command', async () => {
    rmSync(join(p.project, FOLDER, 'state.json'));

    const { code, out } = await next('01');

    expect(code).toBe(0);
    expect(out[0]).toBe(`01 — ${TITLE}`);
    expect(out.some((line) => line.startsWith('do '))).toBe(false);
  });

  it('prints the item as JSON, with absolute paths and the steps that are recorded', async () => {
    await reach('design');

    const { code, out } = await next('01', '--json');

    expect(code).toBe(0);
    expect(JSON.parse(out.join('\n'))).toEqual({
      item: '01',
      slug: SLUG,
      title: TITLE,
      kind: 'feature',
      state: 'planning',
      step: 'validate',
      do: '/msg:design 01',
      note: null,
      doc: join(p.project, DOC),
      folder: join(p.project, FOLDER),
      tasks: join(p.project, TASKS),
      done: ['idea', 'design'],
      build: null,
      ship: null,
      waitsFor: [],
    });
  });

  it('prints the state of the item from its header, also when msg keeps no state for it', async () => {
    await reach('design');
    p.edit(DOC, '**Status:** planning', '**Status:** in-progress');
    rmSync(join(p.project, FOLDER, 'state.json'));

    const item = JSON.parse((await next('01', '--json')).out.join('\n')) as { state: unknown };

    expect(item).toMatchObject({ state: 'in-progress' });
  });

  it('prints null as the state when the header names none of the five', async () => {
    await reach('design');
    p.edit(DOC, '**Status:** planning', '**Status:** started');

    const item = JSON.parse((await next('01', '--json')).out.join('\n')) as { state: unknown };

    expect(item).toMatchObject({ state: null });
  });

  it('prints null as the step when nothing is due', async () => {
    rmSync(join(p.project, FOLDER, 'state.json'));

    const item = JSON.parse((await next('01', '--json')).out.join('\n')) as { step: unknown };

    expect(item).toMatchObject({ step: null, do: null, done: [] });
  });

  it('prints, with --json and no number, the open item, a list of several, or null', async () => {
    const one = JSON.parse((await next('--json')).out.join('\n')) as unknown;
    expect(one).toEqual(JSON.parse((await next('01', '--json')).out.join('\n')));

    await p.msg(p.repo, 'item', 'new', 'Send a summary');
    const several = JSON.parse((await next('--json')).out.join('\n')) as { item: string }[];
    expect(several.map(({ item }) => item)).toEqual(['01', '02']);

    rmSync(join(p.project, 'docs/roadmap'), { recursive: true });
    p.write('docs/roadmap/README.md', '# Roadmap\n\n## Ready\n');
    expect(JSON.parse((await next('--json')).out.join('\n'))).toBeNull();
  });

  it('exits 2 for a number that is none, and for two items', async () => {
    expect(await next('first')).toEqual(usageError);
    expect(await next('01', '02')).toEqual(usageError);
  });

  it('refuses an item that is not there, and a folder that belongs to no project', async () => {
    expect(await next('07')).toEqual(refusal);
    expect(await p.msg(p.root, 'next')).toEqual(refusal);
  });

  it('writes nothing', async () => {
    const before = p.snapshot();

    await next();
    await next('01', '--json');

    expect(p.snapshot()).toEqual(before);
  });
});
