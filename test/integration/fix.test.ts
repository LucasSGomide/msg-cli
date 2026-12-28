import { rmSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import {
  accept,
  BRANCH,
  breakHome,
  build,
  changed,
  code,
  fill,
  head,
  implement,
  met,
  must,
  p,
  project,
  ready,
  refusal,
  repairEmpty,
  report,
  SLUG,
  state,
  STORE,
  TASKS,
  TITLE,
} from '../tools/build-session';
import { ADA } from '../tools/planning-project';

afterEach(() => p.remove());

const FIX = 'Refuse an empty list';
const FILE = `${TASKS}/02-refuse-an-empty-list.md`;

const fix = (...args: string[]) => p.msg(p.repo, 'fix', ...args);
const next = async () =>
  JSON.parse((await p.msg(p.repo, 'next', '01', '--json')).out.join('\n')) as {
    step: string;
    do: string;
    note: string | null;
    build: { fix: boolean };
  };

/** An item whose one task is built, with the repository back on the target branch. */
async function built(): Promise<void> {
  await ready([STORE]);
  await accept(implement, 2);
  p.git(p.repo, 'checkout', '--quiet', 'main');
}

/** What a session writes into the task of a fix. */
const fillFix = (criterion = '- [ ] An empty list gets no link.', file = FILE) =>
  fill(file, {
    Context: 'An empty list gets a link that shows nothing.',
    'Acceptance criteria': criterion,
    References: '- `src/links.js`',
  });

describe('msg fix new', () => {
  it('adds the next task to the item, of the kind fix, and says how to go on', async () => {
    await built();
    const commits = p.commits();

    const result = await fix('new', '01', FIX, '--tier', 'light');

    expect(result).toEqual({
      code: 0,
      out: [`${p.project}/${FILE}`, 'fill it in, then: msg fix ready 01'],
      err: '',
    });
    expect(p.read(FILE).split('\n').slice(0, 3)).toEqual([
      `# 02 — ${FIX}`,
      '',
      '**Tier:** light · **Kind:** fix · **Depends on:** —',
    ]);
    // It is not filled in, so it is no part of the history yet.
    expect(p.commits()).toEqual(commits);
    expect((await p.msg(p.repo, 'status')).out).toEqual([
      `01 — ${TITLE}  ·  fix · task 02  ·  /msg:fix 01`,
    ]);
    expect(await next()).toMatchObject({ step: 'build', do: '/msg:fix 01', build: { fix: true } });
    expect(await build()).toMatchObject({ code: 1, err: expect.stringContaining('task 02') });
    expect(p.git(p.repo, 'branch', '--show-current')).toBe('main');
    // One that was left half way is found again, and no second one is opened.
    expect(await fix('new', '01', 'Another')).toEqual({
      ...refusal,
      err: expect.stringContaining(FILE),
    });
  });

  it('refuses an item that has no build, and one whose branch is gone', async () => {
    await ready([STORE]);
    expect(await fix('new', '01', FIX)).toEqual({
      ...refusal,
      err: 'error: item 01 has no build yet — a fix repairs something that was built\n',
    });

    await accept(implement, 2);
    p.git(p.repo, 'checkout', '--quiet', 'main');
    p.git(p.repo, 'branch', '--quiet', '-D', BRANCH);
    expect(await fix('new', '01', FIX)).toEqual({
      ...refusal,
      err: `error: the branch ${BRANCH} is gone — if item 01 has shipped, repair it with msg hotfix new "<title>"\n`,
    });
    expect(p.git(p.home, 'status', '--porcelain')).toBe('');
  });

  it.each([
    ['was merged', () => p.git(p.repo, 'merge', '--quiet', '--no-ff', '--no-edit', BRANCH)],
    ['is recorded as shipped', async () => must(await p.msg(p.repo, 'ship', '01', '--anyway'))],
  ])('refuses an item that %s, also while its branch is still there', async (_, shipIt) => {
    await built();
    await shipIt();

    expect(await fix('new', '01', FIX)).toEqual({
      ...refusal,
      err: expect.stringContaining('msg hotfix new'),
    });
  });

  it('gives a number a build has used to no other fix, also once its file is gone', async () => {
    await built();
    must(await fix('new', '01', FIX));
    fillFix();
    must(await fix('ready', '01'));
    rmSync(join(p.project, FILE));
    // Nothing is left to build without it.
    must(await build());

    const [path] = must(await fix('new', '01', 'Another')).out;

    expect(path).toMatch(/\/03-another\.md$/);
  });
});

describe('msg fix ready', () => {
  it('refuses a fix that is not filled in or whose box is ticked, and lists why', async () => {
    await built();
    expect(await fix('ready', '01')).toEqual(refusal);
    must(await fix('new', '01', FIX));
    const before = p.snapshot();

    const empty = await fix('ready', '01');
    expect(empty).toMatchObject({ code: 1, err: expect.stringMatching(/^error: .*\n$/) });
    expect(empty.out.length).toBeGreaterThan(1);
    for (const line of empty.out) expect(line).toMatch(/^ {2}problem {2}/);
    expect(p.snapshot()).toEqual(before);

    fillFix('- [x] An empty list gets no link.');
    expect(await fix('ready', '01')).toMatchObject({
      code: 1,
      out: [expect.stringContaining('ticked')],
    });
    expect(await next()).toMatchObject({ do: '/msg:fix 01' });
    expect(p.git(p.repo, 'branch', '--show-current')).toBe('main');
  });

  it('refuses while the repository has changes, before it records anything', async () => {
    await built();
    must(await fix('new', '01', FIX));
    fillFix();
    p.git(p.repo, 'checkout', '--quiet', BRANCH);
    code('notes.txt', 'mine\n');
    const before = p.snapshot();

    expect(await fix('ready', '01')).toEqual(refusal);

    expect(p.snapshot()).toEqual(before);
  });

  it('changes nothing when the build cannot go on, or when the home cannot commit', async () => {
    await built();
    must(await fix('new', '01', FIX));
    fillFix();
    const before = p.snapshot();
    breakHome();
    expect(await fix('ready', '01')).toEqual(refusal);
    expect(p.snapshot()).toEqual(before);
    expect(p.git(p.repo, 'branch', '--show-current')).toBe('main');

    breakHome(false);
    p.git(p.repo, 'branch', '--quiet', '-D', BRANCH);
    expect(await fix('ready', '01')).toEqual({
      ...refusal,
      err: expect.stringContaining(BRANCH),
    });
    expect(p.snapshot()).toEqual(before);
  });

  it('opens a fix beside a task that is being built, whose change stays in the tree', async () => {
    await built();
    must(await fix('new', '01', FIX));
    fillFix();
    must(await fix('ready', '01'));
    repairEmpty();
    const before = changed();
    const another = `${TASKS}/03-another.md`;
    must(await fix('new', '01', 'Another'));
    fillFix(undefined, another);

    must(await fix('ready', '01'));

    expect(p.commits()[0]).toBe(`${ADA}|docs: item 01, fix 03 opened`);
    expect(changed()).toBe(before);

    // The next one is empty when the build comes to it: what was accepted is said first.
    p.edit(another, '- [ ] An empty list gets no link.', '');
    must(await build('--done', 'implement'));
    must(await report({ criteria: [met(1)] }));
    const { code, out } = await build('--done', 'verify');
    expect(code).toBe(1);
    expect(out[0]).toBe(`task 02 accepted · commit ${head().slice(0, 7)}`);
    expect(out[1]).toMatch(/^ {2}problem {2}/);
  });

  it('commits the fix in the home and builds it on the branch of the item, to its commit', async () => {
    await built();
    const shipped = p.git(p.repo, 'rev-parse', BRANCH);
    must(await fix('new', '01', FIX));
    fillFix();
    expect(await next()).toMatchObject({ do: '/msg:build 01', build: { fix: true } });

    const result = must(await fix('ready', '01'));

    expect(p.commits()[0]).toBe(`${ADA}|docs: item 01, fix 02 opened`);
    const committed = p.git(p.home, 'show', `HEAD:shop/${FILE}`);
    for (const part of ['**Tier:** standard', 'An empty list gets no link.']) {
      expect(committed).toContain(part);
    }
    expect(p.git(p.home, 'show', 'HEAD:shop/docs/roadmap/README.md')).toMatch(
      /\(01-.*\| in-progress \|/,
    );
    expect(result.out).toEqual((await build()).out);
    expect(p.git(p.repo, 'branch', '--show-current')).toBe(BRANCH);
    expect(head()).toBe(shipped);
    expect(state().build!.done).toBeUndefined();
    expect((await p.msg(p.repo, 'status')).out).toEqual([
      `01 — ${TITLE}  ·  fix · task 02  ·  /msg:build 01`,
    ]);
    // It is under way, so there is nothing to make ready.
    expect(await fix('ready', '01')).toEqual(refusal);
    // Another one that is still empty waits behind it, and does not change what is due.
    const [another = ''] = must(await fix('new', '01', 'Another')).out;
    expect(await next()).toMatchObject({ do: '/msg:build 01' });
    rmSync(another);

    await accept(repairEmpty, 1);

    expect(p.git(p.repo, 'log', '-1', '--format=%s', BRANCH)).toBe(`fix: ${FIX}`);
    expect(state().build!.tasks['02']!.red!.files).toEqual(['test/empty.test.js']);
    expect(p.git(p.home, 'show', 'HEAD:shop/docs/roadmap/README.md')).toContain(
      `[01](${SLUG}/README.md) | ${TITLE} | feature | — | done |`,
    );
  });
});

describe('the arguments of msg fix', () => {
  it.each([
    [['fix']],
    [['fix', 'open', '01', FIX]],
    [['fix', 'new', '01']],
    [['fix', 'new', '01', 'Refuse', 'an empty list']],
    [['fix', 'ready']],
  ])('exits 2 for %j', async (args) => {
    await project();

    expect(await p.msg(p.repo, ...args)).toEqual({ ...refusal, code: 2 });
  });
});
