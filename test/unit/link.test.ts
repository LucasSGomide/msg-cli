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

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'msg-link-ask-'));
  work = join(root, 'homes', 'work');
  repo = join(root, 'My_App.js');
  vi.stubEnv('HOME', join(root, 'user'));
  vi.stubEnv('MSG_HOMES', join(root, 'homes'));
  vi.stubEnv('GIT_CONFIG_GLOBAL', join(root, 'gitconfig'));
  vi.stubEnv('GIT_CONFIG_NOSYSTEM', '1');
  writeFileSync(join(root, 'gitconfig'), '[user]\n\tname = Ada\n\temail = ada@work.example\n');
  for (const dir of [work, repo]) {
    mkdirSync(dir, { recursive: true });
    mustGit(dir, ['init', '--quiet']);
  }
  mustGit(repo, ['commit', '--quiet', '--allow-empty', '--message', 'first']);
  writeFileSync(join(work, 'home.yml'), 'git:\n  name: Ada\n  email: ada@work.example\n');
  vi.spyOn(process, 'cwd').mockReturnValue(work);
  vi.spyOn(process.stdout, 'write').mockReturnValue(true);
  for (const stream of [process.stdin, process.stdout]) {
    Object.defineProperty(stream, 'isTTY', { value: true, configurable: true, writable: true });
  }
  vi.mocked(text).mockResolvedValue('asked');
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

describe('msg link on a terminal', () => {
  it.each([
    { args: [], defaults: ['my-app-js'], name: 'asked' },
    { args: ['--name', 'flag'], defaults: [], name: 'flag' },
    { args: ['-y'], defaults: [], name: 'my-app-js' },
  ])(
    'with $args names the project $name, and asks nothing else',
    async ({ args, defaults, name }) => {
      expect(await run(['link', repo, ...args])).toBe(0);

      expect(vi.mocked(text).mock.calls.map(([{ initialValue }]) => initialValue)).toEqual(
        defaults,
      );
      expect(vi.mocked(select)).not.toHaveBeenCalled();
      expect(vi.mocked(confirm)).not.toHaveBeenCalled();
      expect(Object.keys(readLocal(work)?.projects ?? {})).toEqual([name]);
    },
  );

  it('asks nothing outside a terminal', async () => {
    process.stdin.isTTY = false;

    expect(await run(['link', repo])).toBe(0);

    expect(vi.mocked(text)).not.toHaveBeenCalled();
    expect(Object.keys(readLocal(work)?.projects ?? {})).toEqual(['my-app-js']);
  });
});
