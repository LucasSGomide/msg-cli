import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { confirm, select, text } from '@clack/prompts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { run } from '../../src/cli';
import { mustGit } from '../../src/core/git';

vi.mock('@clack/prompts', async (original) => ({
  ...(await original<typeof import('@clack/prompts')>()),
  confirm: vi.fn(),
  select: vi.fn(),
  text: vi.fn(),
}));

let root: string;
let work: string;
let path: string;
/** Each question asked, with the answer it offered first. */
let asked: [string, unknown][];
/** The values each choice offered. */
let offered: Record<string, unknown[]>;
let answers: Record<string, unknown>;

const NAME = 'Name of the project?';
const START = 'How do you want to start?';
const PARTS = 'What is the project?';
const SIGN_IN = 'Does it have sign-in?';
const DATABASE = 'Which database?';
const REGION = 'Which AWS region?';
const STAGES = 'Which stages?';

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'msg-new-ask-')));
  work = join(root, 'homes', 'work');
  path = join(root, 'My_App.js');
  vi.stubEnv('HOME', join(root, 'user'));
  vi.stubEnv('MSG_HOMES', join(root, 'homes'));
  vi.stubEnv('GIT_CONFIG_GLOBAL', join(root, 'gitconfig'));
  vi.stubEnv('GIT_CONFIG_NOSYSTEM', '1');
  mkdirSync(work, { recursive: true });
  mustGit(work, ['init', '--quiet']);
  writeFileSync(join(work, 'home.yml'), 'git:\n  name: Ada\n  email: ada@work.example\n');
  vi.spyOn(process, 'cwd').mockReturnValue(work);
  vi.spyOn(process.stdout, 'write').mockReturnValue(true);
  vi.spyOn(process.stderr, 'write').mockReturnValue(true);
  for (const stream of [process.stdin, process.stdout]) {
    Object.defineProperty(stream, 'isTTY', { value: true, configurable: true, writable: true });
  }
  asked = [];
  offered = {};
  answers = {};
  for (const prompt of [select, confirm, text]) {
    vi.mocked(prompt).mockImplementation(async (options) => {
      const {
        message,
        initialValue,
        options: values,
      } = options as {
        message: string;
        initialValue: unknown;
        options?: { value: unknown }[];
      };
      asked.push([message, initialValue]);
      if (values) offered[message] = values.map(({ value }) => value);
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

const ALL: [string, unknown][] = [
  [NAME, 'my-app-js'],
  [START, 'opinionated'],
  [PARTS, 'both'],
  [SIGN_IN, true],
  [DATABASE, 'neon'],
  [REGION, 'us-east-1'],
  [STAGES, 'dev, production'],
];
const without = (...questions: string[]) => ALL.filter(([message]) => !questions.includes(message));

/** The `project` block of a manifest: its lines, up to the blank line that ends it. */
const project = (name: string) =>
  readFileSync(join(work, name, 'project.yml'), 'utf8')
    .split('\nproject:\n')[1]!
    .split('\n\n')[0];

describe('msg new on a terminal', () => {
  it.each([
    { title: 'no flag', args: [], given: {}, questions: ALL },
    { title: '-y', args: ['-y'], given: {}, questions: [] },
    {
      title: 'every flag',
      args: [
        ...['--name', 'shop', '--start', 'opinionated', '--parts', 'both', '--auth'],
        ...['--database', 'none', '--region', 'eu-west-1', '--stages', 'dev'],
      ],
      given: {},
      questions: [],
    },
    { title: '--name', args: ['--name', 'shop'], given: {}, questions: without(NAME) },
    {
      title: '--start empty',
      args: ['--start', 'empty'],
      given: {},
      questions: without(START, REGION, STAGES),
    },
    {
      title: '--parts web',
      args: ['--parts', 'web'],
      given: {},
      questions: without(PARTS, DATABASE),
    },
    { title: '--no-auth', args: ['--no-auth'], given: {}, questions: without(SIGN_IN) },
    {
      title: '--database dynamodb',
      args: ['--database', 'dynamodb'],
      given: {},
      questions: without(DATABASE),
    },
    {
      title: '--region, which only an opinionated start has',
      args: ['--region', 'eu-west-1'],
      given: {},
      questions: without(START, REGION),
    },
    {
      title: '--stages, which only an opinionated start has',
      args: ['--stages', 'dev'],
      given: {},
      questions: without(START, STAGES),
    },
    {
      title: 'an empty start, answered',
      args: [],
      given: { [START]: 'empty' },
      questions: without(REGION, STAGES),
    },
    {
      title: 'a web project, answered',
      args: [],
      given: { [PARTS]: 'web' },
      questions: without(DATABASE),
    },
  ])('asks what is left open with $title', async ({ args, given, questions }) => {
    answers = given;

    expect(await run(['new', path, ...args])).toBe(0);

    expect(asked).toEqual(questions);
  });

  it('asks nothing outside a terminal', async () => {
    process.stdin.isTTY = false;

    expect(await run(['new', path])).toBe(0);

    expect(asked).toEqual([]);
  });

  it('starts the project the answers describe', async () => {
    answers = {
      [NAME]: 'shop',
      [PARTS]: 'api',
      [SIGN_IN]: false,
      [DATABASE]: 'dynamodb',
      [REGION]: 'eu-west-1',
      [STAGES]: 'dev, staging',
    };

    expect(await run(['new', path])).toBe(0);

    expect(project('shop')).toBe(
      [
        '  start: opinionated',
        '  parts: api',
        '  auth: no',
        '  database: dynamodb',
        '  region: eu-west-1',
        '  stages: dev, staging',
      ].join('\n'),
    );
  });

  it('offers no web project when --database names one, since a web app has none', async () => {
    expect(await run(['new', path, '--database', 'neon'])).toBe(0);

    expect(offered[PARTS]).toEqual(['api', 'both']);
    expect(offered[DATABASE]).toBeUndefined();
  });

  it('returns 2 for a region that is none, and writes nothing', async () => {
    answers = { [REGION]: 'somewhere warm' };

    expect(await run(['new', path])).toBe(2);

    expect(() => readFileSync(join(work, 'my-app-js', 'project.yml'))).toThrow();
    expect(() => readFileSync(path)).toThrow(/ENOENT/);
  });
});
