import { describe, expect, it, vi } from 'vitest';

import { run } from '../../src/cli';
import { USAGE } from '../../src/usage';
import { readVersion } from '../../src/version';

function captureStdout() {
  const chunks: string[] = [];
  const spy = vi.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
    chunks.push(String(chunk));
    return true;
  });
  return { chunks, restore: () => spy.mockRestore() };
}

function captureStderr() {
  const chunks: string[] = [];
  const spy = vi.spyOn(process.stderr, 'write').mockImplementation((chunk) => {
    chunks.push(String(chunk));
    return true;
  });
  return { chunks, restore: () => spy.mockRestore() };
}

describe('run', () => {
  it('prints usage and exits 0 with no arguments', async () => {
    const out = captureStdout();
    const code = await run([]);
    out.restore();

    expect(code).toBe(0);
    expect(out.chunks.join('')).toContain('msg check');
  });

  it('prints the package version', async () => {
    const out = captureStdout();
    const code = await run(['--version']);
    out.restore();

    expect(code).toBe(0);
    expect(out.chunks.join('').trim()).toBe(readVersion());
  });

  it('exits 2 on an unknown command', async () => {
    const err = captureStderr();
    const code = await run(['frobnicate']);
    err.restore();

    expect(code).toBe(2);
    expect(err.chunks.join('')).toContain('unknown command');
  });

  it.each([['update'], ['uninstall'], ['add-area', 'x'], ['migrate-roadmap'], ['add-repo', '.']])(
    'no longer knows %s',
    async (...argv) => {
      const err = captureStderr();
      const code = await run(argv.filter((arg) => typeof arg === 'string'));
      err.restore();

      expect(code).toBe(2);
      expect(err.chunks.join('')).toBe(`error: unknown command \`${argv[0]}\`\n\n${USAGE}`);
    },
  );
});

describe('readVersion', () => {
  it('returns a semver-shaped string', () => {
    expect(readVersion()).toMatch(/^\d+\.\d+\.\d+/);
  });
});
