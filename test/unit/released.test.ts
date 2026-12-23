import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { getHarness, HARNESSES } from '../../src/core/harness';
import { hashText, isReleased, releasedVersions } from '../../src/core/released';
import { ENGINE_SRC, readProjectTemplate } from '../../src/core/templates';
import { addVersions, fingerprint, sectionOf } from '../tools/record-versions';

const read = (path: string): string => readFileSync(path, 'utf8');
const fromHere = (path: string): string => fileURLToPath(new URL(path, import.meta.url));

const committed = read(fromHere('../../src/core/releasedVersions.json'));

const current: [string, string][] = [
  ...HARNESSES.flatMap((name) => {
    const { hooks, hookDirectory, renderText } = getHarness(name);
    return hooks.map((hook): [string, string] => [
      `${hookDirectory}/${hook.filename}`,
      renderText(read(hook.source)),
    ]);
  }),
  ['scripts/roadmap-sync.mjs', read(ENGINE_SRC)],
  ...HARNESSES.map((name): [string, string] => {
    const { instructionsPath, renderText } = getHarness(name);
    const block = renderText(readProjectTemplate('claude-block.md'));
    return [instructionsPath, sectionOf(instructionsPath, block)!];
  }),
  ['Makefile', sectionOf('Makefile', readProjectTemplate('Makefile.block'))!],
];

const oldHook = read(fromHere('../fixtures/released/branch-guard-pre.sh'));
const claudePath = '.claude/hooks/branch-guard-pre.sh';
const codexPath = '.codex/hooks/branch-guard-pre.sh';

describe('the record of released versions', () => {
  it.each(current)('holds the current version of %s', (path, text) => {
    expect(
      releasedVersions(path),
      `${path} is not recorded: run npm run record-versions`,
    ).toContainEqual(fingerprint(text));
  });

  it.each([
    ['LF', oldHook],
    ['CRLF', oldHook.replaceAll('\n', '\r\n')],
  ])('recognises an old released hook with %s line endings', (_ending, text) => {
    expect(isReleased(claudePath, text)).toBe(true);
  });

  it('recognises neither an edited text nor a path it does not hold', () => {
    expect(isReleased(claudePath, oldHook.replace('flag=', 'flog='))).toBe(false);
    expect(isReleased('.claude/hooks/mine.sh', oldHook)).toBe(false);
  });

  it('recognises a text rendered for Codex only under the Codex path', () => {
    const rendered = getHarness('codex').renderText(oldHook);
    expect(rendered).not.toBe(oldHook);
    expect(isReleased(codexPath, rendered)).toBe(true);
    expect(isReleased(claudePath, rendered)).toBe(false);
  });
});

describe('addVersions', () => {
  it('gives the committed file when the record already holds every version', async () => {
    const versions = Object.fromEntries(current.map(([path, text]) => [path, [text]]));
    expect(await addVersions(JSON.parse(committed), versions)).toBe(committed);
  });

  it('keeps a hash that no version gives and adds a new version last', async () => {
    const written = await addVersions({ a: ['gone'] }, { a: ['new text\n'] });
    expect(JSON.parse(written).a).toEqual(['gone', expect.stringMatching(/^[0-9a-f]{64}$/)]);
  });

  it('keeps a section version that no version gives and adds a new one last', async () => {
    const part = (text: string) => ({ length: text.length, sha256: hashText(text) });
    const gone = { before: part('gone'), after: part('gone') };
    const written = await addVersions({ a: [gone] }, { a: ['head\n{{areas}}\ntail'] });
    expect(JSON.parse(written).a).toEqual([
      gone,
      { before: part('head\n'), after: part('\ntail') },
    ]);
  });
});
