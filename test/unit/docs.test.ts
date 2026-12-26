import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { AGENTS_DIR, readDocTemplate, readProjectTemplate } from '../../src/core/templates';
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

describe('the README', () => {
  const readme = readFileSync(fileURLToPath(new URL('../../README.md', import.meta.url)), 'utf8');

  it('names every role agent', () => {
    for (const file of readdirSync(AGENTS_DIR)) {
      expect(readme).toContain(`\`msg:${file.replace(/\.md$/, '')}\``);
    }
  });

  it('goes from installing the plugin to moving off the old copy', () => {
    const headings = [
      '## Install',
      '## Let sessions write in the homes',
      '## What a session gets',
      '## The skills and agents',
      '## Moving a repository off the old copy',
    ];
    const positions = headings.map((heading) => readme.indexOf(`\n${heading}\n`));
    expect(
      positions.every((position) => position >= 0),
      String(positions),
    ).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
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

describe('the planning rules msg context prints', () => {
  const rules = readProjectTemplate('session-context.md');

  it('names the commands, skills and marker lines of the rules, and nothing of the old block', () => {
    for (const word of [
      'msg sync',
      'msg status',
      '/msg:pre-roadmap',
      '/msg:roadmap-plan-item',
      '**Merged:**',
      '**Landed:**',
    ]) {
      expect(rules).toContain(word);
    }
    for (const word of ['make roadmap-', 'CLAUDE.md', '.claude/', '{{', 'msg-roadmap:']) {
      expect(rules).not.toContain(word);
    }
  });
});
