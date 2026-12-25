import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { select, text } from '@clack/prompts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { run } from '../../src/cli';
import { readHome } from '../../src/core/homes';

vi.mock('@clack/prompts', async (original) => ({
  ...(await original<typeof import('@clack/prompts')>()),
  select: vi.fn(),
  text: vi.fn(),
}));

const NAME = 'Name of the home?';
const GIT_NAME = 'Git name to commit with?';
const GIT_EMAIL = 'Git email to commit with?';
const ANSWERS: Record<string, string> = {
  [NAME]: 'work',
  [GIT_NAME]: 'Asked',
  [GIT_EMAIL]: 'asked@work.example',
};

let root: string;
let work: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'msg-init-ask-'));
  work = join(root, 'homes', 'work');
  vi.stubEnv('HOME', join(root, 'user'));
  vi.stubEnv('MSG_HOMES', join(root, 'homes'));
  vi.stubEnv('GIT_CONFIG_GLOBAL', join(root, 'gitconfig'));
  vi.stubEnv('GIT_CONFIG_NOSYSTEM', '1');
  writeFileSync(join(root, 'gitconfig'), '[user]\n\tname = Ada\n\temail = ada@me.example\n');
  vi.spyOn(process, 'cwd').mockReturnValue(root);
  vi.spyOn(process.stdout, 'write').mockReturnValue(true);
  for (const stream of [process.stdin, process.stdout]) {
    Object.defineProperty(stream, 'isTTY', { value: true, configurable: true, writable: true });
  }
  vi.mocked(text).mockImplementation(async ({ message }) => ANSWERS[message] ?? '');
  vi.mocked(select).mockResolvedValue('none');
});

afterEach(() => {
  for (const stream of [process.stdin, process.stdout]) {
    Object.defineProperty(stream, 'isTTY', { value: false, configurable: true, writable: true });
  }
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.mocked(select).mockReset();
  vi.mocked(text).mockReset();
  rmSync(root, { recursive: true, force: true });
});

function asked() {
  return vi.mocked(text).mock.calls.map(([{ message, initialValue }]) => [message, initialValue]);
}

describe('msg init on a terminal', () => {
  it.each([
    {
      args: [],
      questions: [
        [NAME, undefined],
        [GIT_NAME, 'Ada'],
        [GIT_EMAIL, 'ada@me.example'],
      ],
      identity: { gitName: 'Asked', gitEmail: 'asked@work.example' },
    },
    {
      args: ['work', '--git-name', 'Flag'],
      questions: [[GIT_EMAIL, 'ada@me.example']],
      identity: { gitName: 'Flag', gitEmail: 'asked@work.example' },
    },
    {
      args: ['work', '-y'],
      questions: [],
      identity: { gitName: 'Ada', gitEmail: 'ada@me.example' },
    },
  ])('asks what $args leaves open', async ({ args, questions, identity }) => {
    expect(await run(['init', ...args])).toBe(0);

    expect(asked()).toEqual(questions);
    expect(readHome(work)).toMatchObject(identity);
  });

  it('asks nothing when it adopts a home', async () => {
    mkdirSync(work, { recursive: true });
    writeFileSync(join(work, 'home.yml'), 'git:\n  name: Ada\n  email: ada@work.example\n');

    expect(await run(['init', 'work'])).toBe(0);

    expect(asked()).toEqual([]);
    expect(select).not.toHaveBeenCalled();
  });

  it.each([
    { args: [], questions: [['none', 'zeta', 'alpha']], sshHost: 'alpha' },
    { args: ['--ssh-host', 'zeta'], questions: [], sshHost: 'zeta' },
    { args: ['-y'], questions: [], sshHost: undefined },
  ])('asks for the SSH alias when $args leaves it open', async ({ args, questions, sshHost }) => {
    mkdirSync(join(root, 'user', '.ssh'), { recursive: true });
    writeFileSync(
      join(root, 'user', '.ssh', 'config'),
      'Host zeta\n  HostName z.example\nHost alpha\n  HostName a.example\n',
    );
    vi.mocked(select).mockResolvedValue('alpha');

    expect(await run(['init', 'work', ...args])).toBe(0);

    expect(
      vi.mocked(select).mock.calls.map(([{ options }]) => options.map(({ value }) => value)),
    ).toEqual(questions);
    expect(readHome(work).sshHost).toBe(sshHost);
  });
});
