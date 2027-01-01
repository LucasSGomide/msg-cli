import { realpathSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import MarkdownIt from 'markdown-it';
import { listHomes } from '../../core/homes';
import type { DocAnswer, WantedDoc } from '../shared/home';
import { recordedArtifact } from './docs';
import { isWebAddress } from './opener';

const tickBox = (done: boolean) =>
  `<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16v16H4z${done ? 'M8 12l3 3 5-6' : ''}"></path></svg>`;

/** The file, once its links are followed, when it is a doc of the home. Throws when it is not there. */
function docIn(home: string, file: string): string | undefined {
  const real = realpathSync(file);
  return real.startsWith(realpathSync(home) + path.sep) &&
    (path.extname(real) === '.md' || isDesign(real))
    ? real
    : undefined;
}

const isDesign = (file: string) => path.basename(file) === 'design.html';

/** The address of the artifact that the `state.json` beside a design records, if it is a web address. */
function artifactOf(design: string): string | undefined {
  const address = recordedArtifact(design);
  return isWebAddress(address) ? address : undefined;
}

/** Where a doc is, as the list at the left writes it. */
type Place = {
  home: string;
  file: string;
};

/** The doc a link of the doc at `file` leads to, if it leads to one. */
function linkedDoc({ home, file }: Place, href: string): string | undefined {
  try {
    const written = decodeURIComponent(href.split('#')[0]!);
    if (!written) return undefined;
    let target = path.resolve(path.dirname(file), written);
    if (statSync(target).isDirectory()) target = path.join(target, 'README.md');
    return docIn(home, target) ? target : undefined;
  } catch {
    return undefined;
  }
}

const markdown = new MarkdownIt({ linkify: true });

// Only a whole address: a name such as README.md would pass for a site of Moldova.
markdown.linkify.set({ fuzzyLink: false, fuzzyEmail: false });

// A link would lead the page away, so each is a button of the page or plain text.
markdown.core.ruler.push('links', ({ tokens, env }) => {
  for (const { children } of tokens) {
    let button = false;
    for (const token of children ?? []) {
      if (token.type === 'link_open') {
        const href = String(token.attrGet('href'));
        const doc = isWebAddress(href) ? undefined : linkedDoc(env as Place, href);
        const target = doc ?? (isWebAddress(href) ? href : undefined);
        button = target !== undefined;
        if (button) {
          token.tag = 'button';
          token.attrs = [
            ['type', 'button'],
            ['class', 'link'],
            ['data-action', doc ? 'open' : 'web'],
            ['data-path', target!],
          ];
          continue;
        }
      } else if (token.type !== 'link_close') continue;
      else if (button) {
        token.tag = 'button';
        continue;
      }
      token.type = 'text';
      token.content = '';
    }
  }
});

markdown.core.ruler.push('tick-boxes', ({ tokens, Token }) => {
  tokens.forEach(({ type, content, children }, index) => {
    const item = tokens[index - 2];
    const box = /^\[([ xX])\](?=\s|$)/.exec(content);
    if (type !== 'inline' || item?.type !== 'list_item_open' || !box) return;
    const done = box[1] !== ' ';
    const words = children![0]!;
    words.content = `${done ? 'Done:' : 'To do:'}${words.content.slice(box[0].length)}`;
    const picture = new Token('html_inline', '', 0);
    picture.content = tickBox(done);
    children!.unshift(picture);
    item.attrJoin('class', 'box');
  });
});

/** Reads one doc of a home. The path comes from the page, so it is checked once its links are followed. */
export function docReader(): (wanted: WantedDoc) => Promise<DocAnswer> {
  return async ({ home, path: asked }) => {
    try {
      const folder = listHomes().find((listed) => path.basename(listed) === home);
      if (folder === undefined) return {};
      const place: Place = { home: folder, file: path.resolve(folder, asked) };
      const file = docIn(place.home, place.file);
      if (!file) return {};
      const text = await readFile(file, 'utf8');
      return isDesign(file)
        ? { design: text, artifact: artifactOf(place.file) }
        : { html: markdown.render(text, place) };
    } catch {
      return {};
    }
  };
}
