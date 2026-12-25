import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { AREA_SLUGS, parseAreas, UsageError } from '../../src/core/areas';
import { readRecordedHarnesses, renderManifest } from '../../src/core/manifest';
import {
  areasForShape,
  detectShape,
  isShape,
  SHAPE_NAMES,
  supportsAuth,
} from '../../src/core/shapes';

const dirs: string[] = [];

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'msg-core-'));
  dirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('parseAreas', () => {
  it('accepts known slugs in the order written', () => {
    expect(parseAreas('naming,back-end')).toEqual(['naming', 'back-end']);
  });

  it('is case-insensitive and tolerates whitespace', () => {
    expect(parseAreas(' Back-End , naming ')).toEqual(['back-end', 'naming']);
  });

  it('dedupes', () => {
    expect(parseAreas('naming,naming')).toEqual(['naming']);
  });

  it('rejects an unknown slug rather than skipping it', () => {
    expect(() => parseAreas('back-end,mobile')).toThrow(UsageError);
    expect(() => parseAreas('back-end,mobile')).toThrow(/Known: /);
  });
});

describe('shapes', () => {
  it('maps every shape to known area slugs', () => {
    for (const shape of SHAPE_NAMES) {
      for (const slug of areasForShape(shape)) {
        expect(AREA_SLUGS).toContain(slug);
      }
    }
  });

  it('knows four shapes, and skills-only is not one', () => {
    expect(SHAPE_NAMES).toEqual(['api', 'web', 'both', 'docs-only']);
    expect(isShape('skills-only')).toBe(false);
  });

  it('gives `both` every area', () => {
    expect(areasForShape('both').sort()).toEqual([...AREA_SLUGS].sort());
  });

  it('keeps docs-only to the two stack-neutral areas', () => {
    expect(areasForShape('docs-only')).toEqual(['design', 'naming']);
  });

  it('includes auth by default for every shape that can have it', () => {
    for (const shape of SHAPE_NAMES) {
      if (!supportsAuth(shape)) continue;
      expect(areasForShape(shape), shape).toContain('auth');
    }
  });

  it('drops only auth when auth is declined', () => {
    for (const shape of SHAPE_NAMES) {
      const kept = areasForShape(shape, false);
      expect(kept, shape).not.toContain('auth');
      expect(kept, shape).toEqual(areasForShape(shape).filter((slug) => slug !== 'auth'));
    }
  });

  it('never offers auth for docs-only — there is nothing to sign in to', () => {
    expect(supportsAuth('docs-only')).toBe(false);
    expect(areasForShape('docs-only', true)).toEqual(['design', 'naming']);
  });
});

describe('detectShape', () => {
  it('reads a monorepo with both packages as both', () => {
    const root = tempDir();
    mkdirSync(join(root, 'packages', 'api'), { recursive: true });
    mkdirSync(join(root, 'packages', 'web'), { recursive: true });
    expect(detectShape(root)).toBe('both');
  });

  it('reads an api-only package layout as api', () => {
    const root = tempDir();
    mkdirSync(join(root, 'packages', 'api'), { recursive: true });
    expect(detectShape(root)).toBe('api');
  });

  it('reads an index.html as web', () => {
    const root = tempDir();
    writeFileSync(join(root, 'index.html'), '', 'utf8');
    expect(detectShape(root)).toBe('web');
  });

  it('falls back to docs-only for an empty directory', () => {
    expect(detectShape(tempDir())).toBe('docs-only');
  });
});

describe('renderManifest', () => {
  it('lists the areas in the order given', () => {
    const manifest = renderManifest(['naming', 'back-end'], '1.2.3');
    const areas = manifest.slice(manifest.indexOf('areas:'));
    expect(areas.indexOf('Naming')).toBeLessThan(areas.indexOf('Back-end'));
  });

  it('carries the version and the four structure entries', () => {
    const manifest = renderManifest(['naming'], '1.2.3');
    expect(manifest).toContain('msg_version: 1.2.3');
    for (const folder of ['roadmap', 'tasks', 'explorations', 'ditched']) {
      expect(manifest).toContain(`  ${folder}: docs/${folder}/`);
    }
  });

  it('carries requirementsFile as a top-level key, not nested under areas', () => {
    const manifest = renderManifest(['naming'], '1.2.3');
    expect(manifest).toMatch(/^requirementsFile: docs\/requirements\.md$/m);
  });

  it('names no harness, which reads as claude', () => {
    const manifest = renderManifest(['naming'], '1.2.3');
    expect(manifest).not.toContain('harnesses');
    expect(readRecordedHarnesses(manifest)).toEqual(['claude']);
  });
});
