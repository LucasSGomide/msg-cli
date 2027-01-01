import { execFileSync, spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { HomeAnswer } from '../../src/dashboard/shared/home';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const CLI = path.join(ROOT, 'dist', 'cli.js');
const GIT = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();

const GIVEN = 'https://laptop.example.ts.net';

let home: string;
const running: ChildProcess[] = [];

beforeEach(() => {
  home = mkdtempSync(path.join(os.tmpdir(), 'msg-homes-server-'));
  mkdirSync(path.join(home, 'bin'));
  symlinkSync(GIT, path.join(home, 'bin', 'git'));
});

afterEach(async () => {
  for (const child of running.splice(0)) {
    if (child.kill()) await once(child, 'exit');
  }
  rmSync(home, { recursive: true, force: true });
});

function write(file: string, text: string) {
  mkdirSync(path.dirname(path.join(home, file)), { recursive: true });
  writeFileSync(path.join(home, file), text);
}

/** Only what stands in for a program is on PATH, and git. */
const environment = () => ({
  HOME: home,
  MSG_HOMES: path.join(home, 'msg'),
  PATH: path.join(home, 'bin'),
});

/** Runs the built command in a folder that is not the repository's. With an `origin`, each POST comes from there. */
async function start(
  env: Record<string, string> = {},
  { cli = CLI, port = '0', origin }: { cli?: string; port?: string; origin?: string } = {},
) {
  const given = origin === undefined ? [] : ['--origin', origin];
  const child = spawn(process.execPath, [cli, 'dashboard', '--port', port, ...given], {
    cwd: home,
    env: { ...environment(), ...env },
  });
  running.push(child);
  const [printed] = await Promise.race([once(child.stdout, 'data'), once(child, 'exit')]);
  const address = /^Msg homes is serving (http:\/\/127\.0\.0\.1:\d+)\n/.exec(String(printed))![1]!;
  const page = await (await fetch(`${address}/?home=work`)).text();
  const token = /<meta name="msg-homes-token" content="([0-9a-f]{64})">/.exec(page)![1]!;
  const ask = (url: string, body: string) =>
    fetch(address + url, {
      method: 'POST',
      headers: { 'X-Msg-Homes-Token': token, Origin: origin ?? address },
      body,
    });
  const post = async (url: string, body: object) => (await ask(url, JSON.stringify(body))).json();
  return { child, address, page, ask, post };
}

function standIn(program: string, script: string) {
  write(`bin/${program}`, `#!/bin/sh\n${script}\n`);
  chmodSync(path.join(home, 'bin', program), 0o755);
}

/** So that the developer's own clipboard is never written. */
const wlCopy = (script: string) => standIn('wl-copy', script);

it('reads the homes again at each request, and answers with the version of msg', async () => {
  const { post } = await start();
  expect(await post('/api/home', {})).toEqual({ state: 'none', homes: [], lookedIn: '~/msg' });
  write('msg/work/home.yml', 'name: work\n');
  write('msg/work/fields/project.yml', 'target: main\n');
  write('msg/work/fields/docs/prompts/01-sow.md', '# Sow');
  const answer = (await post('/api/home', {})) as HomeAnswer & { state: 'read' };
  expect(answer).toMatchObject({
    state: 'read',
    home: 'work',
    projects: [{ name: 'fields' }],
    msgVersion: execFileSync(process.execPath, [CLI, '--version'], { encoding: 'utf8' }).trim(),
  });
  const { path: doc } = answer.projects[0]!.docs!.prompts[0]!;
  expect(await post('/api/doc', { home: 'work', path: doc })).toEqual({ html: '<h1>Sow</h1>\n' });
});

it.each([
  ['the local address', undefined],
  ['a given one', GIVEN],
])('leaves every file of a home as it was, its git folder included, for %s', async (_, origin) => {
  const folder = path.join(home, 'msg', 'work');
  write('msg/work/home.yml', 'name: work\n');
  write('msg/work/fields/project.yml', 'target: main\n');
  write('msg/work/fields/docs/prompts/01-sow.md', '# Sow');
  const git = (...args: string[]) =>
    execFileSync(GIT, args, {
      cwd: folder,
      // With the environment of the tests, git starts no maintenance, which would change files too.
      env: { ...process.env, ...environment(), GIT_CONFIG_NOSYSTEM: '1' },
    });
  git('init', '--quiet', '--initial-branch=main');
  git('config', 'user.name', 'Ana');
  git('config', 'user.email', 'ana@example.com');
  git('add', '.');
  git('commit', '--quiet', '--message', 'Start');
  write('msg/work/fields/docs/prompts/01-sow.md', '# Sow more');
  const files = () =>
    readdirSync(folder, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => path.join(entry.parentPath, entry.name))
      .sort()
      .map((file) => [file, readFileSync(file, 'latin1')]);
  const before = files();
  const { post } = await start({}, { origin });
  expect(await post('/api/home', {})).toMatchObject({ state: 'read', git: { changed: 1 } });
  expect(
    await post('/api/doc', { home: 'work', path: 'fields/docs/prompts/01-sow.md' }),
  ).toHaveProperty('html');
  expect(await post('/api/refresh', {})).toMatchObject({ state: 'read', git: { changed: 1 } });
  expect(files()).toEqual(before);
});

it('takes the port it is given, and ends with one line when it is taken', async () => {
  const { address, child } = await start();
  const { port } = new URL(address);
  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    [CLI, 'dashboard', '--port', port],
    { env: environment(), encoding: 'utf8' },
  );
  expect({ status, stdout }).toEqual({ status: 1, stdout: '' });
  expect(stderr).toMatch(new RegExp(`^error: .*\\b${port}\\b.*--port.*\\n$`));

  child.kill();
  await once(child, 'exit');
  expect((await start({}, { port })).address).toBe(address);
});

it('listens on 127.0.0.1 and on no other address', async () => {
  for (const origin of [undefined, GIVEN]) {
    const { port } = new URL((await start({}, { origin })).address);
    for (const other of ['127.0.0.2', '[::1]'])
      await expect(fetch(`http://${other}:${port}/`), other).rejects.toThrow();
  }
});

it('answers 413 to a body that is too long to read whole', async () => {
  const { ask } = await start();
  expect((await ask('/api/home', ' '.repeat(1024 * 1024))).status).toBe(413);
});

it('starts the program that opens a web address, and starts it for nothing else', async () => {
  for (const program of ['xdg-open', 'open']) standIn(program, 'echo "$@" >> opened');
  const { ask, post } = await start({ DISPLAY: ':0' });
  expect((await ask('/api/open', '{ "url": "file:///etc/passwd" }')).status).toBe(400);
  await post('/api/open', { url: 'https://a.example/x#y' });
  await vi.waitFor(() =>
    expect(readFileSync(path.join(home, 'opened'), 'utf8')).toBe('https://a.example/x#y\n'),
  );
});

it('keeps serving after an address that no program can be started for', async () => {
  standIn('xdg-open', 'echo "$@" >> opened');
  const { ask, post } = await start({ DISPLAY: ':0' });
  await post('/api/open', { url: 'http://x.example/\u0000' });
  expect((await ask('/api/home', '{}')).status).toBe(200);
  expect(existsSync(path.join(home, 'opened'))).toBe(false);
});

it('serves the files of the page, which names no address outside the server', async () => {
  const { address, page } = await start();
  const text = async (file: string) => (await fetch(`${address}/${file}`)).text();
  for (const file of ['page.js', 'page.css', 'mermaid.js'])
    expect(await text(file), file).toBe(
      readFileSync(path.join(ROOT, 'dist', 'dashboard', file), 'utf8'),
    );
  expect(page + (await text('page.css'))).not.toMatch(/\/\/|url\(|@import/);
});

it('serves the page and a formatted doc from the package, with nothing else installed', async () => {
  const options = {
    cwd: ROOT,
    env: { ...process.env, NPM_CONFIG_UPDATE_NOTIFIER: 'false', NPM_CONFIG_OFFLINE: 'true' },
  };
  execFileSync('npm', ['pack', '--silent', '--pack-destination', home], options);
  const archive = readdirSync(home).find((name) => name.endsWith('.tgz'))!;
  execFileSync('tar', ['-xzf', path.join(home, archive), '-C', home]);
  write('msg/work/home.yml', 'name: work\n');
  write('msg/work/doc.md', '# A doc');
  const { address, post } = await start({}, { cli: path.join(home, 'package/dist/cli.js') });
  for (const file of ['/', '/page.js', '/page.css', '/mermaid.js'])
    expect((await fetch(address + file)).status, file).toBe(200);
  expect(await post('/api/doc', { home: 'work', path: 'doc.md' })).toEqual({
    html: '<h1>A doc</h1>\n',
  });
});

it('gives the text of a copy on Wayland to wl-copy, and answers once it has ended, while the process it left behind still runs', async () => {
  // As wl-copy does, it leaves a process behind that holds what it was given.
  wlCopy('echo "$@" > args\n/bin/cat > copied\n/bin/sleep 30 &\necho $! > left');
  const { post, page } = await start({ WAYLAND_DISPLAY: 'wayland-0' });
  expect(page).toContain('<meta name="msg-homes-copy" content="server">');
  const text = '-n a path with spaces,\n  “quotes” and $HOME\n';
  expect(await post('/api/copy', { text })).toEqual({ copied: true });
  const left = Number(readFileSync(path.join(home, 'left'), 'utf8'));
  // Throws when the process is gone.
  process.kill(left);
  expect(readFileSync(path.join(home, 'copied'), 'utf8')).toBe(text);
  expect(readFileSync(path.join(home, 'args'), 'utf8')).toBe('--type text/plain\n');
});

it('says that a copy failed when wl-copy ends with an error or is missing, and answers the next request', async () => {
  // It ends before it reads the text.
  wlCopy('exit 1');
  const { post } = await start({ WAYLAND_DISPLAY: 'wayland-0' });
  const text = 'a'.repeat(60_000);
  expect(await post('/api/copy', { text })).toEqual({ copied: false });
  rmSync(path.join(home, 'bin', 'wl-copy'));
  expect(await post('/api/copy', { text })).toEqual({ copied: false });
  wlCopy('exit 0');
  expect(await post('/api/copy', { text })).toEqual({ copied: true });
});
