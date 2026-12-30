import { describe, expect, it } from 'vitest';

import { MOVES, readRunDoc, withState, type RunState } from '../../src/core/run-state';
import { RUN_STATES, STATUSES } from '../../templates/scripts/roadmap-sync.mjs';

const doc = (...lines: string[]) => lines.join('\n');
const read = (text: string) => readRunDoc('docs/prompts/07-a.md', 'docs/prompts/07-a.md', text);

describe('the states of a document that gets executed', () => {
  it('are the ones a roadmap item has after its planning', () => {
    expect(STATUSES).toEqual(['planning', ...RUN_STATES]);
  });

  it('allow these moves, and no other', () => {
    const allowed = RUN_STATES.flatMap((from: RunState) =>
      MOVES[from].to.map((to) => `${from} -> ${to}`),
    );
    expect(allowed).toEqual([
      'not-started -> in-progress',
      'not-started -> parked',
      'in-progress -> done',
      'in-progress -> parked',
      'parked -> not-started',
      'done -> in-progress',
    ]);
  });
});

describe('reading the state', () => {
  it('takes the header only, on a line of its own or beside other fields', () => {
    const own = doc('# Goal: Ship it', '', '**Status:** parked', '', '## Context', 'x', '');
    const beside = doc('# 07 — Ship it', '', '**Verdict:** blocked · **Status:** done', '');
    const below = doc('# Goal: Ship it', '', '## Context', '**Status:** done', '');

    expect(read(own)).toMatchObject({ number: '07', title: 'Ship it', state: 'parked' });
    expect(read(beside)).toMatchObject({ number: '07', title: 'Ship it', state: 'done' });
    expect(read(below)).toMatchObject({ status: '', state: undefined });
  });

  it('knows no state that has a remark after it', () => {
    const text = doc('# Goal: Ship it', '', '**Status:** done on Monday', '');
    expect(read(text)).toMatchObject({ status: 'done on Monday', state: undefined });
  });
});

describe('writing the state', () => {
  const HEAD = ['# Goal: Ship it', ''];
  const REST = ['**Run:** alone', '', '## Context', '**Status:** not-started', ''];
  const write = (lines: string[], to: RunState, note?: string) =>
    withState(read(doc(...HEAD, ...lines, ...REST)), to, '2026-12-27', note);

  it('adds the day of a run that is done, and changes nothing below the header', () => {
    expect(write(['**Status:** in-progress'], 'done')).toBe(
      doc(...HEAD, '**Status:** done', '**Executed:** 2026-12-27', ...REST),
    );
  });

  it('keeps the days and the remarks that are there', () => {
    const before = ['**Status:** in-progress', '**Executed:** 2026-12-01', '**Note:** ran', 'late'];
    expect(write(before, 'done', 'ran $& again')).toBe(
      doc(
        ...HEAD,
        '**Status:** done',
        '**Executed:** 2026-12-01, 2026-12-27',
        '**Note:** ran',
        'late; ran $& again',
        ...REST,
      ),
    );
  });

  it('writes a remark, and no day, for a move that ends no run', () => {
    expect(write(['**Status:** not-started'], 'parked', 'superseded by 08')).toBe(
      doc(...HEAD, '**Status:** parked', '**Note:** superseded by 08', ...REST),
    );
  });
});
