import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { confirm, select, text } from '@clack/prompts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { run } from '../../src/cli';
import { mustGit } from '../../src/core/git';
import { readLocal } from '../../src/core/projects';

vi.mock('@clack/prompts', async (original) => ({
  ...(await original<typeof import('@clack/prompts')>()),
  confirm: vi.fn(),
  select: vi.fn(),
  text: vi.fn(),
}));

let root: string;
let work: string;
let repo: string;
/** Each choice asked, with the answer it had selected. */
let choices: [string, unknown][];
let answers: Record<string, unknown>;

const KIND = 'Is this repository new or existing?';
const SHAPE = 'What shape is this project?';
const AUTH = 'Does this project need auth?';
const SEED = 'Seed the rule docs with the opinionated defaults?';

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'msg-add-repo-ask-'));
  work = join(root, 'homes', 'work');
  repo = join(root, 'My_App.js');
  vi.stubEnv('HOME', join(root, 'user'));
  vi.stubEnv('MSG_HOMES', join(root, 'homes'));
  vi.stubEnv('GIT_CONFIG_GLOBAL', join(root, 'gitconfig'));
  vi.stubEnv('GIT_CONFIG_NOSYSTEM', '1');
  writeFileSync(join(root, 'gitconfig'), '[user]\n\temail = ada@work.example\n');
  for (const dir of [work, repo]) {
    mkdirSync(dir, { recursive: true });
    mustGit(dir, ['init', '--quiet']);
  }
  writeFileSync(join(work, 'home.yml'), 'git:\n  name: Ada\n  email: ada@work.example\n');
  vi.spyOn(process, 'cwd').mockReturnValue(work);
  vi.spyOn(process.stdout, 'write').mockReturnValue(true);
  for (const stream of [process.stdin, process.stdout]) {
    Object.defineProperty(stream, 'isTTY', { value: true, configurable: true, writable: true });
  }
  vi.mocked(text).mockResolvedValue('asked');
  choices = [];
  answers = {};
  for (const prompt of [select, confirm]) {
    vi.mocked(prompt).mockImplementation(async (options) => {
      const { message, initialValue } = options as { message: string; initialValue: unknown };
      choices.push([message, initialValue]);
      return (answers[message] ?? initialValue) as never;
    });
  }
});

afterEach(() => {
  for (const stream of [process.stdin, process.stdout]) {
    Object.defineProperty(stream, 'isTTY', { value: false, configurable: true, writable: true });
  }
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.mocked(confirm).mockReset();
  vi.mocked(select).mockReset();
  vi.mocked(text).mockReset();
  rmSync(root, { recursive: true, force: true });
});

describe('msg add-repo on a terminal', () => {
  it.each([
    { args: [], defaults: ['my-app-js'], name: 'asked' },
    { args: ['--name', 'flag'], defaults: [], name: 'flag' },
    { args: ['-y'], defaults: [], name: 'my-app-js' },
  ])('with $args names the project $name', async ({ args, defaults, name }) => {
    expect(await run(['add-repo', repo, ...args])).toBe(0);

    expect(vi.mocked(text).mock.calls.map(([{ initialValue }]) => initialValue)).toEqual(defaults);
    expect(Object.keys(readLocal(work)?.projects ?? {})).toEqual([name]);
  });

  function commit(): void {
    const identity = ['-c', 'user.name=Ada', '-c', 'user.email=ada@work.example'];
    mustGit(repo, [...identity, 'commit', '--quiet', '--allow-empty', '--message', 'first']);
  }

  it.each([
    {
      title: 'a repository with no commit',
      committed: false,
      args: [],
      given: {},
      questions: [
        [KIND, 'new'],
        [SHAPE, 'api'],
        [AUTH, true],
        [SEED, false],
      ],
    },
    {
      title: 'a repository with a commit, answered as new and docs only',
      committed: true,
      args: [],
      given: { [KIND]: 'new', [SHAPE]: 'docs-only' },
      questions: [
        [KIND, 'existing'],
        [SHAPE, 'api'],
        [SEED, false],
      ],
    },
    {
      title: 'every flag',
      committed: false,
      args: ['--new', '--shape', 'web', '--no-auth', '--seed'],
      given: {},
      questions: [],
    },
  ])('asks what is left open for $title', async ({ committed, args, given, questions }) => {
    writeFileSync(join(repo, 'package.json'), '{"dependencies":{"express":"5"}}');
    if (committed) commit();
    answers = given;

    expect(await run(['add-repo', repo, ...args])).toBe(0);

    expect(choices).toEqual(questions);
  });

  it('asks nothing about shape, auth or seeding for an existing repository', async () => {
    commit();

    expect(await run(['add-repo', repo])).toBe(0);

    expect(choices).toEqual([[KIND, 'existing']]);
  });
});
