import { execFileSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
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
