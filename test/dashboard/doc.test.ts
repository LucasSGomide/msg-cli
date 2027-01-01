import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { newState, writeState } from '../../src/core/state';
import { docReader } from '../../src/dashboard/server/doc';
import { isWebAddress } from '../../src/dashboard/server/opener';

let root: string;
let home: string;

function write(file: string, text: string) {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), text);
}

beforeEach(() => {
  root = mkdtempSync(path.join(os.tmpdir(), 'msg-homes-doc-'));
  home = path.join(root, 'homes', 'work');
  vi.stubEnv('MSG_HOMES', path.join(root, 'homes'));
  write('homes/work/home.yml', 'name: made-up\n');
  write('homes/work/fields/doc.md', '# A doc');
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(root, { recursive: true, force: true });
});

const read = (asked: string, from = 'work') => docReader()({ home: from, path: asked });

async function formatted(text: string) {
  write('homes/work/fields/doc.md', text);
  return (await read('fields/doc.md')).html!;
}

it('formats the text of a doc, named from the home or by its full path in it', async () => {
  for (const asked of ['fields/doc.md', path.join(home, 'fields', 'doc.md')])
    expect(await read(asked), asked).toEqual({ html: '<h1>A doc</h1>\n' });
});

it('draws a tick box as a picture, with its state in words', async () => {
  const html = await formatted('- [x] `one`\n- [ ] two\n- [three] four\n- `[ ] five`\n');
  expect(html).not.toContain('<input');
  expect(html.match(/<svg/g)).toHaveLength(2);
  expect(
    html
      .replace(/<[^>]*>/g, '')
      .trim()
      .split('\n'),
  ).toEqual(['Done: one', 'To do: two', '[three] four', '[ ] five']);
});

it('shows the HTML in a doc as text', async () => {
  const html = await formatted(
    '<script>a()</script>\n\n- [ ] an <img src="x" onerror="a()"> image\n',
  );
  expect(html).not.toMatch(/<(script|img)/);
  expect(html).toContain('&lt;script&gt;a()&lt;/script&gt;');
});

const opens = (file: string, words: string) =>
  `<button type="button" class="link" data-action="open" data-path="${path.join(home, file)}">${words}</button>`;
const browses = (url: string, words = url) =>
  `<button type="button" class="link" data-action="web" data-path="${url}">${words}</button>`;

it('makes a link to a doc of the home, or to a folder with a README.md, open that doc', async () => {
  write('homes/work/fields/a b.md', '');
  write('homes/work/fields/items/03/README.md', '');
  write('homes/work/crops/doc.md', '');
  write('homes/work/fields/items/03/design.html', '');
  const html = await formatted(
    '[one](a%20b.md) [two](items/03/#part) [three](../crops/doc.md#part) [four](items/03/design.html#part)',
  );
  expect(html).toBe(
    `<p>${opens('fields/a b.md', 'one')} ${opens('fields/items/03/README.md', 'two')} ${opens('crops/doc.md', 'three')} ${opens('fields/items/03/design.html', 'four')}</p>\n`,
  );
});

it('makes a web address open in the browser, written as a link or bare in the text', async () => {
  const html = await formatted(
    '[site](https://a.example/x) http://b.example/y README.md c.example',
  );
  expect(html).toBe(
    `<p>${browses('https://a.example/x', 'site')} ${browses('http://b.example/y')} README.md c.example</p>\n`,
  );
});

it('shows any other link as plain text', async () => {
  write('outside.md', '');
  write('homes/work/fields/other.html', '');
  write('homes/work/fields/state.json', '{}');
  write('homes/work/fields/empty/notes.md', '');
  symlinkSync(path.join(root, 'outside.md'), path.join(home, 'fields', 'out.md'));
  const refused = [
    '../../../outside.md',
    'out.md',
    'other.html',
    'state.json',
    'empty',
    'gone.md',
    '#part',
    'mailto:a@b.example',
    'ftp://b.example',
    '//b.example/x',
    '%FF.md',
  ];
  for (const link of refused)
    expect(await formatted(`[words](${link})`), link).toBe('<p>words</p>\n');
  expect(await formatted('[words](javascript:a)')).not.toMatch(/<(a|button)\b/);
});

it('gives no doc for a path that leads out of the home, nor for a file of another kind in it', async () => {
  write('outside.md', 'secret');
  write('homes/own/doc.md', 'secret');
  write('homes/own/fields/doc.md', 'secret');
  write('homes/work-2/doc.md', 'secret');
  write('homes/work/fields/state.json', '{}');
  symlinkSync(path.join(root, 'outside.md'), path.join(home, 'file.md'));
  symlinkSync(path.join(root, 'homes', 'own'), path.join(home, 'folder'));
  symlinkSync(path.join(home, 'fields', 'state.json'), path.join(home, 'state.md'));
  const refused = [
    '../../outside.md',
    'fields/../../own/doc.md',
    '../work-2/doc.md',
    path.join(root, 'outside.md'),
    'file.md',
    'folder/doc.md',
    'fields/state.json',
    'state.md',
  ];
  for (const asked of refused) expect(await read(asked), asked).toEqual({});
  write('home.yml', '');
  write('homes/work/fields/home.yml', '');
  for (const from of ['own', '..', 'work/fields', home])
    expect(await read('fields/doc.md', from), from).toEqual({});
});

it('answers a doc that is no longer there with none', async () => {
  expect(await read('fields/gone.md')).toEqual({});
});

it('gives a design as it is, with the address of its artifact when the item records one', async () => {
  const design = '<!doctype html><style>b{color:red}</style><b>Drawn</b>';
  write('homes/work/fields/07/design.html', design);
  const recorded = (artifact: string) =>
    writeState(path.join(home, 'fields', '07'), {
      ...newState('07', 'feature', '2026-12-28'),
      steps: { design: { done: '2026-12-29', file: 'design.html', artifact } },
    });
  expect(await read('fields/07/design.html')).toEqual({ design });
  write('homes/work/fields/07/state.json', 'no JSON');
  expect(await read('fields/07/design.html')).toEqual({ design });
  recorded('file:///etc');
  expect(await read('fields/07/design.html')).toEqual({ design });
  recorded('https://claude.ai/artifact/x#page-y');
  expect(await read('fields/07/design.html')).toEqual({
    design,
    artifact: 'https://claude.ai/artifact/x#page-y',
  });
});

it('counts only an address that starts with http:// or https:// as a web address, in any case of letters', () => {
  for (const url of ['http://a.example', 'HTTPS://a.example', 'HtTp://a.example/x'])
    expect(isWebAddress(url), url).toBe(true);
  for (const url of [
    'https:a.example',
    '//a.example',
    'ftp://a.example',
    'file:///etc',
    ' https://a.example',
    'https://',
    undefined,
  ])
    expect(isWebAddress(url), String(url)).toBe(false);
});
