import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, expect, it } from 'vitest';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
const COMMAND = 'src/commands/titled.ts';
const PAGE = 'src/dashboard/page/titled.ts';

let root: string;

// The configurations of this repository, over a folder whose files all use `document`.
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'msg-typecheck-'));
  for (const config of ['tsconfig.json', 'tsconfig.page.json'])
    copyFileSync(join(REPO, config), join(root, config));
  symlinkSync(join(REPO, 'node_modules'), join(root, 'node_modules'));
  for (const file of [COMMAND, PAGE]) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), 'export const title = document.title;\n');
  }
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

/** The files that the type check refuses, each with its error. */
function refused(config: string): string[] {
  const tsc = join(REPO, 'node_modules/typescript/bin/tsc');
  const { stdout } = spawnSync(process.execPath, [tsc, '--noEmit', '-p', config], {
    cwd: root,
    encoding: 'utf8',
  });
  return stdout.split('\n').filter(Boolean);
}

it('takes `document` in the code of the page, and refuses it in the code of a command', () => {
  expect(refused('tsconfig.page.json')).toEqual([]);
  expect(refused('tsconfig.json')).toEqual([
    expect.stringMatching(/^src\/commands\/titled\.ts.*Cannot find name 'document'/),
  ]);
});
