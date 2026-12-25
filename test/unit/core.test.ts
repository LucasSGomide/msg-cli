import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { AREA_SLUGS, parseAreas, UsageError } from '../../src/core/areas';
import { readRecordedHarnesses, renderManifest } from '../../src/core/manifest';
import {
  areasForShape,
  inferProject,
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

function repository(files: Record<string, unknown>): string {
  const root = tempDir();
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    const text = typeof content === 'string' ? content : JSON.stringify(content);
    writeFileSync(join(root, path), text, 'utf8');
  }
  return root;
}

const uses = (...names: string[]) => ({
  dependencies: Object.fromEntries(names.map((name) => [name, '1.0.0'])),
});

describe('inferProject', () => {
  it('reads the shape from the dependencies of the root package.json', () => {
    const shapeOf = (manifest: object) =>
      inferProject(repository({ 'package.json': manifest })).shape;
    expect(shapeOf(uses('express'))).toBe('api');
    expect(shapeOf({ devDependencies: { react: '1.0.0' } })).toBe('web');
    expect(shapeOf({ ...uses('express'), devDependencies: { react: '1.0.0' } })).toBe('both');
    expect(shapeOf(uses('zod'))).toBe('docs-only');
  });

  it('reads one level into apps, packages and libs, and no deeper', () => {
    for (const parent of ['apps', 'packages', 'libs']) {
      const child = repository({ [`${parent}/one/package.json`]: uses('koa') });
      expect(inferProject(child).shape, parent).toBe('api');
      const deeper = repository({ [`${parent}/one/two/package.json`]: uses('koa') });
      expect(inferProject(deeper).shape, parent).toBe('docs-only');
    }
  });

  it.each([
    ['apps/api', 'api'],
    ['packages/api', 'api'],
    ['src/main.ts', 'api'],
    ['apps/web', 'web'],
    ['packages/web', 'web'],
    ['index.html', 'web'],
  ])('reads the path %s alone as %s', (path, shape) => {
    const root = tempDir();
    if (path.includes('.')) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), '', 'utf8');
    } else {
      mkdirSync(join(root, path), { recursive: true });
    }
    expect(inferProject(root).shape).toBe(shape);
  });

  it('includes auth only for a shape that has it and a sign-in library', () => {
    const authOf = (...names: string[]) =>
      inferProject(repository({ 'package.json': uses(...names) })).auth;
    expect(authOf('express', 'passport')).toBe(true);
    expect(authOf('next', '@clerk/nextjs')).toBe(true);
    expect(authOf('react', '@auth0/auth0-react')).toBe(true);
    expect(authOf('express')).toBe(false);
    expect(authOf('passport')).toBe(false);
  });

  it('lists each match as a sign, in the order found', () => {
    const root = repository({
      'package.json': uses('jose', 'express'),
      'apps/web/package.json': uses('vue'),
      'packages/b/package.json': uses('fastify'),
      'packages/a/package.json': uses('hono'),
    });
    expect(inferProject(root).signs).toEqual([
      { kind: 'auth', where: 'jose in package.json' },
      { kind: 'api', where: 'express in package.json' },
      { kind: 'web', where: 'vue in apps/web/package.json' },
      { kind: 'api', where: 'hono in packages/a/package.json' },
      { kind: 'api', where: 'fastify in packages/b/package.json' },
      { kind: 'web', where: 'the path apps/web' },
    ]);
    const signInOnly = repository({ 'package.json': uses('passport') });
    expect(inferProject(signInOnly).signs).toEqual([]);
  });

  it('skips a package.json that is not JSON and reads the others', () => {
    const root = repository({
      'package.json': '{ not json',
      'apps/server/package.json': uses('express'),
    });
    expect(inferProject(root)).toMatchObject({ shape: 'api', skipped: ['package.json'] });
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
