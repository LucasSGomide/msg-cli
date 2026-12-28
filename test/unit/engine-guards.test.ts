import { readFileSync } from 'node:fs';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ENGINE = new URL('../../templates/scripts/roadmap-sync.mjs', import.meta.url);

// The engine reads no home and runs no git. The tests still keep both away from
// whoever runs them, like every other test here.
let sandbox: string;

beforeEach(() => {
  sandbox = mkdtempSync(join(tmpdir(), 'msg-engine-env-'));
  vi.stubEnv('HOME', join(sandbox, 'user'));
  vi.stubEnv('MSG_HOMES', join(sandbox, 'homes'));
  vi.stubEnv('GIT_CONFIG_GLOBAL', join(sandbox, 'gitconfig'));
  vi.stubEnv('GIT_CONFIG_NOSYSTEM', '1');
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(sandbox, { recursive: true, force: true });
});

describe('the vendored engine', () => {
  it('imports nothing outside node builtins', () => {
    const source = readFileSync(ENGINE, 'utf8');

    // Static imports and any dynamic import()/require() call.
    const specifiers = [
      ...source.matchAll(/^import\s[^'"]*from\s*['"]([^'"]+)['"]/gm),
      ...source.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g),
      ...source.matchAll(/\brequire\(\s*['"]([^'"]+)['"]\s*\)/g),
    ].map((m) => m[1]!);

    expect(specifiers.length).toBeGreaterThan(0);
    for (const specifier of specifiers) {
      expect(specifier, `${specifier} is not a node: builtin`).toMatch(/^node:/);
    }
  });

  it('declares no dependency on the package it ships in', () => {
    const source = readFileSync(ENGINE, 'utf8');
    expect(source).not.toMatch(/from\s*['"]\.\./);
  });
});

describe('importing the engine', () => {
  const dirs: string[] = [];

  afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  it('has no side effects — no run, no write, from an empty cwd', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'msg-engine-'));
    dirs.push(dir);

    const previous = process.cwd();
    process.chdir(dir);
    try {
      // A top-level `run()` would fire here and either throw or write.
      const engine = await import(ENGINE.href);
      expect(typeof engine.run).toBe('function');
      expect(typeof engine.parseSimpleYaml).toBe('function');
    } finally {
      process.chdir(previous);
    }

    const { readdirSync } = await import('node:fs');
    expect(readdirSync(dir)).toEqual([]);
  });
});
