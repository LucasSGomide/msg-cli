import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { readBuildConfig } from '../../src/core/build-config';
import { inferProject } from '../../src/core/infer';
import { readTarget, renderManifest } from '../../src/core/manifest';
import { renderStandards } from '../../src/core/standards';
import { parseSimpleYaml } from '../../templates/scripts/roadmap-sync.mjs';

const dirs: string[] = [];

function tempDir(): string {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'msg-core-')));
  dirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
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
  it('reads the parts from the dependencies of the root package.json', () => {
    const partsOf = (manifest: object) =>
      inferProject(repository({ 'package.json': manifest })).parts;
    expect(partsOf(uses('express'))).toBe('api');
    expect(partsOf({ devDependencies: { react: '1.0.0' } })).toBe('web');
    expect(partsOf({ ...uses('express'), devDependencies: { react: '1.0.0' } })).toBe('both');
    expect(partsOf(uses('zod'))).toBe('none');
  });

  it('reads one level into apps, packages and libs, and no deeper', () => {
    for (const parent of ['apps', 'packages', 'libs']) {
      const child = repository({ [`${parent}/one/package.json`]: uses('koa') });
      expect(inferProject(child).parts, parent).toBe('api');
      const deeper = repository({ [`${parent}/one/two/package.json`]: uses('koa') });
      expect(inferProject(deeper).parts, parent).toBe('none');
    }
  });

  it.each([
    ['apps/api', 'api'],
    ['packages/api', 'api'],
    ['src/main.ts', 'api'],
    ['apps/web', 'web'],
    ['packages/web', 'web'],
    ['index.html', 'web'],
  ])('reads the path %s alone as %s', (path, parts) => {
    const root = tempDir();
    if (path.includes('.')) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), '', 'utf8');
    } else {
      mkdirSync(join(root, path), { recursive: true });
    }
    expect(inferProject(root).parts).toBe(parts);
  });

  it('finds sign-in only in a project that has a part and a sign-in library', () => {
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
    expect(inferProject(root)).toMatchObject({ parts: 'api', skipped: ['package.json'] });
  });
});

describe('renderManifest', () => {
  const linked = { start: 'linked', parts: 'api', auth: false, database: 'none' } as const;
  const project = (manifest: string) => parseSimpleYaml(manifest).get('project');

  it('carries the version, the target, the two folders and the four standards docs', () => {
    const manifest = parseSimpleYaml(
      renderManifest({ version: '1.2.3', target: 'trunk', project: linked }),
    );

    expect(manifest.get('msg_version')).toBe('1.2.3');
    expect(manifest.get('target')).toBe('trunk');
    expect([...(manifest.get('structure') as Map<string, string>)]).toEqual([
      ['roadmap', 'docs/roadmap/'],
      ['tasks', 'docs/tasks/'],
    ]);
    expect([...(manifest.get('standards') as Map<string, string>)]).toEqual([
      ['naming', 'docs/naming.md'],
      ['architecture', 'docs/architecture.md'],
      ['stack', 'docs/stack.md'],
      ['design', 'docs/design.md'],
    ]);
    expect([...manifest.keys()]).toEqual([
      'msg_version',
      'target',
      'structure',
      'standards',
      'project',
      'build',
    ]);
  });

  it('records the region and the stages of an opinionated start alone', () => {
    const opinionated = {
      ...linked,
      start: 'opinionated',
      auth: true,
      database: 'neon',
      region: 'eu-west-1',
      stages: ['dev', 'production'],
    } as const;

    expect(project(renderManifest({ version: '1', target: 'main', project: linked }))).toEqual(
      new Map([
        ['start', 'linked'],
        ['parts', 'api'],
        ['auth', 'no'],
        ['database', 'none'],
      ]),
    );
    expect(project(renderManifest({ version: '1', target: 'main', project: opinionated }))).toEqual(
      new Map([
        ['start', 'opinionated'],
        ['parts', 'api'],
        ['auth', 'yes'],
        ['database', 'neon'],
        ['region', 'eu-west-1'],
        ['stages', 'dev, production'],
      ]),
    );
  });

  it('gives an opinionated start the build block its stack doc describes, and any other an empty one', () => {
    const choices = { parts: 'api', auth: true, database: 'neon' } as const;
    const project = { ...choices, region: 'eu-west-1', stages: ['dev', 'production'] };
    const { stack } = renderStandards({ ...project, app: 'shop' });
    /** The text of one rule of the stack doc, up to the rule after it. */
    const rule = (number: number) =>
      stack.slice(stack.indexOf(`- **S-${number}** `), stack.indexOf(`- **S-${number + 1}** `));
    const scripts = new Set(
      rule(4)
        .match(/`pnpm [a-z:]+`/g)!
        .map((script) => script.slice(1, -1)),
    );

    const config = readBuildConfig(
      renderManifest({
        version: '1',
        target: 'main',
        project: { ...project, start: 'opinionated' },
      }),
    );

    // S-4 lists the scripts, and says all but `pnpm dev` are the checks.
    expect(config.checks).toEqual([...scripts].filter((script) => script !== 'pnpm dev'));
    expect(config.checks).toHaveLength(5);
    // S-5 says how one test file is run.
    expect(rule(5)).toContain(`\`${config.test} <path to a test file>\``);
    expect(config.models).toEqual({ light: 'haiku', standard: 'sonnet', heavy: 'opus' });
    expect([...config.set]).toEqual(['checks', 'test', 'light', 'standard', 'heavy']);

    for (const start of ['empty', 'linked'] as const) {
      const none = readBuildConfig(
        renderManifest({ version: '1', target: 'main', project: { ...choices, start } }),
      );
      expect(none).toMatchObject({ source: 'build', checks: [], test: undefined });
      expect(none.set.size).toBe(0);
    }
  });
});

describe('readTarget', () => {
  it.each([
    ['target: release/next\n', 'release/next'],
    ['msg_version: 0.4.0\n', undefined],
    ['target:\n', undefined],
  ])('reads %j as %s', (manifest, target) => {
    expect(readTarget(manifest)).toBe(target);
  });
});
