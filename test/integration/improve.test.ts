import { rmSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ADA, planningProject, type PlanningProject } from '../tools/planning-project';

const FILE = 'docs/improve.md';
const COMMIT = `${ADA}|docs: improve the project's documents`;
const TITLE = 'Share a list by link';
const ITEM = 'docs/roadmap/01-share-a-list-by-link/README.md';
const RULES = '# Naming\n\n## Files\n\n- **N-1** A file is named in small letters.\n';

const usageError = { code: 2, out: [], err: expect.stringMatching(/^error: .*\n$/) };
const refusal = { code: 1, out: [], err: expect.stringMatching(/^error: .*\n$/) };

let p: PlanningProject;

beforeEach(async () => {
  p = await planningProject('api');
});
afterEach(() => p.remove());

const msg = (...args: string[]) => p.msg(p.repo, ...args);
const start = () => msg('improve', 'start');
const done = () => msg('improve', 'done');
/** What the home holds that is not committed. */
const changes = () => p.git(p.home, 'status', '--porcelain', '--untracked-files=all');
const committedFiles = () =>
  p.git(p.home, 'show', '--format=', '--name-only', '--no-renames', 'HEAD').split('\n').sort();

/** Starts a run whose file holds these lines under Findings. */
async function startWith(...findings: string[]): Promise<void> {
  expect(await start()).toMatchObject({ code: 0 });
  p.write(FILE, `${p.read(FILE)}\n${findings.join('\n')}\n`);
}

const OPEN = '- [ ] stale: no folder has that name, at docs/naming.md N-1. Proposed: remove it.';
const TICKED = '- [x] unclear: "small" may mean short, at docs/naming.md N-1. Proposed: reword it.';
const LEFT =
  '- [ ] code disagrees: at src/One.ts:1.\n  (left: the code is wrong — rename the file)';

describe('msg improve start', () => {
  it('writes the file of the run, commits nothing, and prints its path', async () => {
    const commits = p.commits();

    expect(await start()).toEqual({ code: 0, out: [join(p.project, FILE)], err: '' });

    expect(p.read(FILE)).toMatch(/^# .+\n\n\*\*Started:\*\* 2026-12-27\n\n## Findings\n$/);
    expect(p.commits()).toEqual(commits);
  });

  it('refuses while a run is open, and says where it is and how far', async () => {
    await startWith(OPEN, TICKED);
    const before = p.snapshot();

    const result = await start();

    expect(result).toEqual(refusal);
    expect(result.err).toContain(join(p.project, FILE));
    expect(result.err).toContain('1 of 2');
    expect(p.snapshot()).toEqual(before);
  });

  it('starts again once the run is closed, or its file is deleted to give it up', async () => {
    await start();
    rmSync(join(p.project, FILE));
    await startWith(TICKED);
    await done();

    expect(await start()).toMatchObject({ code: 0 });

    expect(p.read(FILE)).not.toContain('unclear');
    expect(p.git(p.home, 'show', `HEAD:shop/${FILE}`)).toContain('unclear');
  });

  it.each([
    ['a file of that name that msg did not write', async () => p.write(FILE, '# Ideas\n\nMine.\n')],
    [
      'a closed run that was changed and not committed',
      async () => {
        await start();
        await done();
        p.write(FILE, `${p.read(FILE)}\nA note of mine.\n`);
      },
    ],
  ])('never replaces %s', async (_, arrange) => {
    await arrange();
    const before = p.snapshot();

    expect(await start()).toEqual(refusal);
    expect(p.snapshot()).toEqual(before);
  });

  it('refuses a project whose manifest names no rule doc, and takes one with the old ones', async () => {
    p.edit('project.yml', /^standards:\n(?: .*\n)+/m, '');
    expect(await start()).toEqual(refusal);

    p.edit('project.yml', /^structure:/m, 'areas:\n  Naming: docs/naming.md\n\nstructure:');
    expect(await start()).toMatchObject({ code: 0 });
  });
});

describe('msg improve done', () => {
  it('commits the docs of the run, closes it, and leaves every other change alone', async () => {
    await msg('item', 'new', TITLE);
    await msg('item', 'new', 'Send a summary');
    const other = 'docs/roadmap/02-send-a-summary/README.md';
    await startWith(
      TICKED,
      `- [ ] unclear: half a sentence, at ${other}:7. (left: another session writes it)`,
      `- [x] stale: the link is dead,\n  at ${ITEM}:9. Proposed: fix it.`,
    );
    p.write('docs/naming.md', RULES);
    p.write('../blog/docs/naming.md', '# Another project\n');
    p.edit(ITEM, '## Problem\n', '## Problem\n\nNobody can share a list.\n');
    p.edit(other, '## Problem\n', '## Problem\n\nHalf a sentence of another sess\n');
    p.git(p.home, 'add', `shop/${other}`);

    const result = await done();

    expect(result).toMatchObject({ code: 0, err: '' });
    expect(result.out[0]).toContain('3 findings');
    expect(result.out.filter((line) => line.includes(other))).toHaveLength(1);
    expect(result.out.join('\n')).not.toContain('blog');
    expect(p.commits()[0]).toBe(COMMIT);
    expect(committedFiles()).toEqual([`shop/${FILE}`, 'shop/docs/naming.md', `shop/${ITEM}`]);
    expect(p.read(FILE)).toMatch(/^\*\*Started:\*\* 2026-12-27 · \*\*Closed:\*\* 2026-12-27$/m);
    expect(changes()).toBe(`M  shop/${other}\n?? blog/docs/naming.md`);
  });

  it('leaves out a changed table file that a ticked finding names, and says why', async () => {
    const table = 'docs/roadmap/README.md';
    p.write(table, '# Roadmap\n');
    p.git(p.home, 'add', '--all');
    p.git(p.home, 'commit', '--quiet', '--message', 'an old table file');
    await startWith(`- [x] stale: a dead link, at ${table}:1. Proposed: remove it.`);
    p.write(table, `${p.read(table)}\nChanged by hand.\n`);

    const { code, out } = await done();

    expect(code).toBe(0);
    expect(out).toContainEqual(expect.stringMatching(/^ {2}skipped .*README\.md: .*table file/));
    expect(committedFiles()).toEqual([`shop/${FILE}`]);
    expect(changes()).toBe(`M shop/${table}`);
  });

  it('commits a move to the four standards docs: the manifest, the new docs, the old ones gone', async () => {
    p.edit(
      'project.yml',
      /^standards:\n(?: .*\n)+/m,
      'areas:\n  Api: docs/api.md\n  Ui: docs/ui.md\n',
    );
    for (const name of ['naming', 'architecture', 'stack', 'design']) {
      rmSync(join(p.project, `docs/${name}.md`));
    }
    p.write('docs/api.md', '# Api\n');
    p.write('docs/ui.md', '# Ui\n');
    p.git(p.home, 'add', '--all');
    p.git(p.home, 'commit', '--quiet', '--message', 'an old project');
    await startWith('- [x] migrate: two old docs. Proposed: write them as one.');
    p.edit('project.yml', /^areas:\n(?: .*\n)+/m, 'standards:\n  naming: docs/naming.md\n');
    p.write('docs/naming.md', RULES);
    p.git(p.home, 'rm', '--quiet', 'shop/docs/api.md');
    rmSync(join(p.project, 'docs/ui.md'));

    expect(await done()).toMatchObject({ code: 0, err: '' });

    expect(committedFiles()).toEqual(
      ['docs/api.md', FILE, 'docs/naming.md', 'docs/ui.md', 'project.yml'].map((f) => `shop/${f}`),
    );
    expect(changes()).toBe('');
  });

  it('refuses while a finding is open, lists it with its line, and changes nothing', async () => {
    const below = '\n\nA line of its own is no part of it. (left: x)\n';
    await startWith(TICKED, OPEN + below, LEFT, '- [ ] unclear: no reason, at S-1. (left: )');
    const before = p.snapshot();

    const { code, out, err } = await done();

    expect({ code, err }).toEqual({ code: 1, err: expect.stringMatching(/^error: .*\n$/) });
    expect(out).toEqual([
      expect.stringMatching(/line 8: .*no folder has that name/),
      expect.stringMatching(/line 14: .*no reason/),
    ]);
    expect(p.snapshot()).toEqual(before);
  });

  it('refuses each line that was meant as a finding and is none, which no count would hold', async () => {
    await startWith(
      TICKED,
      '  - A note below a finding is part of it.',
      '  - Code disagrees: indented, and no box.',
      '[ ] stale: no dash.',
      '- missing: no kind of finding, and no box.',
      '* [ ] stale: another bullet.',
      '> - [ ] stale: a quote.',
    );
    p.edit(FILE, '## Findings', '- naming 120\n\n## Findings');

    const { code, out } = await done();

    expect(code).toBe(1);
    expect(out).toEqual([11, 12, 13, 14, 15].map((at) => expect.stringContaining(`line ${at} `)));
  });

  it('refuses while msg check finds a problem, and lists it', async () => {
    await startWith(TICKED);
    p.write('docs/naming.md', `${RULES}\nN-1 goes with N-7.\n`);
    p.write(ITEM, `# 01 — ${TITLE}\n\n**Depends on:** 09 · **Status:** not-started\n`);
    const before = p.snapshot();

    const { code, out, err } = await done();

    expect({ code, err }).toEqual({ code: 1, err: expect.stringMatching(/^error: .*\n$/) });
    expect(out).toEqual([
      expect.stringMatching(/^ {2}problem {2}docs\/naming\.md .*N-7/),
      expect.stringContaining(`  problem  ${ITEM}`),
    ]);
    expect(p.snapshot()).toEqual(before);
  });

  it('keeps the run open and stages nothing when git refuses the commit', async () => {
    await startWith(TICKED);
    p.edit('project.yml', /^ {2}design: .*\n/m, '');
    p.git(p.home, 'rm', '--quiet', 'shop/docs/design.md');
    p.git(p.home, 'config', 'gpg.program', 'false');
    p.git(p.home, 'config', 'commit.gpgsign', 'true');
    const before = p.snapshot();

    expect(await done()).toEqual(refusal);
    expect(p.snapshot()).toEqual(before);
    expect(p.git(p.home, 'diff', '--cached', '--name-only')).toBe('');
  });

  it('refuses when no run is open: none was started, or it is closed', async () => {
    expect(await done()).toEqual(refusal);
    await start();
    expect(await done()).toMatchObject({ code: 0 });
    expect(await done()).toEqual(refusal);
  });
});

it('exits 2 for no action and for one that msg improve does not know', async () => {
  expect(await msg('improve')).toEqual(usageError);
  expect(await msg('improve', 'stop')).toEqual(usageError);
  expect(await msg('improve', 'start', 'now')).toEqual(usageError);
});

describe('an open run', () => {
  const RUN = ['improve', '1 of 3 findings open', '/msg:improve'];
  const cells = (lines: string[]) => lines.map((line) => line.split(/\s+·\s+/));

  beforeEach(() => startWith(TICKED, OPEN, LEFT));

  it('is a line of msg status, msg next and msg context, after the open items, until it is closed', async () => {
    expect(cells((await msg('status')).out)).toEqual([RUN]);
    expect(cells((await msg('next')).out)).toEqual([RUN]);

    await msg('item', 'new', TITLE);
    const both = [[`01 — ${TITLE}`, 'idea', '/msg:idea 01'], RUN];
    expect(cells((await msg('status')).out)).toEqual(both);
    // The one open item is printed whole, as it is with no run.
    const item = (await msg('next', '01')).out;
    expect(cells((await msg('next')).out)).toEqual([...cells(item), RUN]);
    await msg('item', 'new', 'Send a summary');
    expect(cells((await msg('next')).out)).toEqual(cells((await msg('status')).out));

    p.edit(FILE, OPEN, OPEN.replace('[ ]', '[x]'));
    expect(await done()).toMatchObject({ code: 0 });
    expect((await msg('status')).out).toHaveLength(2);
    expect((await msg('context')).out.join('\n')).not.toMatch(/improve run/i);
  });

  it('is none in a file of that name that msg did not write', async () => {
    p.write(FILE, `# Ideas\n\n${OPEN}\n`);

    expect((await msg('status')).out).toEqual(['nothing open in shop']);
  });

  it('is no item: the JSON of both commands is the same as without it', async () => {
    expect(JSON.parse((await msg('next', '--json')).out.join('\n'))).toBeNull();
    expect(JSON.parse((await msg('status', '--json')).out.join('\n'))).toEqual([]);
  });

  it('is named among the open work a session is told about', async () => {
    const { out } = await msg('context');

    const work = out.slice(out.indexOf('## Open work'), out.indexOf('## Commands'));
    expect(work).toContainEqual(expect.stringMatching(/1 of 3 findings.*\/msg:improve/));
  });
});
