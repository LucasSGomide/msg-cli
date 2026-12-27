import { describe, expect, it } from 'vitest';

import { DEFAULT_TIER, DEFAULT_TIER_MODELS, TIERS, isTier, tierAbove } from '../../src/core/tiers';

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
