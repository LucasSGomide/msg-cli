import { describe, expect, it } from 'vitest';

import { failingLines, readVerdict } from '../../src/core/verdict';

const CITED = new Set(['A-12']);
const MET = { n: 1, verdict: 'met', evidence: 'test/links.test.js:3, ran it: 1 passed' };
const NOT_MET = { n: 2, verdict: 'not met', evidence: 'src/links.js:9 logs the token' };

const read = (verdict: unknown, criteria = 2) =>
  readVerdict(JSON.stringify(verdict), criteria, CITED);

describe('readVerdict', () => {
  it.each([
    ['text that is not JSON', 'criteria: met'],
    ['a criterion left out', { criteria: [MET] }],
    ['a criterion the task does not have', { criteria: [MET, NOT_MET, { ...MET, n: 3 }] }],
    ['a criterion judged twice', { criteria: [MET, NOT_MET, MET] }],
    [
      'a verdict that is neither met nor not met',
      { criteria: [MET, { ...MET, n: 2, verdict: 'partly' }] },
    ],
    ['a verdict with no evidence', { criteria: [MET, { ...MET, n: 2, evidence: ' ' }] }],
    [
      'a finding of an unknown kind',
      { criteria: [MET, NOT_MET], findings: [{ kind: 'style', where: 'a.js:1', what: 'long' }] },
    ],
    [
      'a finding that does not say what is wrong',
      { criteria: [MET, NOT_MET], findings: [{ kind: 'bug', where: 'a.js:1' }] },
    ],
    [
      'a rule finding that names no rule',
      { criteria: [MET, NOT_MET], findings: [{ kind: 'rule', where: 'a.js:1', what: 'x' }] },
    ],
    [
      'a rule finding that names its rule by something else than its id',
      {
        criteria: [MET, NOT_MET],
        findings: [{ kind: 'rule', rule: 'the handler rule', where: 'a.js:1', what: 'x' }],
      },
    ],
  ])('refuses %s', (_, verdict) => {
    const text = typeof verdict === 'string' ? verdict : JSON.stringify(verdict);
    const { verdict: taken, problems } = readVerdict(text, 2, CITED);

    expect(taken).toBeUndefined();
    expect(problems).toHaveLength(1);
  });

  it('keeps a finding against a rule the task or the item cites, and moves any other to the extras', () => {
    const cited = { kind: 'rule', rule: 'A-12', where: 'src/links.js:4', what: 'no handler' };
    const other = { kind: 'rule', rule: 'S-4', where: 'src/links.js:7', what: 'a short token' };
    const { verdict, moved } = read({
      criteria: [MET, { ...MET, n: 2 }],
      findings: [cited, other],
      extras: ['src/links.js:60 an expiry option'],
    });

    expect(verdict?.findings).toEqual([cited]);
    expect(verdict?.extras).toEqual([
      'src/links.js:60 an expiry option',
      expect.stringMatching(/^src\/links\.js:7 a short token .*S-4/),
    ]);
    expect(moved).toHaveLength(1);
  });
});

describe('the rule of a finding', () => {
  it.each(['A-12', 'Rule A-12', 'a-12', 'A-12: a command handler changes state', 'S-4, A-12'])(
    'is the id in `%s`',
    (rule) => {
      const { verdict, moved } = read({
        criteria: [MET, NOT_MET],
        findings: [{ kind: 'rule', rule, where: 'src/links.js:4', what: 'no handler' }],
      });

      expect(verdict?.findings).toMatchObject([{ rule: 'A-12' }]);
      expect(moved).toEqual([]);
    },
  );
});

describe('failingLines', () => {
  it('lists each criterion that is not met and each finding, and never an extra', () => {
    const { verdict } = read({
      criteria: [MET, NOT_MET],
      findings: [{ kind: 'data loss', where: 'src/links.js:40', what: 'drops the list' }],
      extras: ['src/links.js:60 an expiry option'],
    });
    const { verdict: clean } = read({
      criteria: [MET, { ...MET, n: 2 }],
      extras: ['src/links.js:60 an expiry option'],
    });

    expect(failingLines(verdict!)).toEqual([
      'criterion 2 is not met: src/links.js:9 logs the token',
      'data loss at src/links.js:40: drops the list',
    ]);
    expect(failingLines(clean!)).toEqual([]);
  });
});
