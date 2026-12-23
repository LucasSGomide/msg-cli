import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { getHarness, HARNESSES } from '../../src/core/harness';
import { isReleased } from '../../src/core/released';
import { ENGINE_SRC } from '../../src/core/templates';
import { addVersions } from '../tools/record-versions';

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
];

const oldHook = read(fromHere('../fixtures/released/branch-guard-pre.sh'));
const claudePath = '.claude/hooks/branch-guard-pre.sh';
const codexPath = '.codex/hooks/branch-guard-pre.sh';

describe('the record of released versions', () => {
  it.each(current)('holds the current version of %s', (path, text) => {
    expect(isReleased(path, text), `${path} is not recorded: run npm run record-versions`).toBe(
      true,
    );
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
  it('gives the committed file when the record already holds every version', () => {
    const versions = Object.fromEntries(current.map(([path, text]) => [path, [text]]));
    expect(addVersions(JSON.parse(committed), versions)).toBe(committed);
  });

  it('keeps a hash that no version gives and adds a new version last', () => {
    const written = addVersions({ a: ['gone'] }, { a: ['new text\n'] });
    expect(JSON.parse(written).a).toEqual(['gone', expect.stringMatching(/^[0-9a-f]{64}$/)]);
  });
});
