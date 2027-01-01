import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { build, type Options } from 'tsup';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { run } from '../../src/cli';
import builds from '../../tsup.config';
import { planningProject } from '../tools/planning-project';

// The page of the person who runs the tests may be on the port that is used with no `--port`.
const serve = vi.hoisted(() => vi.fn(async (port: number) => `http://127.0.0.1:${port}`));
vi.mock('../../src/dashboard/server/main', () => ({ serve }));

const DIST = fileURLToPath(new URL('../../dist', import.meta.url));

let printed: { out: string; err: string };

beforeEach(() => {
  printed = { out: '', err: '' };
  for (const [stream, name] of [
    [process.stdout, 'out'],
    [process.stderr, 'err'],
  ] as const)
    vi.spyOn(stream, 'write').mockImplementation((chunk) => {
      printed[name] += String(chunk);
      return true;
    });
});

afterEach(() => {
  vi.restoreAllMocks();
  serve.mockClear();
});

it('uses port 4321 when none is given', async () => {
  expect(await run(['dashboard'])).toBe(0);
  expect(serve.mock.calls).toEqual([[4321, undefined]]);
  expect(printed.out).toBe('Msg homes is serving http://127.0.0.1:4321\n');
});

it.each([
  ['https://laptop.example.ts.net', 'https://laptop.example.ts.net'],
  ['https://Laptop.Example.ts.net:443/', 'https://laptop.example.ts.net'],
  ['http://192.0.2.7:8080', 'http://192.0.2.7:8080'],
  ['https://[2001:DB8::1]:8443/', 'https://[2001:db8::1]:8443'],
  ['http://localhost:4321', 'http://localhost:4321'],
])('takes --origin %s, and serves and prints it as a browser sends it', async (typed, origin) => {
  expect(await run(['dashboard', '--origin', typed])).toBe(0);
  expect(serve.mock.calls).toEqual([[4321, origin]]);
  expect(printed.out).toBe(
    `Msg homes is serving http://127.0.0.1:4321\nIt also answers a page opened at ${origin}\n`,
  );
});

it.each([
  'https://laptop.example.ts.net/home',
  'https://laptop.example.ts.net?',
  'https://laptop.example.ts.net#',
  'https://ana@laptop.example.ts.net',
  'https://laptop.example.ts.net ',
  'https://laptop.example.ts.net\\',
  'ftp://laptop.example.ts.net',
  'https:laptop.example.ts.net',
  'https://',
  'https://laptop.example.ts.net:',
  'https://laptop.example.ts.net:65536',
  '',
])('refuses --origin %j', async (origin) => {
  expect(await run(['dashboard', '--origin', origin])).toBe(2);
  expect(printed).toEqual({ out: '', err: expect.stringMatching(/^error: --origin .*\n$/) });
  expect(serve).not.toHaveBeenCalled();
});

it.each([
  [['--port', '65536']],
  [['--port', '80.5']],
  [['--port', 'web']],
  [['--port', '']],
  [['--port=-1']],
  [['work']],
])('refuses %j', async (args) => {
  expect(await run(['dashboard', ...args])).toBe(2);
  expect(printed).toEqual({ out: '', err: expect.stringMatching(/^error: .*\n$/) });
  expect(serve).not.toHaveBeenCalled();
});

it('is named by the usage text, and not by what a session is told', async () => {
  await run(['--help']);
  expect(printed.out).toMatch(/^ {2}msg dashboard .*--port.*--origin <address>/m);

  const project = await planningProject();
  try {
    const { out } = await project.msg(project.repo, 'context');
    expect(out.join('\n')).not.toMatch(/dashboard/i);
  } finally {
    project.remove();
  }
});

it('leaves the files of the page when the command is built', async () => {
  const outDir = mkdtempSync(join(tmpdir(), 'msg-build-'));
  try {
    mkdirSync(join(outDir, 'dashboard'));
    for (const file of ['page.js', 'page.css', 'mermaid.js'])
      writeFileSync(join(outDir, 'dashboard', file), file);
    const [command] = builds as Options[];
    await build({ ...command, outDir, config: false, silent: true });
    expect(readFileSync(join(outDir, 'cli.js'), 'utf8')).toContain('dashboard');
    for (const file of ['page.js', 'page.css', 'mermaid.js'])
      expect(readFileSync(join(outDir, 'dashboard', file), 'utf8')).toBe(file);
  } finally {
    rmSync(outDir, { recursive: true, force: true });
  }
});

/** The built files that start with `file`, each with what it holds. An import that is written `import()` is not followed. */
function importedBy(file: string, found = new Map<string, string>()): Map<string, string> {
  if (found.has(file)) return found;
  const text = readFileSync(join(DIST, file), 'utf8');
  found.set(file, text);
  for (const [, next] of text.matchAll(/^(?:import|export|\})[^"\n]*"\.\/([^"]+)";$/gm))
    importedBy(next!, found);
  return found;
}

it('loads the server, the page and markdown-it with no other command', () => {
  // The bundler writes the path of each module above it.
  const modules = (text: string) => [
    ...text.matchAll(/^\/\/ ((?:src\/dashboard|node_modules\/markdown-it)\/.*)$/gm),
  ];
  const atStart = importedBy('cli.js');
  expect([...atStart.values()].flatMap(modules)).toEqual([]);

  const onDemand = [...atStart.values()]
    .flatMap((text) => [...text.matchAll(/\bimport\("\.\/([^"]+)"\)/g)])
    .flatMap(([, file]) => [...importedBy(file!).values()]);
  expect(onDemand.flatMap(modules).map(([, module]) => module)).toEqual(
    expect.arrayContaining([
      'src/dashboard/server/main.ts',
      expect.stringMatching(/^node_modules\/markdown-it\//),
    ]),
  );
});
