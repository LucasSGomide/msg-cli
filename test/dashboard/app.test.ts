import { expect, it, vi } from 'vitest';
import { createApp } from '../../src/dashboard/server/app';
import type { HomeAnswer, Wanted } from '../../src/dashboard/shared/home';

const TOKEN = 'a'.repeat(64);
const ORIGIN = 'http://127.0.0.1:5199';

function start() {
  const read = vi.fn<(wanted: Wanted, refresh: boolean) => Promise<HomeAnswer>>(() =>
    Promise.resolve({ state: 'none', homes: [], lookedIn: '~/msg' }),
  );
  const readDoc = vi.fn(() => Promise.resolve({}));
  const open = vi.fn<(url: string) => void>();
  const app = createApp({
    token: TOKEN,
    origins: [ORIGIN],
    assets: { 'page.js': '', 'page.css': '', 'mermaid.js': '' },
    read,
    readDoc,
    open,
    copy: () => Promise.resolve(true),
  });
  const ask = (
    method: string,
    url: string,
    headers: Record<string, string | undefined> = {},
    body: object = {},
  ) =>
    app({
      method,
      url,
      headers: { 'x-msg-homes-token': TOKEN, origin: ORIGIN, ...headers },
      body: Buffer.from(JSON.stringify(body)),
    });
  return { ask, read, readDoc, open };
}

it.each<[string, Record<string, string | undefined>]>([
  ['no token', { 'x-msg-homes-token': undefined }],
  ['a wrong token', { 'x-msg-homes-token': 'b'.repeat(64) }],
  ['a shorter token', { 'x-msg-homes-token': 'a' }],
  ['no Origin', { origin: undefined }],
  ['a foreign Origin', { origin: 'http://example.com' }],
  ['the Origin of another port', { origin: 'http://127.0.0.1:5200' }],
])('answers 403 to every POST with %s, and reads nothing', async (_, headers) => {
  const { ask, read, readDoc } = start();
  for (const url of ['/api/home', '/api/refresh', '/api/doc', '/api/copy']) {
    expect((await ask('POST', url, {}, { text: 'a' })).status, url).toBe(200);
    read.mockClear();
    readDoc.mockClear();
    expect(await ask('POST', url, headers, { text: 'a' }), url).toEqual({ status: 403 });
    expect(read).not.toHaveBeenCalled();
    expect(readDoc).not.toHaveBeenCalled();
  }
});

it('reads no home and no doc for a GET', async () => {
  const { ask, read, readDoc } = start();
  expect((await ask('GET', '/?home=work')).status).toBe(200);
  for (const url of ['/api/home', '/api/refresh', '/api/doc'])
    expect(await ask('GET', url), url).toEqual({ status: 404 });
  expect(read).not.toHaveBeenCalled();
  expect(readDoc).not.toHaveBeenCalled();
});

it('answers 413 to a POST with a body above 64 KiB, and reads nothing', async () => {
  const { ask, read, readDoc } = start();
  const bodyOf = (bytes: number) => ({ text: 'a'.repeat(bytes - '{"text":""}'.length) });
  for (const url of ['/api/home', '/api/refresh', '/api/doc']) {
    expect((await ask('POST', url, {}, bodyOf(64 * 1024))).status, url).toBe(200);
    read.mockClear();
    readDoc.mockClear();
    expect(await ask('POST', url, {}, bodyOf(64 * 1024 + 1)), url).toEqual({ status: 413 });
    expect(read).not.toHaveBeenCalled();
    expect(readDoc).not.toHaveBeenCalled();
  }
});

it('asks for a fetch on a refresh, and not when a home is opened or chosen', async () => {
  const { ask, read } = start();
  await ask('POST', '/api/home');
  await ask('POST', '/api/refresh');
  expect(read.mock.calls).toEqual([
    [{}, false],
    [{}, true],
  ]);
});

it('opens an http or https address, and nothing else', async () => {
  const { ask, open } = start();
  for (const url of [
    'file:///etc/passwd',
    '/usr/bin/id',
    '-h',
    '--help',
    'javascript:a()',
    'mailto:a@b.example',
    undefined,
  ])
    expect((await ask('POST', '/api/open', {}, { url })).status, url).toBe(400);
  expect(open).not.toHaveBeenCalled();
  for (const url of ['http://a.example/', 'https://b.example/x#y'])
    expect((await ask('POST', '/api/open', {}, { url })).status, url).toBe(200);
  expect(open.mock.calls).toEqual([['http://a.example/'], ['https://b.example/x#y']]);
});

it('lets the page run scripts of the server only, and style inline and embed fonts and images, which the designs need', async () => {
  const { ask } = start();
  expect((await ask('GET', '/')).headers?.['Content-Security-Policy']).toBe(
    "default-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data:",
  );
});
