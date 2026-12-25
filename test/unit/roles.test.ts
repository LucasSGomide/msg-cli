import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { AGENTS_DIR } from '../../src/core/templates';
import { DEFAULT_TIER, DEFAULT_TIER_MODELS, TIERS, isTier, tierAbove } from '../../src/core/tiers';

const ROLES = readdirSync(AGENTS_DIR)
  .filter((name) => name.endsWith('.md'))
  .map((name) => name.replace(/\.md$/, ''));

const roleText = (role: string) => readFileSync(join(AGENTS_DIR, `${role}.md`), 'utf8');

const field = (role: string, key: string) =>
  new RegExp(`^${key}: (.*)$`, 'm').exec(roleText(role).split('\n---\n')[0]!)?.[1];

describe('the role files', () => {
  it.each(ROLES)('%s has a name that matches its file, and a known tier', (role) => {
    expect(field(role, 'name')).toBe(role);
    expect(TIERS).toContain(field(role, 'tier'));
  });

  it('gives each role the access its work needs', () => {
    expect(field('msg-implementer', 'access')).toBe('edit');
    expect(field('msg-cleaner', 'access')).toBe('edit');
    expect(field('msg-verifier', 'access')).toBe('read');
    expect(field('msg-review-agent', 'access')).toBe('read');
    expect(field('msg-breakdown-reviewer', 'access')).toBe('docs');
  });

  it.each(ROLES)('%s names no tool only one harness has', (role) => {
    const text = roleText(role);
    for (const tool of ['AskUserQuestion', 'request_user_input', 'spawn_agent', 'Task tool']) {
      expect(text, `${role} names ${tool}`).not.toContain(tool);
    }
  });
});

describe('the tiers', () => {
  it('are light, standard and heavy, with standard the default', () => {
    expect(TIERS).toEqual(['light', 'standard', 'heavy']);
    expect(DEFAULT_TIER).toBe('standard');
    expect(isTier('heavy')).toBe(true);
    expect(isTier('medium')).toBe(false);
  });

  it('escalate one step, and heavy stays heavy', () => {
    expect(tierAbove('light')).toBe('standard');
    expect(tierAbove('standard')).toBe('heavy');
    expect(tierAbove('heavy')).toBe('heavy');
  });

  it('default to the Claude Code aliases, never a versioned model id', () => {
    expect(DEFAULT_TIER_MODELS.claude).toEqual({
      light: 'haiku',
      standard: 'sonnet',
      heavy: 'opus',
    });
  });

  it('default to a reasoning effort on Codex, whose model names change by release', () => {
    expect(DEFAULT_TIER_MODELS.codex).toEqual({ light: 'low', standard: 'medium', heavy: 'high' });
  });

  it('have a default for every tier on every harness', () => {
    for (const harness of Object.keys(DEFAULT_TIER_MODELS) as Array<
      keyof typeof DEFAULT_TIER_MODELS
    >) {
      for (const tier of TIERS) expect(DEFAULT_TIER_MODELS[harness][tier]).not.toBe('');
    }
  });
});

describe('a documentation task, in the role briefs', () => {
  const flat = (role: string) => roleText(role).replace(/\s+/g, ' ');

  it('has the implementer write short and write no test', () => {
    const text = flat('msg-implementer');
    expect(text).toContain('## A documentation task');
    expect(text).toContain('`**Kind:** documentation`');
    expect(text).toContain('**Write no test.** Its criteria are read-checked');
    expect(text).toContain('**Change no code.**');
  });

  it('has the verifier note what is false only in a rare case, without deciding the verdict', () => {
    const text = flat('msg-verifier');
    expect(text).toContain('## A documentation task');
    expect(text).toContain('`**Kind:** documentation`');
    expect(roleText('msg-verifier')).toMatch(/^note {9}README\.md:\d+/m);
    expect(text).toContain('A `note` is not a finding: it never decides the verdict.');
  });

  it('still rejects on a failed criterion, a finding, a broken guardrail or a plainly wrong sentence', () => {
    const text = flat('msg-verifier');
    expect(text).toContain('Reject when any criterion fails or any finding stands.');
    expect(text).toContain('a broken guardrail, quoted from the run');
    expect(text).toContain('`outside`, `rule` or `guardrail` line');
    expect(text).toContain('on a documentation task a `wrong` line');
  });

  it('judges a task that changes code as a code task, whatever its kind line says', () => {
    expect(flat('msg-verifier')).toContain(
      'it is not a documentation task, whatever its kind line says',
    );
  });
});

describe('lean building, in the role briefs', () => {
  const flat = (role: string) => roleText(role).replace(/\s+/g, ' ');

  it('has the implementer test behaviour only, written first', () => {
    const text = flat('msg-implementer');
    expect(text).toContain('**Write the test for each behaviour criterion before its code.**');
    expect(text).toContain('**One test for each behaviour criterion, and no other test.**');
    expect(text).toContain('You write no test for it');
    expect(text).toContain('When you cannot tell which kind a criterion is, it is behaviour');
  });

  it('has the verifier report over-building without letting it decide the verdict', () => {
    const text = flat('msg-verifier');
    expect(text).toContain('Decide whether its test would fail without the change');
    expect(text).toContain('a ticked read-checked box with no test behind it is not a finding');
    expect(roleText('msg-verifier')).toMatch(/^extra {8}\S/m);
    expect(text).toContain('over-building never rejects a task');
    expect(text).toContain('a change in what the running code does that no criterion');
  });

  it('has the cleaner only remove, and keep ticked boxes and the last test of a criterion', () => {
    const text = flat('msg-cleaner');
    expect(text).toContain('**Only remove.**');
    expect(text).toContain('**Never remove the only test behind a behaviour criterion.**');
    expect(text).toContain('**Never untick, rewrite, reorder or delete a ticked box**');
    expect(text).toContain('**Make no commit and change no git state.**');
    expect(text).toContain('Every note you were given appears on a `removed` or a `kept` line.');
  });
});
