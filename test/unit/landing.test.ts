import { execFileSync } from 'node:child_process';
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { cleanupSubject, landingOf } from '../../src/core/landing';
import { newState, type BuildTask, type ItemState } from '../../src/core/state';

const NOW = '2026-12-27T12:00:00.000Z';
const CLEANUP = cleanupSubject('01');

let repo: string;

beforeEach(() => {
  repo = realpathSync(mkdtempSync(join(tmpdir(), 'msg-landing-')));
  vi.stubEnv('HOME', join(repo, 'user'));
  vi.stubEnv('MSG_HOMES', join(repo, 'homes'));
  vi.stubEnv('GIT_CONFIG_GLOBAL', join(repo, 'gitconfig'));
  vi.stubEnv('GIT_CONFIG_NOSYSTEM', '1');
  writeFileSync(join(repo, 'gitconfig'), '[user]\n\tname = Ada\n\temail = ada@work.example\n');
  git('init', '--quiet', '--initial-branch', 'main');
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(repo, { recursive: true, force: true });
});

const git = (...args: string[]) =>
  execFileSync('git', args, { cwd: repo, encoding: 'utf8' }).trim();

/** Makes an empty commit with that message, and returns it. */
function commit(message: string): string {
  git('commit', '--quiet', '--allow-empty', '--message', message);
  return git('rev-parse', 'HEAD');
}

/** The commits of a build with two tasks and a clean-up, on a branch from `base`. */
function built() {
  const base = commit('chore: start');
  git('checkout', '--quiet', '-b', 'feat/01-share');
  const one = commit('feat: one\n\nTask: 01/01');
  const two = commit('feat: two\n\nTask: 01/02');
  const cleanup = commit(CLEANUP);
  const accepted = (made: string): BuildTask => ({
    status: 'accepted',
    attempts: [],
    commit: made,
  });
  const state: ItemState = {
    ...newState('01', 'feature', NOW),
    build: {
      branch: 'feat/01-share',
      base,
      started: NOW,
      tasks: { '01': accepted(one), '02': accepted(two) },
      cleanup: { done: NOW, outcome: 'removed', commit: cleanup },
      done: NOW,
    },
  };
  return { base, one, two, cleanup, state };
}

describe('what was built has landed', () => {
  const holds = (state: ItemState, main: string) => {
    git('update-ref', 'refs/heads/main', main);
    return landingOf(repo, 'main', state)?.holds;
  };

  it('once the target branch holds the commit of every task and of the clean-up', () => {
    const { one, two, cleanup, state } = built();
    const { cleanup: _cleanup, ...build } = state.build!;

    expect([one, two].map((main) => holds({ ...state, build }, main))).toEqual([false, true]);
    expect([two, cleanup].map((main) => holds(state, main))).toEqual([false, true]);
  });

  it('once one commit of the target branch lists them all, as a host writes a squash', () => {
    const { base, state } = built();
    git('checkout', '--quiet', '--detach', base);
    const tasks = 'feat: share (#7)\n\n* feat: one\n\nTask: 01/01\n\n* feat: two\n\nTask: 01/02';

    expect(holds(state, commit(tasks))).toBe(false);
    git('checkout', '--quiet', '--detach', base);
    expect(holds(state, commit(`${tasks}\n\n* ${CLEANUP}`))).toBe(true);
  });
});
