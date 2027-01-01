import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { open } from '../../core/open';
import { DASHBOARD_DIR } from '../../core/templates';
import { readVersion } from '../../version';
import { MAX_BODY_BYTES, createApp } from './app';
import { wlCopy } from './clipboard';
import { docReader } from './doc';
import { gitFetcher, gitReader } from './git';
import { homeReader } from './home';

/** 127.0.0.1 alone, so nothing on the network can reach the server. */
const HOST = '127.0.0.1';

async function readBody(request: http.IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let kept = 0;
  for await (const chunk of request as AsyncIterable<Buffer>) {
    if (kept <= MAX_BODY_BYTES) {
      chunks.push(chunk);
      kept += chunk.length;
    }
  }
  return Buffer.concat(chunks).subarray(0, MAX_BODY_BYTES + 1);
}

/**
 * Serves the page until msg is stopped, and answers with its address. Rejects when it cannot have the port.
 * `given` is one more address that the page may be opened at, as a browser writes it in `Origin`.
 */
export async function serve(port: number, given?: string): Promise<string> {
  const asset = (name: string) => readFileSync(path.join(DASHBOARD_DIR, name));
  const assets = {
    'page.js': asset('page.js'),
    'page.css': asset('page.css'),
    'mermaid.js': asset('mermaid.js'),
  };
  const read = homeReader({
    version: readVersion(),
    now: () => new Date(),
    git: gitReader(),
    fetch: gitFetcher(),
  });
  const server = http.createServer().listen(port, HOST);
  await once(server, 'listening');
  const actual = (server.address() as AddressInfo).port;
  // Wayland takes a clipboard only from a window with the focus, which a page inside another program may not have.
  const copy = process.env.WAYLAND_DISPLAY ? wlCopy : undefined;
  const app = createApp({
    token: randomBytes(32).toString('hex'),
    origins: [`http://${HOST}:${actual}`, `http://localhost:${actual}`],
    given,
    assets,
    read,
    readDoc: docReader(),
    open,
    copy,
  });
  server.on('request', async (request, response) => {
    try {
      const { method = '', url = '', headers } = request;
      const answer = await app({ method, url, headers, body: await readBody(request) });
      response.writeHead(answer.status, answer.headers).end(answer.body);
    } catch {
      response.destroy();
    }
  });
  return `http://${HOST}:${actual}`;
}
