import { describe, expect, it } from 'vitest';

import {
  DEFAULT_AUTOPILOT,
  parseCommandList,
  readAutopilot,
  type AutopilotRead,
} from '../../src/core/autopilot';
import { renderManifest } from '../../src/core/manifest';
import { DEFAULT_TIER_MODELS } from '../../src/core/tiers';

const base = renderManifest({
  version: '9.9.9',
  target: 'main',
  project: { start: 'empty', parts: 'both', auth: true, database: 'none' },
});

function settingsOf(read: AutopilotRead) {
  if (!read.ok) throw new Error(read.errors.join('; '));
  return read;
}

function errorsOf(read: AutopilotRead): readonly string[] {
  if (read.ok) throw new Error('expected the block to be unreadable');
  return read.errors;
}

describe('readAutopilot without a block', () => {
  it('reports the block absent and returns every default', () => {
    const read = settingsOf(readAutopilot(base));
    expect(read.present).toBe(false);
    expect(read.settings).toEqual(DEFAULT_AUTOPILOT);
    expect(read.set.size).toBe(0);
  });

  it('takes the tier models from the one table in tiers.ts', () => {
    expect(DEFAULT_AUTOPILOT.models).toBe(DEFAULT_TIER_MODELS);
  });

  it('defaults to no check commands, unmerged branches and checks kept in the report', () => {
    expect(DEFAULT_AUTOPILOT.checks).toEqual([]);
    expect(DEFAULT_AUTOPILOT.ending).toBe('leave-branches');
    expect(DEFAULT_AUTOPILOT.manualChecks).toBe('report');
  });
});

describe('readAutopilot with a block', () => {
  const manifest = `${base}
autopilot:
  claude.heavy: claude-opus-5-5   # a full id is the user's choice to make
  codex.light: minimal
  checks: [npm test, "npm run lint -- --max-warnings 0", "node -e 'a, b'"]
  ending: fast-forward
  manualChecks: task-files
`;

  it('reads every key and keeps the defaults for the tiers it leaves out', () => {
    const { settings, present, set } = settingsOf(readAutopilot(manifest));
    expect(present).toBe(true);
    expect(settings.models.claude).toEqual({
      light: 'haiku',
      standard: 'sonnet',
      heavy: 'claude-opus-5-5',
    });
    expect(settings.models.codex).toEqual({ light: 'minimal', standard: 'medium', heavy: 'high' });
    expect(settings.checks).toEqual([
      'npm test',
      'npm run lint -- --max-warnings 0',
      "node -e 'a, b'",
    ]);
    expect(settings.ending).toBe('fast-forward');
    expect(settings.manualChecks).toBe('task-files');
    expect([...set].sort()).toEqual(
      ['checks', 'claude.heavy', 'codex.light', 'ending', 'manualChecks'].sort(),
    );
  });

  it('never mutates the shared defaults', () => {
    readAutopilot(manifest);
    expect(DEFAULT_TIER_MODELS.claude.heavy).toBe('opus');
  });

  it('treats an empty block as present with every default', () => {
    const read = settingsOf(readAutopilot(`${base}\nautopilot:\n`));
    expect(read.present).toBe(true);
    expect(read.settings).toEqual(DEFAULT_AUTOPILOT);
  });

  it('accepts one bare command for checks', () => {
    const read = settingsOf(readAutopilot(`${base}\nautopilot:\n  checks: make test\n`));
    expect(read.settings.checks).toEqual(['make test']);
  });

  it('leaves the rest of the manifest readable to the engine parser', () => {
    // The block must not swallow the keys around it.
    const read = settingsOf(readAutopilot(`autopilot:\n  ending: fast-forward\n\n${base}`));
    expect(read.settings.ending).toBe('fast-forward');
  });
});

describe('readAutopilot on a block it cannot read', () => {
  const block = (lines: string) => `${base}\nautopilot:\n${lines}\n`;

  it('names an unknown key, harness or tier', () => {
    expect(errorsOf(readAutopilot(block('  budget: 10')))).toEqual([
      'autopilot.budget: unknown key. Known: <harness>.<tier>, checks, ending, manualChecks',
    ]);
    expect(errorsOf(readAutopilot(block('  cursor.light: x')))[0]).toMatch(/unknown harness/);
    expect(errorsOf(readAutopilot(block('  claude.huge: opus')))[0]).toMatch(/unknown tier/);
  });

  it('names a bad ending or manualChecks value', () => {
    expect(errorsOf(readAutopilot(block('  ending: push')))[0]).toMatch(/unknown ending 'push'/);
    expect(errorsOf(readAutopilot(block('  manualChecks: none')))[0]).toMatch(/unknown value/);
  });

  it('names an empty value and an unbalanced list', () => {
    expect(errorsOf(readAutopilot(block('  claude.light:')))[0]).toMatch(/has no value/);
    expect(errorsOf(readAutopilot(block('  checks: [npm test, "lint]')))[0]).toMatch(
      /must be a list/,
    );
  });

  it('collects every error rather than stopping at the first', () => {
    expect(errorsOf(readAutopilot(block('  ending: push\n  budget: 1')))).toHaveLength(2);
  });

  it('refuses a scalar where the block should be', () => {
    expect(errorsOf(readAutopilot(`${base}\nautopilot: on\n`))[0]).toMatch(/must be a block/);
  });
});

describe('parseCommandList', () => {
  it('splits on commas outside quotes and unquotes each item', () => {
    expect(parseCommandList(`[a, "b, c", 'd']`)).toEqual(['a', 'b, c', 'd']);
  });

  it('drops empty items and returns null for unbalanced input', () => {
    expect(parseCommandList('[a, , b,]')).toEqual(['a', 'b']);
    expect(parseCommandList('[a')).toBeNull();
    expect(parseCommandList('a]')).toBeNull();
    expect(parseCommandList('["a]')).toBeNull();
  });
});
