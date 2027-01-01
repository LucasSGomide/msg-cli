import { NOT_DRAWN } from '../shared/sentences';

/** What the page uses of the library `mermaid`. */
export interface Mermaid {
  initialize: (config: object) => void;
  render: (id: string, source: string) => Promise<{ svg: string }>;
}

/** A Mermaid block as the server formats it, with its source escaped. */
const BLOCK = /<pre><code class="language-mermaid">([\s\S]*?)<\/code><\/pre>/g;
const CHARACTERS: Record<string, string> = {
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&amp;': '&',
};
const unescaped = (text: string) =>
  text.replace(/&(?:lt|gt|quot|amp);/g, (entity) => CHARACTERS[entity]!);

/** Draws the Mermaid blocks in the text of a doc. The library is loaded by the first doc that has one. */
export function diagramDrawer(load: () => Promise<Mermaid>): (html: string) => Promise<string> {
  let library: Promise<Mermaid> | undefined;
  let drawn = 0;

  const loaded = () =>
    (library ??= load().then((mermaid) => {
      // Without `suppressErrorRendering`, the library leaves its own error picture at the end of the page.
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: 'strict',
        suppressErrorRendering: true,
      });
      return mermaid;
    }));

  async function diagram(block: string, source: string): Promise<string> {
    try {
      const { svg } = await (await loaded()).render(`diagram-${++drawn}`, unescaped(source));
      return `<div class="diagram">${svg}</div>`;
    } catch {
      return `<p>${NOT_DRAWN}</p>${block}`;
    }
  }

  return async (html) => {
    const diagrams = await Promise.all(
      Array.from(html.matchAll(BLOCK), ([block, source]) => diagram(block, source!)),
    );
    let next = 0;
    return html.replace(BLOCK, () => diagrams[next++]!);
  };
}
