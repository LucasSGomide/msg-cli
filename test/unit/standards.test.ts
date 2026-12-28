import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  brokenRules,
  citedIds,
  flagsOf,
  render,
  renderStandards,
  ruleIds,
  rulesPart,
  STANDARDS,
  stubStandards,
  valuesOf,
  type Choices,
  type Database,
  type Parts,
} from '../../src/core/standards';

const CHOICES: Choices = {
  parts: 'both',
  auth: true,
  database: 'neon',
  app: 'shop',
  region: 'us-east-1',
  stages: ['dev', 'production'],
};

const flags = (...names: string[]) => new Set(names);
const lines = (...text: string[]) => `${text.join('\n')}\n`;

describe('render', () => {
  it('keeps a block whose condition holds and drops the others, markers included', () => {
    const template = lines(
      'always',
      '<!-- when: api -->',
      'for an api',
      '<!-- end -->',
      '  <!-- when: web -->  ',
      'for a web app',
      '  <!-- end -->  ',
      'the end',
    );

    expect(render(template, flags('api'), {})).toBe(lines('always', 'for an api', 'the end'));
  });

  it.each([
    [
      ['api', 'auth'],
      ['outer', 'inner', 'after'],
    ],
    [['api'], ['outer', 'after']],
    [['auth'], []],
  ])('nests blocks, with %j on', (on, kept) => {
    const template = lines(
      'top',
      '<!-- when: api -->',
      'outer',
      '<!-- when: auth -->',
      'inner',
      '<!-- end -->',
      'after',
      '<!-- end -->',
    );

    expect(render(template, flags(...on), {})).toBe(lines('top', ...kept));
  });

  it.each([
    ['!auth', [], true],
    ['!auth', ['auth'], false],
    ['neon|dynamodb', ['dynamodb'], true],
    ['neon|dynamodb', ['api'], false],
    ['api auth', ['api', 'auth'], true],
    ['api auth', ['api'], false],
    ['web !auth', ['web'], true],
    ['web !auth', ['web', 'auth'], false],
    ['api neon|dynamodb', ['api', 'neon'], true],
  ])('reads the condition `%s` with %j on as %s', (condition, on, kept) => {
    const template = lines('top', `<!-- when: ${condition} -->`, 'block', '<!-- end -->');

    expect(render(template, flags(...on), {})).toBe(kept ? lines('top', 'block') : lines('top'));
  });

  it.each([
    ['an unknown flag', ['one', '<!-- when: mobile -->', 'x', '<!-- end -->'], /line 2\b.*mobile/],
    [
      'an unknown flag in a block that is dropped',
      ['<!-- when: web -->', '<!-- when: api|mobile -->', '<!-- end -->', '<!-- end -->'],
      /line 2\b.*mobile/,
    ],
    ['an end that closes no block', ['one', 'two', '<!-- end -->'], /line 3\b/],
    ['a block that is never closed', ['one', '<!-- when: api -->', 'x'], /line 2\b/],
  ])('throws for %s, naming the line', (_, template, message) => {
    expect(() => render(lines(...template), flags('api'), {})).toThrow(message);
  });

  it('fills the placeholders it is given', () => {
    const template = lines('{{app}} runs in {{region}}, on {{stages}}: {{stage_list}}. {{app}}.');

    expect(render(template, flags(), valuesOf(CHOICES))).toBe(
      lines('shop runs in us-east-1, on dev and production: `dev`, `production`. shop.'),
    );
  });

  it.each([
    [['production'], 'production', '`production`'],
    [
      ['dev', 'staging', 'production'],
      'dev, staging and production',
      '`dev`, `staging`, `production`',
    ],
  ])('writes the stages %j as prose and as code', (stages, prose, code) => {
    const values = valuesOf({ ...CHOICES, stages });

    expect(render(lines('{{stages}}|{{stage_list}}'), flags(), values)).toBe(
      lines(`${prose}|${code}`),
    );
  });

  it('throws for another placeholder left in the output, and not for one that was dropped', () => {
    const dropped = lines('<!-- when: web -->', '{{domain}}', '<!-- end -->', 'kept');

    expect(render(dropped, flags('api'), valuesOf(CHOICES))).toBe(lines('kept'));
    expect(() => render(lines('one', 'on {{domain}}'), flags(), valuesOf(CHOICES))).toThrow(
      /line 2\b.*domain/,
    );
  });

  it('leaves no gap where a block was, and ends with one newline', () => {
    const template = lines(
      '# Title',
      '',
      '<!-- when: web -->',
      '## Web',
      '',
      '<!-- end -->',
      '',
      '## Api',
      '',
      '<!-- when: web -->',
      'last',
      '<!-- end -->',
      '',
      '',
    );

    expect(render(template, flags(), {})).toBe('# Title\n\n## Api\n');
  });
});

describe('flagsOf', () => {
  it.each<[Parts, boolean, Database, string[]]>([
    ['both', true, 'neon', ['api', 'web', 'auth', 'neon', 'db']],
    ['api', false, 'dynamodb', ['api', 'dynamodb', 'db']],
    ['web', true, 'none', ['web', 'auth']],
    ['none', false, 'none', []],
  ])('gives %s, sign-in %s and %s the flags %j', (parts, auth, database, expected) => {
    const given = flagsOf({ ...CHOICES, parts, auth, database });

    expect([...given].sort()).toEqual([...expected].sort());
  });
});

describe('the rule ids of a doc', () => {
  const doc = lines(
    '# Architecture',
    '',
    'Cite a rule as `A-12`.',
    '',
    '- **A-1** One rule. See S-14 and N-3.',
    '  - **A-9** is not a rule of its own, and neither is SHA-1 or us-east-1.',
    '- **A-2** Another, after A-1.',
    '- **X-3** No doc has this letter.',
    '**A-4** Not a list item.',
  );

  it('are the ones a list item starts with, in order', () => {
    expect(ruleIds(doc)).toEqual(['A-1', 'A-2']);
  });

  it('are each named once among the ids the doc cites', () => {
    expect(citedIds(doc)).toEqual(['A-12', 'A-1', 'S-14', 'N-3', 'A-9', 'A-2', 'A-4']);
  });

  it('are not looked for in a code block, which defines and cites nothing', () => {
    const sample = lines('- **A-1** One.', '```md', '- **A-2** As S-9 says.', '```', 'See S-3.');

    expect(ruleIds(sample)).toEqual(['A-1']);
    expect(citedIds(sample)).toEqual(['A-1', 'S-3']);
  });

  it('are found again where the code block ends, and not at another fence inside it', () => {
    const sample = lines(
      '````md',
      '````sh',
      '- **A-2** As S-9 says.',
      '```',
      '````',
      '~~~',
      '```',
      'See S-8.',
      '~~~',
      '```npm test``` runs the tests, and opens no block.',
      '- **A-1** As S-3 says.',
    );

    expect(citedIds(sample)).toEqual(['A-1', 'S-3']);
  });

  it('are missing from a line that only starts like a rule', () => {
    const broken = lines(
      '- **A-1** A rule.',
      '- **A-2 A title.** The id is not alone.',
      '- **A-3**: No space after the id.',
      '* **A-4** Another bullet.',
      '- **a-5** A small letter.',
      '- **X-6** No doc has this letter.',
      '- **S3** The name of a service.',
      '- **UTF-8** The name of an encoding.',
      '  - **A-1** An indented item names a rule, and starts none.',
      '- **S12** No hyphen.',
      '- **S 13** A space for the hyphen.',
      '- **S_14** An underscore for it.',
      '- **S-015** A zero before the number.',
      '- **SS-16** Two letters.',
      '- **A4** The name of a paper size: the letter is not the one of this doc.',
    );

    const found = brokenRules(broken, 'S').map(({ line }) => line);
    expect(found).toEqual([2, 3, 4, 5, 6, 10, 11, 12, 13, 14]);
  });
});

describe('the stubs', () => {
  it('are four docs with a title and no rule', () => {
    const stubs = stubStandards();

    expect(Object.keys(stubs)).toEqual([...STANDARDS]);
    for (const name of STANDARDS) {
      expect(stubs[name], name).toMatch(/^# \S/);
      expect(ruleIds(stubs[name]), name).toEqual([]);
    }
  });
});

/** Every project `msg new` can start: a web app alone has no database. */
const STARTS = (['api', 'web', 'both'] as const).flatMap((parts) =>
  [true, false].flatMap((auth) =>
    (parts === 'web' ? (['none'] as const) : (['neon', 'dynamodb', 'none'] as const)).map(
      (database) => ({ parts, auth, database }),
    ),
  ),
);

describe.each(STARTS)('the standards of $parts, sign-in $auth, database $database', (start) => {
  const docs = renderStandards({ ...CHOICES, ...start });

  it('are each their own template, rendered for these choices', () => {
    const choices = { ...CHOICES, ...start };
    for (const name of STANDARDS) {
      const template = readFileSync(
        join(import.meta.dirname, '../../templates/standards', `${name}.md`),
        'utf8',
      );
      expect(docs[name], name).toBe(render(template, flagsOf(choices), valuesOf(choices)));
    }
  });

  it('leave no marker and no placeholder behind', () => {
    for (const name of STANDARDS) {
      expect(docs[name], name).not.toMatch(/<!--\s*(when\b|end\s*-->)/i);
      expect(docs[name], name).not.toMatch(/\{\{[\w-]+\}\}/);
    }
  });

  it('give every rule an id of its own', () => {
    const ids = STANDARDS.flatMap((name) => ruleIds(docs[name]));

    expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toEqual([]);
  });

  it('cite only rules they define', () => {
    const defined = new Set(STANDARDS.flatMap((name) => ruleIds(docs[name])));

    for (const name of STANDARDS) {
      const unknown = citedIds(rulesPart(docs[name])).filter((id) => !defined.has(id));
      expect(unknown, name).toEqual([]);
    }
  });

  it('start each doc with its title and keep it to 230 lines', () => {
    for (const name of STANDARDS) {
      expect(docs[name], name).toMatch(/^# \S/);
      expect(docs[name].trimEnd().split('\n').length, name).toBeLessThanOrEqual(230);
    }
  });
});
