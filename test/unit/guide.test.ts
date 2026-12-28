import { readdirSync, readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { GUIDE, SKILLS_DIR } from '../../src/core/templates';
import { STEPS } from '../../src/core/state';
import { USAGE } from '../../src/usage';

const page = readFileSync(GUIDE, 'utf8');
const code = [...page.matchAll(/<code[^>]*>(.*?)<\/code>/gs)].map((found) => found[1]!);
const named = (pattern: RegExp) => [
  ...new Set(code.flatMap((text) => [...text.matchAll(pattern)].map((found) => found[1]!))),
];

/** The page is written by hand, so these keep it true to the msg it ships with. */
describe('the page msg guide opens', () => {
  it('names every skill of the plugin, and no other', () => {
    expect(named(/\/msg:([a-z-]+)/g).sort()).toEqual(readdirSync(SKILLS_DIR).sort());
  });

  it('names only commands msg has', () => {
    const commands = named(/(?:^|\s)msg ([a-z][a-z-]*)/g);
    expect(commands).toContain('status');
    for (const command of commands) expect(USAGE).toMatch(new RegExp(`^  msg ${command}\\b`, 'm'));
  });

  it('names only options msg has', () => {
    const options = code
      .filter((text) => text.startsWith('msg '))
      .flatMap((text) => text.match(/--[a-z-]+/g) ?? []);
    expect(options).toContain('--retry');
    for (const option of options) expect(USAGE).toContain(option);
  });

  it('shows every step of an item, in order', () => {
    const shown = [...page.matchAll(/data-step="(\w+)"/g)].map((found) => found[1]);
    expect(shown).toEqual([...STEPS, 'ship']);
  });

  it('loads nothing from the network', () => {
    expect(page).not.toMatch(/(?:src|href)="(?!#)|url\(|@import|fetch\(/);
  });
});
