import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  accept,
  addTask,
  BRANCH,
  breakHome,
  changed,
  code,
  commit,
  DOC,
  fill,
  FIX,
  head,
  implement,
  must,
  p,
  project,
  ready,
  refusal,
  repairEmpty,
  state,
  STATE,
  STORE,
  taskFile,
  TITLE,
} from '../tools/build-session';
import { ADA, LATER, NOW } from '../tools/planning-project';

afterEach(() => p.remove());

const ship = (...args: string[]) => p.msg(p.repo, 'ship', '01', ...args);
const status = async () => (await p.msg(p.repo, 'status')).out;
const next = async () =>
  JSON.parse((await p.msg(p.repo, 'next', '01', '--json')).out.join('\n')) as object;
const branches = () =>
  p.git(p.repo, 'for-each-ref', '--format=%(refname) %(objectname)').split('\n');

const WAITS = [`built, waits to ship  ·  01 — ${TITLE}  ·  msg ship 01`];
const NOTHING = ['nothing open in shop'];
const SHIPPED = { step: null, do: null, ship: 'shipped' };

/** An item whose one task is built, with the repository back on the target branch. */
async function built(): Promise<void> {
  await ready([STORE]);
  await accept(implement, 2);
  p.git(p.repo, 'checkout', '--quiet', 'main');
}

/** The branch goes once it is merged, as a person or a host does it. */
const deleteBranch = () => p.git(p.repo, 'branch', '--quiet', '-D', BRANCH);

describe('an item that is built', () => {
  it('waits to ship until its branch reaches the target, and is then no longer open', async () => {
    await built();

    expect(await status()).toEqual(WAITS);
    expect(await next()).toMatchObject({
      step: null,
      do: null,
      note: expect.stringContaining(BRANCH),
      ship: 'waits',
      build: { open: false, branch: BRANCH },
    });
    expect(await ship()).toEqual({
      ...refusal,
      err: `error: ${BRANCH} has not reached main — merge it first, or record it anyway with --anyway (a squash merge may leave no trace msg can see)\n`,
    });
    expect(state().shipped).toBeUndefined();

    p.git(p.repo, 'merge', '--quiet', '--no-ff', '--no-edit', BRANCH);
    deleteBranch();

    expect(await status()).toEqual(NOTHING);
    expect(await next()).toMatchObject(SHIPPED);
  });

  it('has shipped once the target branch of the remote holds it', async () => {
    await built();
    p.git(p.repo, 'update-ref', 'refs/remotes/origin/main', BRANCH);
    deleteBranch();

    expect(await status()).toEqual(NOTHING);
  });

  it('is seen in a squash merge that lists its commits, and in no other until --anyway records it', async () => {
    await built();
    p.git(p.repo, 'merge', '--quiet', '--squash', BRANCH);
    p.git(p.repo, 'commit', '--quiet', '--message', 'feat: share a list');

    expect(await status()).toEqual(WAITS);
    must(await ship('--anyway'));
    expect(state().shipped).toEqual({ done: NOW });
    expect(await status()).toEqual(NOTHING);

    p.git(p.repo, 'reset', '--quiet', '--hard', 'HEAD~1');
    p.git(p.home, 'reset', '--quiet', '--hard', 'HEAD~1');
    expect(await status()).toEqual(WAITS);
    p.git(p.repo, 'merge', '--quiet', '--squash', BRANCH);
    // The message git itself writes: the commits of the branch, indented.
    p.git(p.repo, 'commit', '--quiet', '--no-edit');
    expect(await status()).toEqual(NOTHING);
  });
});

it('leaves changed table files out of every commit, from msg item new to msg hotfix new', async () => {
  const tables = ['docs/roadmap/README.md', 'docs/tasks/README.md'];
  await ready([STORE]);
  for (const table of tables) p.write(table, 'Changed by hand.\n');
  const since = p.git(p.home, 'rev-parse', 'HEAD');

  must(await p.msg(p.repo, 'item', 'new', 'Send a summary'));
  await accept(implement, 2);
  p.git(p.repo, 'checkout', '--quiet', 'main');
  must(await p.msg(p.repo, 'fix', 'new', '01', FIX.title));
  fill(taskFile(2, FIX), {
    Context: 'What the fix is for.',
    'Acceptance criteria': FIX.criteria,
    References: '- The item, Rules and Work. A-12.',
  });
  must(await p.msg(p.repo, 'fix', 'ready', '01'));
  await accept(repairEmpty, 1);
  p.git(p.repo, 'checkout', '--quiet', 'main');
  must(await ship('--anyway'));
  must(await p.msg(p.repo, 'hotfix', 'new', 'Refuse a long list'));

  const committed = p.git(p.home, 'log', '--format=', '--name-only', `${since}..HEAD`).split('\n');
  expect(committed).not.toContain(`shop/${tables[0]}`);
  expect(committed).not.toContain(`shop/${tables[1]}`);
});

describe('an item that depends on another', () => {
  const SECOND = '02-send-a-list-by-mail';
  const WAIT =
    'waits for item 01, which has not shipped — msg next 01 says what is due, or take 01 out of Depends on when there is no need to wait';
  const NOTE = `it ${WAIT}`;
  const LINE = '02 — Send a list by mail  ·  build  ·  waits for item 01';

  /** Item 02, planned like item 01, which it depends on. */
  function second(): void {
    const FIRST = BRANCH.replace('feat/', '');
    for (const folder of ['docs/roadmap', 'docs/tasks']) {
      cpSync(join(p.project, folder, FIRST), join(p.project, folder, SECOND), { recursive: true });
    }
    p.edit(`docs/roadmap/${SECOND}/README.md`, `# 01 — ${TITLE}`, '# 02 — Send a list by mail');
    p.edit(`docs/roadmap/${SECOND}/README.md`, '**Depends on:** —', '**Depends on:** 01');
    p.edit(`docs/roadmap/${SECOND}/state.json`, '"item": "01"', '"item": "02"');
  }
  const nextSecond = async () =>
    JSON.parse((await p.msg(p.repo, 'next', '02', '--json')).out.join('\n')) as object;
  const buildSecond = () => p.msg(p.repo, 'build', '02');

  it('is not built before what it depends on has reached the target branch', async () => {
    await ready([STORE]);
    second();

    expect(await nextSecond()).toMatchObject({ step: 'build', do: null, note: NOTE });
    expect((await status())[1]).toBe(LINE);
    expect((await p.msg(p.repo, 'context')).out).toContain(
      `- 02 — Send a list by mail: the step build is due, but ${NOTE}.`,
    );
    const before = [head(), branches(), p.snapshot()];
    expect(await buildSecond()).toEqual({
      ...refusal,
      err: `error: item 02 ${WAIT}\n`,
    });
    expect([head(), branches(), p.snapshot()]).toEqual(before);

    await accept(implement, 2);
    p.git(p.repo, 'checkout', '--quiet', 'main');
    expect(await status()).toEqual([LINE, ...WAITS]);
    expect(await buildSecond()).toMatchObject(refusal);

    p.git(p.repo, 'merge', '--quiet', BRANCH);
    expect(await nextSecond()).toMatchObject({ do: '/msg:build 02', note: null });
    must(await buildSecond());

    // A build that has started waits for nothing.
    p.git(p.repo, 'update-ref', 'refs/heads/main', 'main~1');
    expect(await nextSecond()).toMatchObject({ do: '/msg:build 02', note: null });
  });

  it('is not built from a target branch that lacks what the one of the remote holds', async () => {
    await ready([STORE]);
    second();
    await accept(implement, 2);
    p.git(p.repo, 'checkout', '--quiet', 'main');
    must(await ship('--anyway'));
    expect(await nextSecond()).toMatchObject({ do: '/msg:build 02' });
    p.git(p.repo, 'update-ref', 'refs/remotes/origin/main', BRANCH);

    expect(await buildSecond()).toEqual({
      ...refusal,
      err: 'error: main lacks commits that origin/main holds, and item 02 builds on them — go to main, run git pull, then run this again\n',
    });
    p.git(p.repo, 'merge', '--quiet', 'origin/main');
    must(await buildSecond());

    expect(existsSync(join(p.repo, 'src/links.js'))).toBe(true);
  });

  it('goes by the status of an item msg keeps no state for', async () => {
    await ready([STORE]);
    second();
    rmSync(join(p.root, 'homes', 'work', STATE));
    p.edit(DOC, /\*\*Status:\*\* \S+/, '**Status:** in-progress');
    expect(await nextSecond()).toMatchObject({ do: null, note: NOTE });

    p.edit(DOC, '**Status:** in-progress', '**Status:** done');

    expect(await nextSecond()).toMatchObject({ do: '/msg:build 02' });
  });
});

describe('msg ship', () => {
  it('records the day an item shipped and commits it in the home, and builds what is added later', async () => {
    await built();
    p.git(p.repo, 'merge', '--quiet', BRANCH);

    const result = must(await ship());

    expect(state().shipped).toEqual({ done: NOW });
    expect(p.commits()[0]).toBe(`${ADA}|docs: item 01, shipped`);
    expect(p.git(p.home, 'status', '--porcelain')).toBe('');
    expect(result.out[0]).toBe('recorded shipped');
    expect(await next()).toMatchObject(SHIPPED);
    // The day that is recorded stays.
    vi.stubEnv('MSG_NOW', LATER);
    must(await ship());
    expect(state().shipped).toEqual({ done: NOW });

    await addTask(2, FIX);
    expect(await next()).toMatchObject({ step: 'build', ship: null });
    must(await p.msg(p.repo, 'build', '01'));
    expect(state().shipped).toBeUndefined();
  });

  it('refuses an item that is not built, also with --anyway', async () => {
    await ready([STORE]);

    expect(await ship()).toEqual(refusal);
    expect(await ship('--anyway')).toEqual(refusal);
    expect(state().shipped).toBeUndefined();
  });

  it('takes no item with a fix that is not built, and says how to go on', async () => {
    await built();
    const [file = ''] = must(await p.msg(p.repo, 'fix', 'new', '01', FIX.title)).out;

    expect(await ship('--anyway')).toEqual({ ...refusal, err: expect.stringContaining(file) });
    expect(state().shipped).toBeUndefined();

    rmSync(file);
    must(await ship('--anyway'));
  });

  it('closes with --anyway an item whose fix was dropped once its branch was gone', async () => {
    await built();
    await addTask(2, FIX);
    must(await p.msg(p.repo, 'fix', 'ready', '01'));
    p.git(p.repo, 'checkout', '--quiet', 'main');
    rmSync(join(p.project, taskFile(2, FIX)));
    // While its branch is there, the build can still end.
    expect(await ship('--anyway')).toEqual(refusal);
    deleteBranch();

    must(await ship('--anyway'));

    expect(state().shipped).toEqual({ done: NOW });
    expect(await next()).toMatchObject(SHIPPED);
  });

  it('exits 2 for --anyway with --merge, and for no item', async () => {
    await project();

    expect(await ship('--anyway', '--merge')).toEqual({ ...refusal, code: 2 });
    expect(await p.msg(p.repo, 'ship')).toEqual({ ...refusal, code: 2 });
  });
});

describe('msg ship --merge', () => {
  const SLUG = '01-links-have-no-token';
  const HOTFIX = `hotfix/${SLUG}`;

  /** A hotfix that is built, with its branch checked out. */
  async function hotfixed(change = implement): Promise<void> {
    await project();
    must(await p.msg(p.repo, 'hotfix', 'new', 'Links have no token'));
    fill(`docs/roadmap/${SLUG}/README.md`, { Problem: 'What.', Cause: 'Why.', Fix: 'How.' });
    fill(`docs/tasks/${SLUG}/${SLUG}.md`, {
      Context: 'What the task is for.',
      'Acceptance criteria': '- [ ] A link has a token.',
      References: '- `src/links.js`',
    });
    must(await p.msg(p.repo, 'hotfix', 'ready', '01'));
    await accept(change, 1);
  }

  /** A file of the person that git ignores, so that the tree counts as clean. */
  function ignored(name: string): void {
    writeFileSync(join(p.repo, '.git/info/exclude'), `${name}\n`);
    writeFileSync(join(p.repo, name), 'mine\n');
  }

  it('merges a hotfix into the target branch with a merge commit, records it, and pushes nothing', async () => {
    await hotfixed();
    const remote = join(p.root, 'remote.git');
    p.git(p.root, 'init', '--quiet', '--bare', remote);
    p.git(p.repo, 'remote', 'add', 'origin', remote);
    p.git(p.repo, 'push', '--quiet', 'origin', 'main');
    const [main, fixed] = [p.git(p.repo, 'rev-parse', 'main'), head()];
    // Neither a tag with the name of the branch nor a setting of git changes what is merged.
    p.git(p.repo, 'tag', HOTFIX, main);
    p.git(p.repo, 'config', 'branch.main.mergeOptions', '--no-commit');

    must(await ship('--merge'));

    expect(p.git(p.repo, 'branch', '--show-current')).toBe('main');
    expect(p.git(p.repo, 'log', '-1', '--format=%P')).toBe(`${main} ${fixed}`);
    expect(p.git(p.repo, 'rev-parse', `refs/heads/${HOTFIX}`)).toBe(fixed);
    expect(p.git(remote, 'rev-parse', 'main')).toBe(main);
    expect(p.git(remote, 'branch', '--format=%(refname:short)')).toBe('main');
    expect(state().shipped).toEqual({ done: NOW });
    expect(p.commits()[0]).toBe(`${ADA}|docs: item 01, shipped`);
  });

  it('leaves both branches, the tree and the state as they were when the merge conflicts', async () => {
    await hotfixed();
    p.git(p.repo, 'checkout', '--quiet', 'main');
    commit('src/links.js', 'exports.token = () => 1;\n');
    p.git(p.repo, 'checkout', '--quiet', '-b', 'other');
    const before = [...branches(), ...p.snapshot()];

    const result = await ship('--merge');

    expect(result).toMatchObject({ code: 1, err: expect.stringMatching(/^error: .*\n$/) });
    expect(result.err).toContain('src/links.js');
    expect([...branches(), ...p.snapshot()]).toEqual(before);
    expect(p.git(p.repo, 'branch', '--show-current')).toBe('other');
    expect(changed()).toBe('');
    expect(existsSync(join(p.repo, '.git/MERGE_HEAD'))).toBe(false);
  });

  it('merges nothing when the branch does not hold what was built', async () => {
    await hotfixed();
    p.git(p.repo, 'checkout', '--quiet', 'main');
    p.git(p.repo, 'branch', '--quiet', '--force', HOTFIX, 'main');
    const before = [...branches(), ...p.snapshot()];

    expect(await ship('--merge')).toEqual({ ...refusal, err: expect.stringContaining(HOTFIX) });

    expect([...branches(), ...p.snapshot()]).toEqual(before);
  });

  it('keeps a file git ignores that the target branch or the hotfix would overwrite', async () => {
    await hotfixed(() => {
      implement();
      code('fix.log', 'of the hotfix\n');
    });
    p.git(p.repo, 'checkout', '--quiet', 'main');
    commit('main.log', 'of main\n');
    const before = branches();
    ignored('fix.log');

    expect(await ship('--merge')).toEqual({ ...refusal, err: expect.stringContaining('fix.log') });
    expect(readFileSync(join(p.repo, 'fix.log'), 'utf8')).toBe('mine\n');

    rmSync(join(p.repo, 'fix.log'));
    p.git(p.repo, 'checkout', '--quiet', HOTFIX);
    ignored('main.log');

    expect(await ship('--merge')).toEqual({ ...refusal, err: expect.stringContaining('main.log') });
    expect(readFileSync(join(p.repo, 'main.log'), 'utf8')).toBe('mine\n');
    expect(p.git(p.repo, 'branch', '--show-current')).toBe(HOTFIX);
    expect(branches()).toEqual(before);
  });

  it('merges nothing when git cannot go to the target branch', async () => {
    await hotfixed();
    p.git(p.repo, 'worktree', 'add', '--quiet', join(p.root, 'second'), 'main');
    const before = [...branches(), ...p.snapshot()];

    expect(await ship('--merge')).toEqual({ ...refusal, err: expect.stringContaining('main') });

    expect([...branches(), ...p.snapshot()]).toEqual(before);
    expect(p.git(p.repo, 'branch', '--show-current')).toBe(HOTFIX);
  });

  it('says that the merge stands when the home cannot commit, and records nothing', async () => {
    await hotfixed();
    breakHome();
    const before = p.snapshot();

    const result = await ship('--merge');

    expect(result).toEqual({
      ...refusal,
      out: [expect.stringMatching(/^merged .* not pushed$/)],
    });
    expect(p.snapshot()).toEqual(before);
  });

  it('merges a hotfix that was recorded with --anyway before it was merged', async () => {
    await hotfixed();
    must(await ship('--anyway'));

    must(await ship('--merge'));

    expect(p.git(p.repo, 'merge-base', '--is-ancestor', HOTFIX, 'main')).toBe('');
  });

  it('merges nothing while the repository has changes', async () => {
    await hotfixed();
    code('notes.txt', 'mine\n');
    const before = branches();

    expect(await ship('--merge')).toEqual(refusal);

    expect(branches()).toEqual(before);
    expect(p.git(p.repo, 'branch', '--show-current')).toBe(HOTFIX);
  });

  it('is only for a hotfix', async () => {
    await built();
    const before = branches();

    expect(await ship('--merge')).toEqual(refusal);

    expect(branches()).toEqual(before);
  });
});
