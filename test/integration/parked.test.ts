import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { delimiter, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { deleteParked } from '../../src/core/parked';
import { ADA, planningProject, type PlanningProject } from '../tools/planning-project';

const OLD = 'docs/prompts/01-old.md';
const OTHER = 'docs/prompts/02-other.md';
const LAST = 'docs/prompts/09-last.md';
const SPIKE = 'docs/explorations/01-spike.md';
const LAST_SPIKE = 'docs/explorations/02-last.md';

const prompt = (title: string, status: string) =>
  `# Goal: ${title}\n\n**Status:** ${status}\n\n## Context\n\nWhy.\n`;
const exploration = (number: string, title: string, status: string) =>
  `# ${number} — ${title}\n\n**Status:** ${status} · **Verdict:** —\n`;

let p: PlanningProject;

beforeEach(async () => {
  p = await planningProject();
  p.write(LAST, prompt('Go last', 'not-started'));
  p.write(LAST_SPIKE, exploration('02', 'The last', 'not-started'));
  on('2026-12-01');
  commit();
});

afterEach(() => p.remove());

/** Sets the day, for msg and for the commits git makes. */
function on(day: string): void {
  vi.stubEnv('MSG_NOW', `${day}T12:00:00.000Z`);
  vi.stubEnv('GIT_COMMITTER_DATE', `${day}T12:00:00Z`);
}

function commit(): void {
  p.git(p.home, 'add', '--all');
  p.git(p.home, 'commit', '--quiet', '--message', 'by hand');
}

const startSession = () => p.msg(p.repo, 'context', '--hook', 'SessionStart');
const isThere = (path: string) => existsSync(join(p.project, path));

/** Two prompts and an exploration, parked in the commit that adds them. */
function addParked(): void {
  on('2027-01-01');
  p.write(OLD, prompt('Clean up', 'parked'));
  p.write(OTHER, prompt('Tidy up', 'parked'));
  p.write(SPIKE, exploration('01', 'A spike', 'parked'));
  commit();
}

describe('the start of a session', () => {
  it('deletes what was parked more than 30 days ago, and no day earlier', async () => {
    addParked();

    for (const day of ['2026-12-20', '2027-01-31']) {
      on(day);
      await startSession();
      expect([OLD, OTHER, SPIKE].filter(isThere), day).toEqual([OLD, OTHER, SPIKE]);
    }

    on('2027-02-01');
    await startSession();
    expect([OLD, OTHER, SPIKE, LAST, LAST_SPIKE].filter(isThere)).toEqual([LAST, LAST_SPIKE]);
  });

  it('is the only one that deletes, and only in its own project', async () => {
    const theirs = '../pay/docs/prompts/01-old.md';
    p.write('../pay/project.yml', p.read('project.yml'));
    p.write(theirs, prompt('Theirs', 'parked'));
    p.write('../pay/docs/prompts/02-last.md', prompt('Last', 'not-started'));
    addParked();
    on('2027-03-01');

    await p.msg(p.repo, 'context');
    await p.msg(p.repo, 'context', '--hook', 'SubagentStart');
    expect(isThere(OLD)).toBe(true);

    await startSession();
    expect([OLD, theirs].filter(isThere)).toEqual([theirs]);
  });

  it('asks git nothing when nothing is parked', () => {
    vi.stubEnv('PATH', p.repo);

    expect(() => deleteParked({ home: p.home, name: 'shop', folder: p.project })).not.toThrow();
  });
});

describe('the days', () => {
  it('count from the last time it was parked, whatever changed in its text since', async () => {
    p.write(OLD, prompt('Clean up', 'not-started'));
    commit();
    await p.msg(p.repo, 'prompt', '01', 'parked');
    on('2027-01-01');
    await p.msg(p.repo, 'prompt', '01', 'not-started');
    await p.msg(p.repo, 'prompt', '01', 'parked');
    on('2027-01-20');
    p.edit(OLD, 'Why.', 'Because.');
    commit();

    on('2027-01-31');
    await startSession();
    expect(isThere(OLD)).toBe(true);

    on('2027-02-01');
    await startSession();
    expect(isThere(OLD)).toBe(false);
  });

  it('start again when it was taken up and parked again on a branch that was merged', async () => {
    addParked();
    p.git(p.home, 'switch', '--quiet', '--create', 'second-machine');
    on('2027-01-20');
    await p.msg(p.repo, 'prompt', '01', 'not-started');
    await p.msg(p.repo, 'prompt', '01', 'parked');
    p.git(p.home, 'switch', '--quiet', '-');
    p.edit(LAST, 'Why.', 'Because.');
    commit();
    p.git(p.home, 'merge', '--quiet', '--no-edit', 'second-machine');

    on('2027-02-01');
    await startSession();

    expect([OLD, OTHER].filter(isThere)).toEqual([OLD]);
  });

  it('start again when the cleanup is reverted', async () => {
    addParked();
    on('2027-02-01');
    await startSession();
    p.git(p.home, 'revert', '--no-edit', 'HEAD');

    on('2027-03-03');
    await startSession();
    expect([OLD, OTHER, SPIKE].filter(isThere)).toEqual([OLD, OTHER, SPIKE]);

    on('2027-03-04');
    await startSession();
    expect([OLD, OTHER, SPIKE].filter(isThere)).toEqual([]);
  });
});

describe('what is kept', () => {
  const hide = (path: string) =>
    p.git(p.project, 'update-index', '--skip-worktree', join(p.project, path));

  it.each([
    ['is changed', () => p.edit(OLD, 'Why.', 'Mine.')],
    [
      'is changed in the index only',
      () => {
        const before = p.read(OLD);
        p.edit(OLD, 'Why.', 'Mine.');
        p.git(p.home, 'add', '--all');
        p.write(OLD, before);
      },
    ],
    ['is untracked', () => p.git(p.project, 'rm', '--quiet', '--cached', OLD)],
    [
      'is ignored',
      () => {
        p.git(p.project, 'rm', '--quiet', '--cached', OLD);
        p.write('.gitignore', OLD);
        commit();
      },
    ],
    [
      'has a change git was told not to report',
      () => {
        hide(OLD);
        p.edit(OLD, 'Why.', 'Mine.');
      },
    ],
    [
      'is parked in no commit, which git was told not to report',
      () => {
        p.edit(OLD, 'parked', 'not-started');
        commit();
        hide(OLD);
        p.edit(OLD, 'not-started', 'parked');
      },
    ],
  ])('a document that %s, and the others go', async (_, arrange) => {
    addParked();
    arrange();
    const before = p.read(OLD);

    on('2027-03-01');
    await startSession();

    expect([OLD, OTHER, SPIKE].filter(isThere)).toEqual([OLD]);
    expect(p.read(OLD)).toBe(before);
  });

  it('every document with the highest number of its kind, until there is a higher one', async () => {
    const twice = 'docs/prompts/09-twice.md';
    addParked();
    p.write(LAST, prompt('Go last', 'parked'));
    p.write(twice, prompt('Go last too', 'parked'));
    p.write(LAST_SPIKE, exploration('02', 'The last', 'parked'));
    commit();

    on('2027-02-01');
    await startSession();
    expect([OLD, SPIKE, LAST, twice, LAST_SPIKE].filter(isThere)).toEqual([
      LAST,
      twice,
      LAST_SPIKE,
    ]);

    p.write('docs/prompts/10-new.md', prompt('Go on', 'done'));
    p.write('docs/explorations/03-new.md', '# 03 — No state yet\n');
    await startSession();
    expect([LAST, twice, LAST_SPIKE].filter(isThere)).toEqual([]);
  });
});

describe('the commit', () => {
  it('holds the deleted documents alone, and names each', async () => {
    addParked();
    p.write('docs/staged.md', 'staged\n');
    p.git(p.home, 'add', '--all');
    p.edit(LAST, 'Why.', 'Because.');
    const status = p.git(p.home, 'status', '--porcelain');
    const check = await p.msg(p.repo, 'check');

    on('2027-02-01');
    await startSession();

    const show = p.git(p.home, 'show', '--name-status', '--format=%an|%ae|%cn|%ce|%B', 'HEAD');
    expect(show.split('\n').filter(Boolean)).toEqual([
      `${ADA}|docs: delete what stayed parked too long`,
      'prompt 01 — Clean up, parked since 2027-01-01',
      'prompt 02 — Tidy up, parked since 2027-01-01',
      'exploration 01 — A spike, parked since 2027-01-01',
      `D\tshop/${SPIKE}`,
      `D\tshop/${OLD}`,
      `D\tshop/${OTHER}`,
    ]);
    expect(p.git(p.home, 'status', '--porcelain')).toBe(status);
    expect((await p.msg(p.repo, 'prompt')).out.join('\n')).not.toContain('parked');
    expect((await p.msg(p.repo, 'exploration')).out.join('\n')).not.toContain('parked');
    expect(await p.msg(p.repo, 'check')).toEqual(check);
  });

  it.each([
    [
      'the home names no committer',
      () => {
        const homeYml = '../home.yml';
        p.edit(homeYml, /^ {2}name: .*\n/m, '');
      },
    ],
    [
      'git refuses the commit',
      () => {
        p.git(p.home, 'config', 'commit.gpgSign', 'true');
        p.git(p.home, 'config', 'gpg.program', 'false');
      },
    ],
    [
      'the system does not let msg delete one of them',
      () => chmodSync(join(p.project, 'docs/explorations'), 0o555),
    ],
  ])('is not made when %s, and each document is as it was', async (_, arrange) => {
    addParked();
    arrange();
    on('2027-02-01');
    const before = p.snapshot();
    const status = p.git(p.home, 'status', '--porcelain');
    const context = await p.msg(p.repo, 'context');

    const { code, out } = await startSession();

    chmodSync(join(p.project, 'docs/explorations'), 0o755);
    expect(p.snapshot()).toEqual(before);
    expect(p.git(p.home, 'status', '--porcelain')).toBe(status);
    expect(code).toBe(0);
    expect(JSON.parse(out.join('\n'))).toEqual({
      hookSpecificOutput: {
        hookEventName: 'SessionStart',
        additionalContext: context.out.join('\n'),
      },
    });
  });

  it('is not made twice when another session deletes the same a moment before', async () => {
    addParked();
    const real = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
    const bin = join(p.root, 'bin');
    mkdirSync(bin);
    // The other session commits at the moment this one is about to.
    const theirs = `[ "$1" = commit ] && '${real}' commit --quiet --message theirs`;
    writeFileSync(join(bin, 'git'), `#!/bin/sh\n${theirs}\nexec '${real}' "$@"\n`, { mode: 0o755 });
    vi.stubEnv('PATH', `${bin}${delimiter}${process.env.PATH}`);

    on('2027-02-01');
    await startSession();

    expect(p.commits()[0]).toMatch(/\|theirs$/);
    expect([OLD, OTHER, SPIKE].filter(isThere)).toEqual([]);
    expect(p.git(p.home, 'status', '--porcelain')).toBe('');
  });
});
