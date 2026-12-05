import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { getHarness } from '../../src/core/harness';
import { readDocTemplate, readProjectTemplate, ROLES } from '../../src/core/templates';
import { DEFAULT_TIER_MODELS, TIERS } from '../../src/core/tiers';

/**
 * The point of splitting architecture from stack is that an architecture doc can
 * be seeded into a project running a different stack and still be true. These
 * tests are what stop a library name drifting back across the seam.
 */
const LIBRARIES = [
  'NestJS',
  'Nest',
  'Fastify',
  'Drizzle',
  'SST',
  'Testcontainers',
  'testcontainers',
  'Jest',
  'oxlint',
  'Vite',
  'Tanstack',
  'Orval',
  'MSW',
  'Vitest',
  'Shadcn',
  'Tailwind',
  'Playwright',
  'jsdom',
  'Zustand',
  'Redux',
  'React',
];

describe.each(['architecture-api.md', 'architecture-web.md'])('%s', (name) => {
  const text = readDocTemplate(name);

  it('names no library', () => {
    for (const library of LIBRARIES) {
      // Word boundary, so "Nest" does not match "nested".
      expect(text, `${name} mentions ${library}`).not.toMatch(new RegExp(`\\b${library}\\b`));
    }
  });

  it('points at its stack doc', () => {
    const stack = name.replace('architecture-', 'stack-');
    expect(text).toContain(`(${stack})`);
  });

  it('still carries its load-bearing rules', () => {
    expect(text).toMatch(/## Testing/);
    expect(text.length).toBeGreaterThan(2000);
  });
});

describe.each(['stack-api.md', 'stack-web.md'])('%s', (name) => {
  const text = readDocTemplate(name);

  it('points back at its architecture doc', () => {
    const architecture = name.replace('stack-', 'architecture-');
    expect(text).toContain(`(${architecture})`);
  });

  it('carries the gotchas that used to live in gotchas.md', () => {
    expect(text).toContain('## Gotchas');
    expect(text).toMatch(/\*\*Symptom:\*\*/);
    expect(text).toMatch(/\*\*Rule:\*\*/);
  });
});

describe('the docs payload', () => {
  it('no longer ships a standalone gotchas doc', () => {
    expect(() => readDocTemplate('gotchas.md')).toThrow();
  });

  it('keeps every seeded doc free of dangling links to it', () => {
    for (const name of [
      'architecture-api.md',
      'architecture-web.md',
      'stack-api.md',
      'stack-web.md',
      'design.md',
      'naming.md',
    ]) {
      expect(readDocTemplate(name), name).not.toContain('gotchas.md');
    }
  });
});

describe('the README and msg-autopilot', () => {
  const readme = readFileSync(fileURLToPath(new URL('../../README.md', import.meta.url)), 'utf8');

  it('lists the skill and the agent folders in what init installs', () => {
    const installs = readme.slice(
      readme.indexOf('## What it installs'),
      readme.indexOf('## Commands'),
    );
    expect(installs).toContain('`msg-autopilot`');
    expect(installs).toContain('`.claude/agents/` and/or `.codex/agents/`');
  });

  it('names every role agent', () => {
    for (const role of ROLES) expect(readme).toContain(`\`${role}\``);
  });

  it('explains unattended runs in the promised order', () => {
    const headings = [
      '## Unattended runs',
      '### Writing a brief',
      '### Starting a run',
      '### The run log',
      '### Resuming',
      '### Tiers and models',
      '### The two endings',
    ];
    const positions = headings.map((heading) => readme.indexOf(heading));
    expect(
      positions.every((position) => position >= 0),
      String(positions),
    ).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
  });

  it('shows the same tier defaults the source holds', () => {
    for (const tier of TIERS) {
      expect(readme).toContain(
        `| \`${tier}\``.padEnd(13) + `| \`${DEFAULT_TIER_MODELS.claude[tier]}\``,
      );
      expect(readme).toContain(`reasoning effort \`${DEFAULT_TIER_MODELS.codex[tier]}\``);
    }
  });
});

describe('the project instructions block', () => {
  const block = readProjectTemplate('claude-block.md');

  it('says msg-autopilot exists and runs in the main session', () => {
    expect(block).toContain('`/msg-autopilot`');
    expect(block).toContain('main session, never inside a sub-agent');
  });

  it('renders for Codex with its own invocation', () => {
    expect(getHarness('codex').renderText(block)).toContain('`$msg-autopilot`');
  });
});
