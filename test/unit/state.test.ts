import {
  chmodSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { dayOf, now } from '../../src/core/clock';
import { Refusal } from '../../src/core/git';
import {
  newState,
  readState,
  recordedSteps,
  STATE_FILE,
  writeState,
  type ItemState,
} from '../../src/core/state';

const OPENED = '2026-12-27T12:00:00.000Z';
const LATER = '2026-12-27T12:10:00.000Z';

const FULL: ItemState = {
  version: 1,
  item: '03',
  kind: 'feature',
  opened: OPENED,
  steps: {
    idea: { done: LATER },
    design: { done: LATER, file: 'design.html', artifact: 'https://claude.ai/artifact/abc' },
    validate: { done: LATER, hash: 'a'.repeat(64), by: 'Ana' },
    item: { done: LATER },
    tasks: { done: LATER },
    review: { done: LATER, summary: '2 gaps fixed' },
  },
};

let folder: string;

beforeEach(() => {
  folder = realpathSync(mkdtempSync(join(tmpdir(), 'msg-state-')));
  vi.stubEnv('HOME', join(folder, 'user'));
  vi.stubEnv('MSG_HOMES', join(folder, 'homes'));
  vi.stubEnv('GIT_CONFIG_GLOBAL', join(folder, 'gitconfig'));
  vi.stubEnv('GIT_CONFIG_NOSYSTEM', '1');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
  rmSync(folder, { recursive: true, force: true });
});

/** What `readState` does with a file holding `text`: the state, or the refusal it throws. */
function reading(text: string): ItemState | Refusal | undefined {
  writeFileSync(join(folder, STATE_FILE), text);
  try {
    return readState(folder);
  } catch (error) {
    if (error instanceof Refusal) return error;
    throw error;
  }
}

describe('now', () => {
  it('returns MSG_NOW when it is set', () => {
    vi.stubEnv('MSG_NOW', OPENED);

    expect(now()).toBe(OPENED);
  });

  it('returns the time of the clock otherwise, as an ISO string', () => {
    vi.stubEnv('MSG_NOW', '');
    vi.useFakeTimers({ now: new Date('2027-01-02T03:04:05.006Z') });

    expect(now()).toBe('2027-01-02T03:04:05.006Z');
  });
});

describe('dayOf', () => {
  it('gives the day a time falls on where the person is', () => {
    vi.stubEnv('TZ', 'America/Sao_Paulo');

    expect(dayOf('2026-12-28T01:30:00.000Z')).toBe('2026-12-27');
    expect(dayOf('2026-12-28T12:00:00.000Z')).toBe('2026-12-28');
  });
});

describe('a state', () => {
  it('starts with no step done', () => {
    const state = newState('03', 'hotfix', OPENED);

    expect(state).toEqual({ version: 1, item: '03', kind: 'hotfix', opened: OPENED, steps: {} });
    expect(recordedSteps(state)).toEqual([]);
  });

  it('is read back as it was written', () => {
    writeState(folder, FULL);

    expect(readState(folder)).toEqual(FULL);
    expect(recordedSteps(FULL)).toEqual(['idea', 'design', 'validate', 'item', 'tasks', 'review']);
  });

  it('keeps a design with no screen and its reason', () => {
    const state: ItemState = {
      ...newState('03', 'feature', OPENED),
      steps: { idea: { done: LATER }, design: { done: LATER, none: 'the reason' } },
    };
    writeState(folder, state);

    expect(readState(folder)).toEqual(state);
  });

  it('keeps the build of an item, after its steps', () => {
    const state: ItemState = {
      ...FULL,
      build: {
        branch: 'feat/03-share-a-list-by-link',
        base: 'a'.repeat(40),
        started: LATER,
        tasks: {
          '01': {
            status: 'implement',
            base: 'a'.repeat(40),
            attempts: [{ n: 1, tier: 'standard' }],
          },
        },
      },
    };
    writeState(folder, state);

    expect(readState(folder)).toEqual(state);
    expect(Object.keys(JSON.parse(readFileSync(join(folder, STATE_FILE), 'utf8'))).at(-1)).toBe(
      'build',
    );
  });

  it('keeps the problem of a hotfix, and when it shipped, at its end', () => {
    const state: ItemState = {
      ...newState('03', 'hotfix', OPENED),
      steps: { problem: { done: OPENED }, build: { done: LATER } },
      shipped: { done: LATER },
    };
    writeState(folder, state);

    expect(readState(folder)).toEqual(state);
    expect(recordedSteps(state)).toEqual(['problem', 'build']);
  });

  it('is written as pretty JSON with one line break at its end, and leaves no other file', () => {
    writeState(folder, FULL);

    expect(readFileSync(join(folder, STATE_FILE), 'utf8')).toBe(
      `${JSON.stringify(FULL, null, 2)}\n`,
    );
    expect(readdirSync(folder)).toEqual([STATE_FILE]);
  });

  it('writes its keys and its steps in one order, however they were given', () => {
    const shuffled = {
      steps: { item: FULL.steps.item, idea: FULL.steps.idea },
      opened: OPENED,
      kind: 'feature',
      item: '03',
      version: 1,
    } as ItemState;
    writeState(folder, shuffled);

    const written = JSON.parse(readFileSync(join(folder, STATE_FILE), 'utf8')) as ItemState;
    expect(Object.keys(written)).toEqual(['version', 'item', 'kind', 'opened', 'steps']);
    expect(Object.keys(written.steps)).toEqual(['idea', 'item']);
  });

  it('replaces the state that was there', () => {
    writeState(folder, newState('03', 'feature', OPENED));
    writeState(folder, FULL);

    expect(readState(folder)).toEqual(FULL);
  });

  it('is renamed over the state that was there, which is never written in place', () => {
    writeState(folder, newState('03', 'feature', OPENED));
    chmodSync(join(folder, STATE_FILE), 0o444);

    writeState(folder, FULL);

    expect(readState(folder)).toEqual(FULL);
    expect(readdirSync(folder)).toEqual([STATE_FILE]);
  });

  it('is undefined for a folder that holds none', () => {
    expect(readState(folder)).toBeUndefined();
  });
});

describe('a broken state file', () => {
  const state = (change: object) => JSON.stringify({ ...FULL, ...change });
  const steps = (change: object) => state({ steps: { ...FULL.steps, ...change } });

  it.each([
    ['is not JSON', '{ "version": 1,'],
    ['is not an object', '[]'],
    ['has another version', state({ version: 2 })],
    ['has no item number', state({ item: 3 })],
    ['has an item that is no number', state({ item: 'three' })],
    ['has an unknown kind', state({ kind: 'epic' })],
    ['has no opening time', state({ opened: undefined })],
    ['has no steps', state({ steps: undefined })],
    ['has a step msg does not know', steps({ ship: { done: LATER } })],
    ['has a step with no time', steps({ idea: {} })],
    ['has a design that is neither a file nor none', steps({ design: { done: LATER } })],
    [
      'has a design that is both a file and none',
      steps({ design: { done: LATER, file: 'design.html', none: 'no screen' } }),
    ],
    [
      'has an artifact on a design that is none',
      steps({ design: { done: LATER, none: 'no screen', artifact: 'https://a.example' } }),
    ],
    ['has a validation with no hash', steps({ validate: { done: LATER, by: 'Ana' } })],
    [
      'has a validation that does not say who validated',
      steps({ validate: { done: LATER, hash: 'a'.repeat(64) } }),
    ],
    ['has a review with no summary', steps({ review: { done: LATER } })],
    ['has shipped with no time', state({ shipped: {} })],
    ['has a build with no branch', state({ build: { tasks: {} } })],
    [
      'has a task of its build with a status msg does not know',
      state({ build: { branch: 'feat/03-x', tasks: { '01': { status: 'built', attempts: [] } } } }),
    ],
  ])('is a refusal that names the file, when it %s', (_, text) => {
    const result = reading(text);

    expect(result).toBeInstanceOf(Refusal);
    expect((result as Refusal).message).toContain(join(folder, STATE_FILE));
    expect((result as Refusal).message.startsWith('error: ')).toBe(true);
    expect((result as Refusal).message).not.toContain('\n');
  });
});
