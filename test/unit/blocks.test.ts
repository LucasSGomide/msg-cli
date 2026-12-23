import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { replaceSection } from '../../src/core/blocks';
import { CLAUDE_MARKERS, MAKEFILE_MARKERS, claudeBlock } from '../../src/core/description';
import { hashText, releasedVersions } from '../../src/core/released';

const current = claudeBlock(['naming']);
const released = releasedVersions('CLAUDE.md');
const old = readFileSync(
  fileURLToPath(new URL('../fixtures/released/claude-block.md', import.meta.url)),
  'utf8',
);

describe('replaceSection', () => {
  it('takes parts of two different released versions as edited', () => {
    const [oldBefore] = old.split('{{areas}}');
    const [, currentAfter] = current.split('`docs/naming.md`');
    const mixed = `${oldBefore}- mine${currentAfter}`;

    expect(replaceSection(mixed, CLAUDE_MARKERS, current, released)).toEqual({ state: 'edited' });
  });

  it('replaces an older Makefile section as a whole, and takes a changed line as edited', () => {
    const [START, END] = MAKEFILE_MARKERS;
    const section = (body: string): string => `${START}\n${body}\n${END}`;
    const older = section('sync:\n\told');
    const newer = section('sync:\n\tnew');
    const versions = [hashText(older), hashText(newer)];
    const replace = (text: string) =>
      replaceSection(text, MAKEFILE_MARKERS, `\n${newer}\n`, versions);

    expect(replace(`a:\n\n${older}\nb:`)).toEqual({
      state: 'updated',
      content: `a:\n\n${newer}\nb:`,
    });
    expect(replace(section('sync:\n\tmine'))).toEqual({ state: 'edited' });
  });

  it('takes a start marker with no end marker behind it as edited', () => {
    const [START, END] = CLAUDE_MARKERS;
    const content = `${END}\n${current.replace(END, '')}`;
    expect(content).toContain(START);

    expect(replaceSection(content, CLAUDE_MARKERS, current, released)).toEqual({ state: 'edited' });
  });
});
