import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { FIRST_ITEM_TITLE, firstItemDoc } from '../../src/core/first-item';
import { itemGate, type Known } from '../../src/core/gates';
import { afterTheBuild, readItem, sectionOf, type ItemDoc } from '../../src/core/item';
import { renderStandards, ruleIds, STANDARDS, type Choices } from '../../src/core/standards';

const DOC = 'docs/roadmap/01-build-the-working-repository/README.md';
const PROJECT = { app: 'shop', region: 'us-east-1', stages: ['dev', 'production'] };

/** Every project `msg new` can start: a web app alone has no database. */
const STARTS = (['api', 'web', 'both'] as const).flatMap((parts) =>
  [true, false].flatMap((auth) =>
    (parts === 'web' ? (['none'] as const) : (['neon', 'dynamodb', 'none'] as const)).map(
      (database) => ({ parts, auth, database }),
    ),
  ),
);

let root: string;

beforeAll(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'msg-first-item-')));
  vi.stubEnv('HOME', join(root, 'user'));
  vi.stubEnv('MSG_HOMES', join(root, 'homes'));
  vi.stubEnv('GIT_CONFIG_GLOBAL', join(root, 'gitconfig'));
  vi.stubEnv('GIT_CONFIG_NOSYSTEM', '1');
});

afterAll(() => {
  vi.unstubAllEnvs();
  rmSync(root, { recursive: true, force: true });
});

/** The first item of a project, read the way a gate reads it. */
function firstItem(choices: Choices): ItemDoc {
  const file = join(root, `${choices.parts}-${choices.auth}-${choices.database}`, DOC);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, firstItemDoc(choices, '01'));
  return readItem(file, DOC);
}

/** What the project of those choices holds: the rules its four standards docs define, and the item. */
function knownTo(choices: Choices): Known {
  const docs = renderStandards(choices);
  return {
    rules: new Set(STANDARDS.flatMap((name) => ruleIds(docs[name]))),
    items: new Set(['01']),
  };
}

describe.each(STARTS)('the first item of $parts, sign-in $auth, database $database', (start) => {
  const choices: Choices = { ...PROJECT, ...start };

  it('passes the item gate of the project it is written for', () => {
    expect(itemGate(firstItem(choices), knownTo(choices))).toEqual([]);
  });

  it('is a setup item being planned, titled as msg titles it', () => {
    expect(firstItem(choices)).toMatchObject({
      number: '01',
      title: FIRST_ITEM_TITLE,
      kind: 'setup',
      deps: [],
      status: 'planning',
    });
  });

  it('leaves no marker and no placeholder behind', () => {
    const { text } = firstItem(choices);

    expect(text).not.toMatch(/<!--/);
    expect(text).not.toMatch(/\{\{|\}\}/);
  });

  it('names the package of each part the project has, and of no other', () => {
    const { text } = firstItem(choices);

    expect(text.includes('packages/api')).toBe(start.parts !== 'web');
    expect(text.includes('packages/web')).toBe(start.parts !== 'api');
  });

  it('ends its Work with what is left for a person, where the report of the build reads it', () => {
    const item = firstItem(choices);

    expect(afterTheBuild(item).some((line) => line.includes('pnpm stage:deploy'))).toBe(true);
    expect(item.sections.map(({ title }) => title).slice(-2)).toEqual(['Work', 'Decisions']);
  });

  it('says the item has no design, and why, on the line msg keeps for it', () => {
    const [line] = sectionOf(firstItem(choices), 'Design')!.lines.filter((text) => text !== '');

    expect(line).toMatch(/^\*\*Design:\*\* none\. \S/);
  });
});
