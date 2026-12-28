import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { run } from '../../src/cli';
import { GUIDE } from '../../src/core/templates';

let bin: string;

beforeEach(() => {
  bin = mkdtempSync(join(tmpdir(), 'msg-guide-'));
  vi.stubEnv('PATH', bin);
  vi.stubEnv('DISPLAY', ':0');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  rmSync(bin, { recursive: true, force: true });
});

/** Stands in for the program that opens a browser, and writes down what it was given. */
function fakeOpener(): string {
  const opened = join(bin, 'opened');
  for (const name of ['xdg-open', 'open']) {
    writeFileSync(join(bin, name), `#!/bin/sh\nprintf %s "$1" > "${opened}"\n`);
    chmodSync(join(bin, name), 0o755);
  }
  return opened;
}

async function guide(...args: string[]): Promise<{ code: number; out: string; err: string }> {
  let out = '';
  let err = '';
  vi.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
    out += String(chunk);
    return true;
  });
  vi.spyOn(process.stderr, 'write').mockImplementation((chunk) => {
    err += String(chunk);
    return true;
  });
  const code = await run(['guide', ...args]);
  return { code, out, err };
}

describe('msg guide', () => {
  it('opens the page in the browser and prints where it is', async () => {
    const opened = fakeOpener();

    expect(await guide()).toEqual({ code: 0, out: `opening ${GUIDE}\n`, err: '' });
    await vi.waitFor(() => expect(readFileSync(opened, 'utf8')).toBe(GUIDE));
  });

  it('prints where the page is when nothing can open it', async () => {
    expect(await guide()).toEqual({
      code: 0,
      out: `no browser could be started — open this file in one: ${GUIDE}\n`,
      err: '',
    });
  });

  it.runIf(process.platform === 'linux')('starts nothing on a machine with no screen', async () => {
    const opened = fakeOpener();
    vi.stubEnv('DISPLAY', '');
    vi.stubEnv('WAYLAND_DISPLAY', '');

    expect((await guide()).out).toContain(`open this file in one: ${GUIDE}`);
    expect(existsSync(opened)).toBe(false);
  });

  it('refuses an argument', async () => {
    expect(await guide('build')).toEqual({
      code: 2,
      out: '',
      err: 'error: guide takes nothing after it — msg guide\n',
    });
  });
});
