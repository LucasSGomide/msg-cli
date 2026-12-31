import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { run } from '../../src/cli';
import { newState, writeState, type BuildTask } from '../../src/core/state';
import { readProjectTemplate } from '../../src/core/templates';

const EMAIL = 'ada@work.example';

let root: string;
let home: string;
let project: string;
let repo: string;

beforeEach(async () => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'msg-context-')));
  vi.stubEnv('HOME', join(root, 'user'));
  vi.stubEnv('MSG_HOMES', join(root, 'homes'));
  vi.stubEnv('GIT_CONFIG_GLOBAL', join(root, 'gitconfig'));
  vi.stubEnv('GIT_CONFIG_NOSYSTEM', '1');

  repo = join(root, 'code', 'shop');
  mkdirSync(join(repo, 'src'), { recursive: true });
  git(repo, 'init', '--quiet', '--initial-branch=trunk');
  git(repo, 'config', 'user.name', 'Ada');
  git(repo, 'config', 'user.email', EMAIL);
  git(repo, 'commit', '--quiet', '--allow-empty', '--message', 'first');

  home = join(root, 'homes', 'work');
  project = join(home, 'shop');
  await msg(root, 'init', 'work', '--git-name', 'Ada', '--git-email', EMAIL, '-y');
  await msg(home, 'link', repo, '-y');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

function git(cwd: string, ...args: string[]): void {
  execFileSync('git', args, { cwd });
}

async function msg(
  cwd: string,
  ...args: string[]
): Promise<{ code: number; out: string; err: string }> {
  let out = '';
  let err = '';
  vi.spyOn(process, 'cwd').mockReturnValue(cwd);
  vi.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
    out += String(chunk);
    return true;
  });
  vi.spyOn(process.stderr, 'write').mockImplementation((chunk) => {
    err += String(chunk);
    return true;
  });
  const code = await run(args);
  return { code, out, err };
}

function editManifest(from: string | RegExp, to: string): void {
  const manifest = join(project, 'project.yml');
  writeFileSync(manifest, readFileSync(manifest, 'utf8').replace(from, to));
}

describe('msg context', () => {
  it('names the project, where it, its home and its repository are, and the target branch', async () => {
    const result = await msg(repo, 'context');

    expect(result).toMatchObject({ code: 0, err: '' });
    expect(result.out.split('\n').slice(0, 7)).toEqual([
      '# msg project: shop',
      '',
      `- Project folder: ${project}`,
      `- Home: ${home}`,
      `- Code repository: ${repo}`,
      '- Target branch: trunk',
      '',
    ]);
  });

  it('names the GitHub account of the home, and how to run gh as it', async () => {
    await msg(root, 'init', 'work', '--gh-account', 'ada-work');

    for (const args of [[], ['--short']]) {
      const { out } = await msg(repo, 'context', ...args);
      expect(out).toContain(
        '- GitHub account: ada-work — run `msg gh pr` and `msg gh api`, which use it, not `gh`\n',
      );
    }
  });

  it('names no target branch for a manifest without one', async () => {
    editManifest(/^target: .*\n/m, '');

    const { out } = await msg(repo, 'context');

    expect(out).toContain(`- Code repository: ${repo}\n\n## Where things are\n`);
  });

  it('lists the manifest, the planning folders and each standards doc', async () => {
    const { out } = await msg(repo, 'context');

    expect(out).toContain(
      [
        '## Where things are',
        '',
        `- Manifest: ${project}/project.yml`,
        `- Roadmap items: ${project}/docs/roadmap`,
        `- Task breakdowns: ${project}/docs/tasks`,
        `- Prompts: ${project}/docs/prompts`,
        `- Standard, naming: ${project}/docs/naming.md`,
        `- Standard, architecture: ${project}/docs/architecture.md`,
        `- Standard, stack: ${project}/docs/stack.md`,
        `- Standard, design: ${project}/docs/design.md`,
        '',
        '## Commands',
      ].join('\n'),
    );
  });

  it('lists what a manifest written before the standards docs names', async () => {
    writeFileSync(
      join(project, 'project.yml'),
      [
        'structure:',
        '  roadmap: docs/roadmap/',
        '  tasks: docs/tasks/',
        '  explorations: docs/explorations/',
        '  ditched: docs/ditched/',
        '',
        'areas:',
        '  Back-end: docs/back-end.md',
        '  Naming: docs/naming.md',
        '',
        'requirementsFile: docs/requirements.md',
        '',
      ].join('\n'),
    );

    const { out } = await msg(repo, 'context');

    expect(out).toContain(
      [
        '## Where things are',
        '',
        `- Manifest: ${project}/project.yml`,
        `- Roadmap items: ${project}/docs/roadmap`,
        `- Task breakdowns: ${project}/docs/tasks`,
        `- Explorations: ${project}/docs/explorations`,
        `- Ditched ideas: ${project}/docs/ditched`,
        `- Requirements: ${project}/docs/requirements.md`,
        `- Prompts: ${project}/docs/prompts`,
        `- Rules for Back-end: ${project}/docs/back-end.md`,
        `- Rules for Naming: ${project}/docs/naming.md`,
        '',
        '## Commands',
      ].join('\n'),
    );
  });

  it('lists the explorations and the ditched ideas of a project that has the folder', async () => {
    mkdirSync(join(project, 'docs/explorations'));

    const { out } = await msg(repo, 'context');

    expect(out).toContain(`- Explorations: ${project}/docs/explorations\n`);
    expect(out).not.toContain('- Ditched ideas:');
  });

  it('lists a folder that project.yml names under structure', async () => {
    editManifest('roadmap: docs/roadmap/', 'roadmap: plan/items/');

    const { out } = await msg(repo, 'context');

    expect(out).toContain(`- Roadmap items: ${project}/plan/items\n`);
  });

  it('names each command that works on the project, after the paths', async () => {
    const { out } = await msg(repo, 'context', '--short');

    const commands = out.slice(out.indexOf('\n## Commands\n'));
    expect(out.indexOf('## Where things are')).toBeLessThan(out.indexOf('\n## Commands\n'));
    for (const command of [
      ...['next', 'done', 'status', 'build'],
      ...['item new', 'task new', 'sync', 'where', 'exploration new "<title>"'],
    ]) {
      expect(commands, command).toMatch(new RegExp(`^- \`msg ${command}[ \`]`, 'm'));
    }
  });

  it('lists msg check and msg sync, and names neither --check nor a table', async () => {
    const { out } = await msg(repo, 'context');

    expect(out).toMatch(/^- `msg check`/m);
    expect(out).toMatch(/^- `msg sync`/m);
    expect(out).not.toMatch(/--check|\btables?\b/i);
  });

  it('ends with the planning rules, after the commands, unless --short is given', async () => {
    const full = await msg(repo, 'context');
    const short = await msg(repo, 'context', '--short');

    expect(short.out.trimEnd().split('\n').at(-1)).toMatch(/^- `msg /);
    expect(full.out).toBe(`${short.out}\n${readProjectTemplate('session-context.md')}`);
  });

  it('lists each open item between the paths and the commands, with its step and what to run', async () => {
    await msg(repo, 'item', 'new', 'Share a list by link');
    await msg(repo, 'item', 'new', 'Store the link');

    const { out } = await msg(repo, 'context');

    expect(out.slice(out.indexOf('## Where things are'))).toContain(
      [
        '',
        '## Open work',
        '',
        '- 01 — Share a list by link: the step idea is due. Run /msg:idea 01.',
        '- 02 — Store the link: the step idea is due. Run /msg:idea 02.',
        '',
        '## Commands',
      ].join('\n'),
    );
  });

  it('lists an item in its build by the task it is at, and a stopped one with its reason', async () => {
    await msg(repo, 'item', 'new', 'Share a list by link');
    const slug = '01-share-a-list-by-link';
    mkdirSync(join(project, 'docs/tasks', slug), { recursive: true });
    writeFileSync(
      join(project, 'docs/tasks', slug, '01-store-the-link.md'),
      '# 01 — Store the link\n\n**Tier:** standard\n',
    );
    const done = { done: '2026-12-27T12:00:00.000Z' };
    const building = (task: BuildTask) =>
      writeState(join(project, 'docs/roadmap', slug), {
        ...newState('01', 'feature', done.done),
        steps: {
          idea: done,
          design: { ...done, none: 'it has no screen' },
          item: done,
          tasks: done,
          review: { ...done, summary: 'no gap' },
        },
        build: { branch: `feat/${slug}`, base: '', started: done.done, tasks: { '01': task } },
      });

    building({ status: 'implement', attempts: [{ n: 1, tier: 'standard' }] });

    expect((await msg(repo, 'context')).out).toContain(
      '\n- 01 — Share a list by link: build · task 01 of 01. Run /msg:build 01.\n',
    );

    const attempts = [1, 2, 3].map((n) => ({
      n,
      tier: 'standard' as const,
      outcome: 'no test' as const,
      detail: 'why',
    }));
    building({ status: 'failed', attempts });

    const { out } = await msg(repo, 'context');
    const line = out.split('\n').find((text) => text.startsWith('- 01 — '))!;
    expect(line).toContain('build · stopped at task 01 of 01');
    expect(line).toContain('/msg:build 01');
    const next = await msg(repo, 'next', '01', '--json');
    expect(line).toContain((JSON.parse(next.out) as { note: string }).note);
  });

  it('has no section about open work when no item is open, and none in the short form', async () => {
    expect((await msg(repo, 'context')).out).not.toContain('## Open work');

    await msg(repo, 'item', 'new', 'Share a list by link');

    expect((await msg(repo, 'context')).out).toContain('## Open work');
    expect((await msg(repo, 'context', '--short')).out).not.toContain('## Open work');
  });

  it('says that it cannot read the state of an item, and prints everything else', async () => {
    const before = await msg(repo, 'context');
    await msg(repo, 'item', 'new', 'Share a list by link');
    writeFileSync(join(project, 'docs/roadmap/01-share-a-list-by-link/state.json'), '{');

    const result = await msg(repo, 'context');

    expect(result).toMatchObject({ code: 0, err: '' });
    const [above, below] = before.out.split('## Commands');
    expect(result.out.startsWith(above!)).toBe(true);
    expect(result.out.endsWith(`## Commands${below}`)).toBe(true);
    const between = result.out.slice(above!.length, -`## Commands${below}`.length);
    expect(between.trimEnd().split('\n')).toEqual([
      '## Open work',
      '',
      expect.stringMatching(/^- .*state\.json/),
    ]);
  });

  it('stays under 10,000 characters', async () => {
    const { out } = await msg(repo, 'context');

    expect(out.match(/^- Standard, /gm)).toHaveLength(4);
    expect(out).toContain(readProjectTemplate('session-context.md'));
    expect(out.length).toBeLessThan(10_000);
  });

  it.each([
    [
      'in a linked worktree',
      () => {
        const worktree = join(root, 'code', 'shop-fix');
        git(repo, 'worktree', 'add', '--quiet', worktree);
        return { cwd: worktree, args: [] };
      },
    ],
    ['elsewhere with --root', () => ({ cwd: root, args: ['--root', join(repo, 'src')] })],
  ])('prints the same text %s', async (_, place) => {
    const expected = await msg(repo, 'context');
    expect(expected.code).toBe(0);
    expect(expected.out).toContain(`- Code repository: ${repo}\n`);
    const { cwd, args } = place();

    expect(await msg(cwd, 'context', ...args)).toEqual(expected);
  });

  it.each([
    ['the recorded path', () => {}, () => repo],
    [
      'that none is recorded',
      () => writeFileSync(join(home, '.msg-local.json'), '{}'),
      () => 'not recorded on this machine',
    ],
  ])('says %s for the code repository inside the project folder', async (_, arrange, line) => {
    arrange();

    const result = await msg(join(project, 'docs'), 'context');

    expect(result.code).toBe(0);
    expect(result.out).toContain(`- Code repository: ${line()}\n`);
  });

  it('refuses a repository no home records', async () => {
    const other = join(root, 'code', 'other');
    mkdirSync(other);
    git(other, 'init', '--quiet');

    expect(await msg(other, 'context')).toEqual({
      code: 1,
      out: '',
      err: `error: ${other} is not registered in a home — cd into a home and run msg link ${other}\n`,
    });
  });
});

describe('msg context --hook', () => {
  it.each([
    ['SessionStart', []],
    ['SubagentStart', ['--short']],
  ])('hands %s the context as one line of JSON', async (event, args) => {
    const printed = await msg(repo, 'context', ...args);

    const result = await msg(repo, 'context', '--hook', event);

    expect(result).toMatchObject({ code: 0, err: '' });
    expect(result.out.indexOf('\n')).toBe(result.out.length - 1);
    expect(JSON.parse(result.out)).toEqual({
      hookSpecificOutput: {
        hookEventName: event,
        additionalContext: printed.out.replace(/\n$/, ''),
      },
    });
  });

  it.each([
    ['in no git repository', () => {}],
    ['in a repository no home records', (folder: string) => git(folder, 'init', '--quiet')],
  ])('says nothing %s', async (_, arrange) => {
    const folder = join(root, 'code', 'other');
    mkdirSync(folder);
    arrange(folder);

    expect(await msg(folder, 'context', '--hook', 'SessionStart')).toEqual({
      code: 0,
      out: '',
      err: '',
    });
  });

  it('hands on the error for a repository registered in two homes', async () => {
    await msg(root, 'init', 'play', '--git-name', 'Ada', '--git-email', EMAIL, '-y');
    writeFileSync(
      join(root, 'homes', 'play', '.msg-local.json'),
      readFileSync(join(home, '.msg-local.json'), 'utf8'),
    );
    const where = await msg(repo, 'where');
    expect(where.err).toMatch(/^error: .* two homes.*\n$/);

    const result = await msg(repo, 'context', '--hook', 'SessionStart');

    expect(result).toMatchObject({ code: 0, err: '' });
    expect(JSON.parse(result.out).hookSpecificOutput.additionalContext).toBe(where.err.trimEnd());
  });

  it('hands on an error that is not a refusal', async () => {
    vi.stubEnv('MSG_HOMES', join(root, 'gitconfig'));
    writeFileSync(join(root, 'gitconfig'), '');

    const result = await msg(repo, 'context', '--hook', 'SessionStart');

    expect(result).toMatchObject({ code: 0, err: '' });
    expect(JSON.parse(result.out).hookSpecificOutput.additionalContext).toMatch(/^error: ENOTDIR/);
  });

  it('refuses an event it does not know', async () => {
    expect(await msg(repo, 'context', '--hook', 'Stop')).toEqual({
      code: 2,
      out: '',
      err: expect.stringMatching(/^error: .*\n$/),
    });
  });
});
