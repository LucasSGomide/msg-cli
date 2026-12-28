import { mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { evidenceOf, quoted, runLogged } from '../../src/core/run';

let folder: string;
let log: string;

beforeEach(() => {
  folder = realpathSync(mkdtempSync(join(tmpdir(), 'msg-run-')));
  log = join(folder, 'run.log');
  vi.stubEnv('HOME', join(folder, 'user'));
  vi.stubEnv('MSG_HOMES', join(folder, 'homes'));
  vi.stubEnv('GIT_CONFIG_GLOBAL', join(folder, 'gitconfig'));
  vi.stubEnv('GIT_CONFIG_NOSYSTEM', '1');
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(folder, { recursive: true, force: true });
});

const print = (...lines: string[]) =>
  `node -e ${quoted(`console.log(${JSON.stringify(lines.join('\n'))})`)}`;

describe('runLogged', () => {
  it('runs a command through the shell, from the folder it is given, and keeps its output in the log', () => {
    const ran = runLogged('pwd && echo to-stderr >&2 && exit 3', folder, log);

    expect(ran).toMatchObject({ ok: false, why: 'ended with exit code 3' });
    expect(readFileSync(log, 'utf8')).toContain(`${folder}\nto-stderr\n`);
  });

  it('takes a command that cannot start as one that failed, and says so', () => {
    const ran = runLogged('msg-no-such-command --flag', folder, log);

    expect(ran.ok).toBe(false);
    expect(ran.why).toMatch(/could not start/);
  });
});

describe('evidenceOf', () => {
  it('is the first line of a run that names a failure, and its last line when none does', () => {
    const failed = runLogged(
      print('collected 2', '', '  × stores a token', 'Error: late'),
      folder,
      log,
    );
    const quiet = runLogged(print('collected 2', 'exit 1', ''), folder, log);

    expect(evidenceOf(log, failed)).toBe('× stores a token');
    expect(evidenceOf(log, quiet)).toBe('exit 1');
  });

  it('is the line that gives the reason, and not a heading or a count that comes before it', () => {
    const ran = runLogged(
      print(
        ' ❯ src/a.test.ts (0 test)',
        '⎯⎯⎯ Failed Suites 1 ⎯⎯⎯',
        ' FAIL  src/a.test.ts',
        "Error: Cannot find module './a.js'",
      ),
      folder,
      log,
    );

    expect(evidenceOf(log, ran)).toBe("Error: Cannot find module './a.js'");
  });

  it.each([
    ['eslint', ["3:7  error  'token' is never used", '✖ 1 problem (1 error, 0 warnings)'], 0],
    ['node --test', ['✔ answers with a ParseError: no input', '✖ adds 3 × 4 (0.4ms)'], 1],
    [
      'tap',
      ['ok 1 - reads an Error: line', 'not ok 2 - adds', "failureType: 'testCodeFailure'"],
      1,
    ],
    ['jest', ['FAIL ./a.test.js', '✓ fails when empty', '✕ adds a tax (2 ms)'], 2],
    ['pytest', ['==== FAILURES ====', '>       assert add(1) == 3', 'E       assert -1 == 3'], 2],
    [
      'go',
      ['=== RUN   TestParseError', '--- PASS: TestParseError', '--- FAIL: TestAdd (0.00s)'],
      2,
    ],
    ['cargo', ['test a_parse_error_is_told ... ok', 'test adds ... FAILED'], 1],
  ])('is what failed in the output of %s, and not what passed or a count', (_, lines, telling) => {
    const ran = runLogged(print(...lines), folder, log);

    expect(evidenceOf(log, ran)).toBe(lines[telling]);
  });

  it('names a file by its path in the repository, not by where the repository is on this machine', () => {
    const ran = runLogged(print(`Error: no ${folder}/src/a.js`), folder, log);

    expect(evidenceOf(log, ran)).toBe('Error: no src/a.js');
  });
});
