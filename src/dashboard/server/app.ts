import { timingSafeEqual } from 'node:crypto';
import type { DocAnswer, HomeAnswer, Wanted, WantedDoc } from '../shared/home';
import { isWebAddress } from './opener';
import { pageHtml } from './page-html';

export const MAX_BODY_BYTES = 64 * 1024;

export interface AppRequest {
  method: string;
  /** The path with its query, as Node gives it. */
  url: string;
  /** Header names in lower case, as Node gives them. */
  headers: Record<string, string | string[] | undefined>;
  /** The body, or its first MAX_BODY_BYTES + 1 bytes when it is longer. */
  body: Buffer;
}

export interface AppAnswer {
  status: number;
  headers?: Record<string, string>;
  body?: string | Buffer;
}

export interface AppOptions {
  token: string;
  /** The server's own addresses. Every POST must come from one of them, or from `given`. */
  origins: string[];
  /** One more address the page may be opened at. From there it reads, and opens and copies nothing on this computer. */
  given?: string;
  assets: {
    'page.js': string | Buffer;
    'page.css': string | Buffer;
    'mermaid.js': string | Buffer;
  };
  /** A `refresh` fetches the home before it reads it. */
  read: (wanted: Wanted, refresh: boolean) => Promise<HomeAnswer>;
  readDoc: (wanted: WantedDoc) => Promise<DocAnswer>;
  open: (url: string) => void;
  /** Puts a text on the clipboard and answers whether it did. Only where the browser cannot. */
  copy?: (text: string) => Promise<boolean>;
}

const FORBIDDEN: AppAnswer = { status: 403 };
const NOT_FOUND: AppAnswer = { status: 404 };
const TOO_LARGE: AppAnswer = { status: 413 };
const BAD_REQUEST: AppAnswer = { status: 400 };

const headersFor = (type: string) => ({
  'Content-Type': `${type}; charset=utf-8`,
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
});

const json = (answer: object): AppAnswer => ({
  status: 200,
  headers: headersFor('application/json'),
  body: JSON.stringify(answer),
});

function sameToken(given: string | string[] | undefined, token: string): boolean {
  if (typeof given !== 'string') return false;
  const a = Buffer.from(given);
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function createApp({
  token,
  origins,
  given,
  assets,
  read,
  readDoc,
  open,
  copy,
}: AppOptions): (request: AppRequest) => Promise<AppAnswer> {
  function get(path: string): AppAnswer {
    if (path === '/')
      return {
        status: 200,
        headers: {
          ...headersFor('text/html'),
          'Content-Security-Policy':
            "default-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data:",
          'Referrer-Policy': 'no-referrer',
        },
        body: pageHtml(
          token,
          copy !== undefined,
          given && !origins.includes(given) ? given : undefined,
        ),
      };
    if (path === '/page.js')
      return { status: 200, headers: headersFor('text/javascript'), body: assets['page.js'] };
    if (path === '/mermaid.js')
      return { status: 200, headers: headersFor('text/javascript'), body: assets['mermaid.js'] };
    if (path === '/page.css')
      return { status: 200, headers: headersFor('text/css'), body: assets['page.css'] };
    return NOT_FOUND;
  }

  return async ({ method, url, headers, body }) => {
    const path = url.split('?')[0]!;
    if (method === 'GET') return get(path);
    if (method !== 'POST') return NOT_FOUND;
    if (!sameToken(headers['x-msg-homes-token'], token)) return FORBIDDEN;
    const { origin } = headers;
    if (typeof origin !== 'string') return FORBIDDEN;
    const local = origins.includes(origin);
    if (!local && origin !== given) return FORBIDDEN;
    // A program on another device can claim a local Origin, and the proxy that passes it on adds this header.
    const here = local && headers['x-forwarded-for'] === undefined;
    if (!here && (path === '/api/open' || path === '/api/copy')) return FORBIDDEN;
    if (body.length > MAX_BODY_BYTES) return TOO_LARGE;
    if (
      path !== '/api/home' &&
      path !== '/api/refresh' &&
      path !== '/api/doc' &&
      path !== '/api/open' &&
      path !== '/api/copy'
    )
      return NOT_FOUND;
    const wanted: unknown = JSON.parse(body.toString('utf8'));
    if (path === '/api/open') {
      const { url: address } = wanted as { url?: unknown };
      if (!isWebAddress(address)) return BAD_REQUEST;
      open(address);
      return json({});
    }
    if (path === '/api/copy') {
      if (!copy) return NOT_FOUND;
      const { text } = wanted as { text?: unknown };
      if (typeof text !== 'string') return BAD_REQUEST;
      return json({ copied: await copy(text) });
    }
    return json(
      path === '/api/doc'
        ? await readDoc(wanted as WantedDoc)
        : await read(wanted as Wanted, path === '/api/refresh'),
    );
  };
}
