import { expect, it, vi } from 'vitest';
import { createApp } from '../../src/dashboard/server/app';
import type { HomeAnswer, Wanted } from '../../src/dashboard/shared/home';

const TOKEN = 'a'.repeat(64);
const ORIGIN = 'http://127.0.0.1:5199';
const LOCALHOST = 'http://localhost:5199';
const GIVEN = 'https://laptop.example.ts.net';
/** What a proxy adds to a request that it passes on. */
const PROXIED = { host: 'laptop.example.ts.net', 'x-forwarded-for': '192.0.2.7' };

function start({ given, wayland = true }: { given?: string; wayland?: boolean } = {}) {
  const read = vi.fn<(wanted: Wanted, refresh: boolean) => Promise<HomeAnswer>>(() =>
    Promise.resolve({ state: 'none', homes: [], lookedIn: '~/msg' }),
  );
  const readDoc = vi.fn(() => Promise.resolve({}));
  const open = vi.fn<(url: string) => void>();
  const copy = vi.fn(() => Promise.resolve(true));
  const app = createApp({
    token: TOKEN,
    origins: [ORIGIN, LOCALHOST],
    given,
    assets: { 'page.js': '', 'page.css': '', 'mermaid.js': '' },
    read,
    readDoc,
    open,
    copy: wayland ? copy : undefined,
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
  return { ask, read, readDoc, open, copy };
}

it.each<[string, Record<string, string | undefined>]>([
  ['no token', { 'x-msg-homes-token': undefined }],
  ['a wrong token', { 'x-msg-homes-token': 'b'.repeat(64) }],
  ['a shorter token', { 'x-msg-homes-token': 'a' }],
  ['no Origin', { origin: undefined }],
  ['a foreign Origin', { origin: 'http://example.com' }],
  ['the Origin of another port', { origin: 'http://127.0.0.1:5200' }],
  ['the given address and no token', { origin: GIVEN, 'x-msg-homes-token': undefined }],
  ['the given address and a wrong token', { origin: GIVEN, 'x-msg-homes-token': 'b'.repeat(64) }],
])('answers 403 to every POST with %s, and does nothing', async (_, headers) => {
  for (const given of [undefined, GIVEN]) {
    const { ask, read, readDoc, open, copy } = start({ given });
    for (const url of ['/api/home', '/api/refresh', '/api/doc', '/api/open', '/api/copy']) {
      const body = { text: 'a', url: 'https://a.example/' };
      expect((await ask('POST', url, {}, body)).status, url).toBe(200);
      for (const act of [read, readDoc, open, copy]) act.mockClear();
      expect(await ask('POST', url, headers, body), url).toEqual({ status: 403 });
      for (const act of [read, readDoc, open, copy]) expect(act).not.toHaveBeenCalled();
    }
  }
});

it('answers the given address as a local one, also through a proxy, and only when it was given', async () => {
  const { ask } = start({ given: GIVEN });
  for (const url of ['/', '/page.js', '/page.css', '/mermaid.js'])
    expect(await ask('GET', url, PROXIED), url).toEqual(await ask('GET', url));
  for (const url of ['/api/home', '/api/refresh', '/api/doc']) {
    const local = await ask('POST', url);
    expect(local.status, url).toBe(200);
    expect(await ask('POST', url, { origin: GIVEN }), url).toEqual(local);
    expect(await ask('POST', url, { origin: GIVEN, ...PROXIED }), url).toEqual(local);
    expect(await start().ask('POST', url, { origin: GIVEN }), url).toEqual({ status: 403 });
  }
});

it.each<[string, Record<string, string>]>([
  ['from the given address', { origin: GIVEN }],
  ['from a local address that a proxy passed on', PROXIED],
])('opens and copies nothing for a request %s', async (_, headers) => {
  for (const wayland of [true, false]) {
    const { ask, open, copy } = start({ given: GIVEN, wayland });
    const body = { text: 'a', url: 'https://a.example/' };
    for (const url of ['/api/open', '/api/copy'])
      expect(await ask('POST', url, headers, body), url).toEqual({ status: 403 });
    expect(open).not.toHaveBeenCalled();
    expect(copy).not.toHaveBeenCalled();
  }
});

it.each([GIVEN, LOCALHOST])(
  'opens and copies for both local addresses when %s is given',
  async (given) => {
    const { ask, open, copy } = start({ given });
    for (const origin of [ORIGIN, LOCALHOST]) {
      await ask('POST', '/api/open', { origin }, { url: 'https://a.example/' });
      await ask('POST', '/api/copy', { origin }, { text: 'a' });
    }
    expect(open).toHaveBeenCalledTimes(2);
    expect(copy).toHaveBeenCalledTimes(2);
  },
);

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

it('puts a given address that is not a local one into the page, inside its attribute, and else leaves the page as it was', async () => {
  const page = async (given?: string) => String((await start({ given }).ask('GET', '/')).body);
  const plain = await page();
  expect(await page(ORIGIN)).toBe(plain);
  expect(await page(LOCALHOST)).toBe(plain);
  expect(plain).not.toContain('msg-homes-origin');
  expect(await page(GIVEN)).toContain(`<meta name="msg-homes-origin" content="${GIVEN}">`);
  expect(await page('https://a"&b')).toContain(
    '<meta name="msg-homes-origin" content="https://a&quot;&amp;b">',
  );
});
