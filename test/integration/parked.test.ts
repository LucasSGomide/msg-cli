import { execFileSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { delimiter, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { deleteParked } from '../../src/core/parked';
import { newState, writeState } from '../../src/core/state';
import { ADA, planningProject, type PlanningProject } from '../tools/planning-project';

/** Told of each file msg is about to read or to look at. */
const files = vi.hoisted(() => ({ onUse: (_call: string, _path: unknown): void => {} }));
vi.mock('node:fs', async (original) => {
  const fs = await original<typeof import('node:fs')>();
  const told = <T extends 'lstatSync' | 'readFileSync'>(call: T) =>
    ((path: string, ...rest: []) => {
      files.onUse(call, path);
      return fs[call](path, ...rest);
    }) as (typeof fs)[T];
  return { ...fs, lstatSync: told('lstatSync'), readFileSync: told('readFileSync') };
});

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

afterEach(() => {
  files.onUse = () => {};
  p.remove();
});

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

/** What the hook printed, which is one line of JSON. */
async function hooked() {
  const { code, out } = await startSession();
  expect({ code, lines: out.length }).toEqual({ code: 0, lines: 1 });
  return JSON.parse(out[0]!);
}

/** What the hook hands on when it has nothing to say to the person. */
const silent = (additionalContext: string) => ({
  hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext },
});

const plainContext = async () => (await p.msg(p.repo, 'context')).out.join('\n');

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

describe('what the session says', () => {
  it('names the commit, the home and each document, to the person and in the context', async () => {
    addParked();
    on('2027-02-01');
    const context = await plainContext();

    const { systemMessage, hookSpecificOutput } = await hooked();

    const commit = p.git(p.home, 'log', '-1', '--format=%h');
    expect(systemMessage.split('\n')).toEqual([
      expect.stringContaining(`${commit} of the home ${p.home}`),
      'prompt 01 — Clean up',
      'prompt 02 — Tidy up',
      'exploration 01 — A spike',
      expect.stringMatching(new RegExp(`git -C ${p.home} revert ${commit}$`)),
    ]);
    expect(hookSpecificOutput.additionalContext).toBe(
      `${context}\n\n## Deleted at the start of this session\n\n${systemMessage}`,
    );
  });

  it('gives a command that brings every document back', async () => {
    addParked();
    on('2027-02-01');
    const { systemMessage } = await hooked();

    execFileSync('sh', ['-c', systemMessage.slice(systemMessage.indexOf('git -C '))]);

    expect([OLD, OTHER, SPIKE].filter(isThere)).toEqual([OLD, OTHER, SPIKE]);
  });

  it('names the commit alone when git prints the signature of each commit it shows', async () => {
    addParked();
    // Stands in for gpg: it signs anything, and says something when it is asked to check. It reads
    // what git hands it first: git fails to sign when it cannot write all of that.
    const gpg = join(p.root, 'gpg');
    const signs = 'echo "[GNUPG:] SIG_CREATED " >&2; echo "-----BEGIN PGP SIGNATURE-----"';
    const script = `#!/bin/sh\ncat >/dev/null\ncase "$*" in *--verify*) echo checked >&2;; *) ${signs};; esac\n`;
    writeFileSync(gpg, script, { mode: 0o755 });
    p.git(p.home, 'config', 'gpg.program', gpg);
    p.git(p.home, 'config', 'commit.gpgSign', 'true');
    p.git(p.home, 'config', 'log.showSignature', 'true');
    on('2027-02-01');

    const { systemMessage } = await hooked();

    const commit = p.git(p.home, 'rev-parse', '--short', 'HEAD');
    expect(systemMessage.split('\n').at(-1)).toMatch(new RegExp(` revert ${commit}$`));
  });

  it('is nothing when nothing is due, also in a home that names no committer', async () => {
    addParked();
    p.edit('../home.yml', /^ {2}name: .*\n/m, '');
    const context = await plainContext();

    expect(await hooked()).toEqual(silent(context));
  });

  it('can be followed by the command of README.md, which brings back one document', async () => {
    const readme = readFileSync(join(__dirname, '../../README.md'), 'utf8');
    const [command = ''] = /git -C <home> [^`]*<path>/.exec(readme) ?? [];
    addParked();
    on('2027-02-01');
    await startSession();

    const filled = command
      .replace('<home>', p.home)
      .replace('<commit>', p.git(p.home, 'log', '-1', '--format=%h'))
      .replace('<path>', `shop/${OLD}`);
    execFileSync('sh', ['-c', filled]);

    expect([OLD, OTHER, SPIKE].filter(isThere)).toEqual([OLD]);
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
  ])('is not made when %s, the session says so, and all is as it was', async (_, arrange) => {
    addParked();
    arrange();
    on('2027-02-01');
    const before = p.snapshot();
    const status = p.git(p.home, 'status', '--porcelain');
    const context = await plainContext();

    const { systemMessage, ...output } = await hooked();

    chmodSync(join(p.project, 'docs/explorations'), 0o755);
    expect(p.snapshot()).toEqual(before);
    expect(p.git(p.home, 'status', '--porcelain')).toBe(status);
    expect(systemMessage).toMatch(
      /^msg could not delete what stayed parked too long: (?!error).+$/,
    );
    expect(output).toEqual(silent(`${context}\n\n${systemMessage}`));
  });

  it.each([
    [
      'has removed the same and commits it next',
      `[ "$2" = -v ] && { "$real" "$@"; exec rm shop/${OLD} shop/${OTHER} shop/${SPIKE}; }`,
    ],
    [
      'commits the same as this one is about to',
      '[ "$1" = commit ] && "$real" commit --quiet --message theirs',
    ],
  ])('is not made when another session %s, and nothing is said', async (_, theirs) => {
    addParked();
    meanwhile(theirs);

    on('2027-02-01');
    const output = await hooked();

    expect(output).toEqual(silent(await plainContext()));
    expect(p.commits().filter((line) => line.includes('docs: delete'))).toEqual([]);
    expect([OLD, OTHER, SPIKE].filter(isThere)).toEqual([]);
    expect(p.git(p.home, 'diff', '--cached', '--name-only')).toBe('');
  });

  it('holds what this session deleted when another one deletes the rest, as the message does', async () => {
    addParked();
    meanwhile(`[ "$2" = -v ] && { "$real" "$@"; exec rm shop/${OTHER} shop/${SPIKE}; }`);

    on('2027-02-01');
    const { systemMessage } = await hooked();

    expect(systemMessage.split('\n').slice(1, -1)).toEqual(['prompt 01 — Clean up']);
    expect(p.git(p.home, 'show', '--name-status', '--format=%b', 'HEAD').split('\n')).toEqual([
      'prompt 01 — Clean up, parked since 2027-01-01',
      '',
      '',
      `D\tshop/${OLD}`,
    ]);
    expect([OLD, OTHER, SPIKE].filter(isThere)).toEqual([]);
  });

  it('is made when a document goes away while the folder is read', async () => {
    addParked();
    // Its name is in the folder, and there is nothing to read.
    symlinkSync('gone', join(p.project, 'docs/prompts/03-gone.md'));

    on('2027-02-01');
    await startSession();

    expect([OLD, OTHER, SPIKE].filter(isThere)).toEqual([]);
  });

  /** Has another session do something when msg runs git: `$1` and on are its arguments, `$real` is git. */
  function meanwhile(theirs: string): void {
    const real = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
    const bin = join(p.root, 'bin');
    mkdirSync(bin);
    const script = `#!/bin/sh\nreal='${real}'\n${theirs}\nexec "$real" "$@"\n`;
    writeFileSync(join(bin, 'git'), script, { mode: 0o755 });
    vi.stubEnv('PATH', `${bin}${delimiter}${process.env.PATH}`);
  }
});

describe('a roadmap item', () => {
  const ITEM = '03-share-a-list';
  /** An item with no state and no task. */
  const BARE = '02-export';
  const LAST_ITEM = '12-last';
  const folder = (slug: string) => `docs/roadmap/${slug}`;
  const tasks = (slug: string) => `docs/tasks/${slug}`;
  const TASK = `${tasks(ITEM)}/01-store.md`;
  /** What is there of the items that the tests park. */
  const left = () => [folder(BARE), folder(ITEM), tasks(ITEM)].filter(isThere);

  beforeEach(() => writeItem(LAST_ITEM, 'not-started'));

  function writeItem(slug: string, status: string, deps = '—'): void {
    const [number, ...words] = slug.split('-');
    const header = `**Kind:** feature · **Depends on:** ${deps} · **Status:** ${status}`;
    const text = `# ${number} — To ${words.join(' ')}\n\n${header}\n\n## Problem\n\nWhy.\n`;
    p.write(`${folder(slug)}/README.md`, text);
  }

  /** Two items, parked in the commit that adds them. One has a state, a task and a link to a folder. */
  function addItems(): void {
    on('2027-01-01');
    writeItem(BARE, 'parked');
    writeItem(ITEM, 'parked');
    writeState(join(p.project, folder(ITEM)), newState('03', 'feature', '2026-12-01'));
    symlinkSync('../../prompts', join(p.project, folder(ITEM), 'prompts'));
    const header = '**Tier:** standard · **Kind:** code · **Depends on:** —';
    p.write(TASK, `# 01 — Store\n\n${header}\n\n## Acceptance criteria\n\n- [ ] It is stored.\n`);
    commit();
  }

  it('is deleted with its tasks when it was parked more than 90 days ago, and no day earlier', async () => {
    addItems();

    on('2027-04-01');
    await startSession();
    expect(left()).toEqual([folder(BARE), folder(ITEM), tasks(ITEM)]);

    on('2027-04-02');
    await startSession();
    expect(left()).toEqual([]);
  });

  it('counts from the last time it was parked, whatever changed in it since', async () => {
    addItems();
    for (const [day, status] of [
      ['2027-01-10', 'not-started'],
      ['2027-01-20', 'parked'],
    ] as const) {
      on(day);
      writeItem(ITEM, status);
      commit();
    }
    on('2027-03-01');
    p.edit(`${folder(ITEM)}/README.md`, 'Why.', 'Because.');
    p.edit(TASK, 'stored', 'kept');
    commit();

    on('2027-04-20');
    await startSession();
    expect(left()).toEqual([folder(ITEM), tasks(ITEM)]);

    on('2027-04-21');
    await startSession();
    expect(left()).toEqual([]);
  });

  it('is listed as deleted and no more as open, and the command brings it back for 90 days', async () => {
    addItems();
    expect(await plainContext()).toContain('\n- 03 — To share a list: ');
    on('2027-04-02');

    const { systemMessage, hookSpecificOutput } = await hooked();

    const lines = ['item 02 — To export', 'item 03 — To share a list'];
    expect(systemMessage.split('\n').slice(1, -1)).toEqual(lines);
    expect(hookSpecificOutput.additionalContext).toContain(lines.join('\n'));
    expect(hookSpecificOutput.additionalContext).not.toContain('\n- 03 — ');

    execFileSync('sh', ['-c', systemMessage.slice(systemMessage.indexOf('git -C '))]);
    for (const day of ['2027-04-02', '2027-07-01']) {
      on(day);
      await startSession();
      expect(left(), day).toEqual([folder(BARE), folder(ITEM), tasks(ITEM)]);
    }
    on('2027-07-02');
    await startSession();
    expect(left()).toEqual([]);
  });

  it.each([
    ['a file of its folder is changed', () => p.edit(`${folder(ITEM)}/README.md`, 'Why.', 'Mine.')],
    [
      'a file of its task folder is staged',
      () => {
        p.edit(TASK, 'stored', 'kept');
        p.git(p.home, 'add', '--all');
      },
    ],
    ['a file of its task folder is untracked', () => p.write(`${tasks(ITEM)}/notes.txt`, 'Mine.')],
    [
      'a file of its folder is ignored',
      () => {
        p.write('.gitignore', '*.log\n');
        commit();
        p.write(`${folder(ITEM)}/notes.log`, 'Mine.');
      },
    ],
    [
      'it is parked in no commit, which git was told not to report',
      () => {
        const doc = `${folder(ITEM)}/README.md`;
        p.edit(doc, 'parked', 'not-started');
        commit();
        p.git(p.project, 'update-index', '--skip-worktree', doc);
        p.edit(doc, 'not-started', 'parked');
      },
    ],
    [
      'a criterion of a task is ticked',
      () => {
        p.edit(TASK, '[ ]', '[x]');
        commit();
      },
    ],
    [
      'its state holds a task as accepted',
      () => {
        const accepted = { '01': { status: 'accepted', attempts: [] } } as const;
        const build = { branch: 'feat/03', base: '', started: '2026-12-02', tasks: accepted };
        const state = newState('03', 'feature', '2026-12-01');
        writeState(join(p.project, folder(ITEM)), { ...state, build });
        commit();
      },
    ],
    ['an item that is done depends on it', () => writeItem('05-done', 'done', '01, 03')],
  ])('is kept when %s, and the others go', async (_, arrange) => {
    addItems();
    arrange();

    on('2028-01-01');
    await startSession();

    expect(left()).toEqual([folder(ITEM), tasks(ITEM)]);
  });

  it('goes one session after the item that depends on it', async () => {
    addItems();
    writeItem(ITEM, 'parked', '02');
    commit();
    on('2027-04-02');

    await startSession();
    expect(left()).toEqual([folder(BARE)]);

    await startSession();
    expect(left()).toEqual([]);
  });

  it('is kept while it has the highest number', async () => {
    on('2027-01-01');
    writeItem(LAST_ITEM, 'parked');
    commit();
    on('2028-01-01');

    await startSession();
    expect(isThere(folder(LAST_ITEM))).toBe(true);

    writeItem('13-new', 'done');
    await startSession();
    expect(isThere(folder(LAST_ITEM))).toBe(false);
  });

  it('goes in one commit with the prompts, with its old table file and no other', async () => {
    addItems();
    p.write(OLD, prompt('Clean up', 'parked'));
    const tables = ['docs/roadmap/README.md', 'docs/tasks/README.md'];
    for (const path of [...tables, `${tasks(ITEM)}/README.md`]) p.write(path, `${path}\n`);
    commit();
    const check = await p.msg(p.repo, 'check');

    on('2027-04-02');
    await startSession();

    const show = p.git(p.home, 'show', '--name-status', '--no-renames', '--format=%b', 'HEAD');
    expect(show.split('\n').filter(Boolean)).toEqual([
      'prompt 01 — Clean up, parked since 2027-01-01',
      'item 02 — To export, parked since 2027-01-01',
      'item 03 — To share a list, parked since 2027-01-01',
      `D\tshop/${OLD}`,
      `D\tshop/${folder(BARE)}/README.md`,
      `D\tshop/${folder(ITEM)}/README.md`,
      `D\tshop/${folder(ITEM)}/prompts`,
      `D\tshop/${folder(ITEM)}/state.json`,
      `D\tshop/${TASK}`,
      `D\tshop/${tasks(ITEM)}/README.md`,
    ]);
    expect(tables.map((path) => p.read(path))).toEqual(tables.map((path) => `${path}\n`));
    expect(p.git(p.home, 'status', '--porcelain')).toBe('');
    expect(await p.msg(p.repo, 'check')).toEqual(check);
  });

  it.each([
    ['lists its files', 'lstatSync', 1, '2027-04-02'],
    ['checks that it can read the roadmap', 'readFileSync', 2, '2027-04-02'],
    ['reads the open work', 'readFileSync', 1, '2027-01-02'],
  ])(
    'is gone, and nothing is said, when another session deletes it while this one %s',
    async (_, call, nth, day) => {
      addItems();
      let uses = 0;
      files.onUse = (used, path) => {
        if (used !== call || path !== join(p.project, TASK) || (uses += 1) !== nth) return;
        for (const root of left()) rmSync(join(p.project, root), { recursive: true });
        commit();
      };

      on(day);
      const output = await hooked();

      expect(left()).toEqual([]);
      expect(output).toEqual(silent(await plainContext()));
    },
  );

  it('stays, and nothing is said, when a task is ticked and msg cannot read another one', async () => {
    addItems();
    p.edit(TASK, '[ ]', '[x]');
    p.write(`${tasks(ITEM)}/02-notes.md`, 'No title.\n');
    writeItem(BARE, 'not-started');
    commit();

    on('2028-01-01');
    const { systemMessage } = await hooked();

    expect(systemMessage).toBeUndefined();
    expect(isThere(TASK)).toBe(true);
  });

  it.each([
    [
      'git refuses the commit',
      () => {
        p.git(p.home, 'config', 'commit.gpgSign', 'true');
        p.git(p.home, 'config', 'gpg.program', 'false');
      },
      /: .*could not commit/,
    ],
    [
      'a document of the roadmap cannot be read, and so does a prompt',
      () => {
        addParked();
        p.write(`${folder(LAST_ITEM)}/README.md`, 'No title.\n');
      },
      /: 12-last: /,
    ],
  ])('stays when %s, and the session says why', async (_, arrange, why) => {
    addItems();
    arrange();
    on('2027-04-02');
    const before = p.snapshot();
    const status = p.git(p.home, 'status', '--porcelain');

    const { systemMessage } = await hooked();

    expect(p.snapshot()).toEqual(before);
    expect(p.git(p.home, 'status', '--porcelain')).toBe(status);
    expect(systemMessage).toMatch(/^msg could not delete what stayed parked too long: .+$/);
    expect(systemMessage).toMatch(why);
  });
});
