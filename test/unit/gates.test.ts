import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { loadConfig } from '../../templates/scripts/roadmap-sync.mjs';
import {
  designGate,
  designProblems,
  ideaGate,
  itemGate,
  knownTo,
  reviewGate,
  tasksGate,
  validateGate,
  type Known,
} from '../../src/core/gates';
import { readItem, readTasks, type ItemDoc, type TaskDoc } from '../../src/core/item';
import { newState, type ItemState } from '../../src/core/state';

const DOC = 'docs/roadmap/03-share/README.md';
const PAGE = 'docs/roadmap/03-share/design.html';
const TASKS = 'docs/tasks/03-share';
const NOW = '2026-12-27T12:00:00.000Z';

const ITEM = `# 03 — Share a list by link

**Kind:** feature · **Depends on:** 01 · **Status:** planning

## Problem

Nobody can read a list without an account.

## User needs

- **UN1** As a list owner, I need to let someone read my list, so that I can share it.
- **UN2** As a reader, I need no account.

## Requirements

- **FR1** (UN1) The owner can create a link to a list.
- **FR2** (UN1, UN2) Anyone with the link can read the list.

## Out of scope

- Editing through a link.

## Design

## Rules

- A-12: the link is created by a command handler.

## Work

A new route, \`POST /lists/:id/links\`, written as S-4 asks.

## Decisions
`;

const TASK = `# 01 — Store the link

**Tier:** standard · **Depends on:** —

## Context

The link needs a token.

## Acceptance criteria

- [ ] (FR1) Creating a link stores a token that cannot be guessed.
- [ ] (FR1, FR2) (read) The token never appears in a log line.

## References

- The item, Rules and Work.
`;

const HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Share a list</title>
    <style>
      a { color: blue; }
    </style>
  </head>
  <body>
    <img src="data:image/png;base64,AAAA" alt="" />
    <a href="#top" title="go on > only=here">Turn it on = share</a>
  </body>
</html>
`;

/** The out of scope section, heading and all. */
const NO_SCOPE = '## Out of scope\n\n- Editing through a link.\n\n';

const KNOWN: Known = { rules: new Set(['A-12', 'S-4']), items: new Set(['01', '03']) };

let root: string;

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'msg-gates-')));
  vi.stubEnv('HOME', join(root, 'user'));
  vi.stubEnv('MSG_HOMES', join(root, 'homes'));
  vi.stubEnv('GIT_CONFIG_GLOBAL', join(root, 'gitconfig'));
  vi.stubEnv('GIT_CONFIG_NOSYSTEM', '1');
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(root, { recursive: true, force: true });
});

function write(path: string, text: string): string {
  const file = join(root, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
  return file;
}

const rel = (path: string) => path.slice(root.length + 1);

/** The item, with each `[from, to]` applied to its text. */
function item(...changes: [string | RegExp, string][]): ItemDoc {
  const text = changes.reduce((doc, [from, to]) => doc.replace(from, to), ITEM);
  return readItem(write(DOC, text), DOC);
}

/** The tasks of the folder, each file given by name with the changes to the valid task. */
function tasks(files: Record<string, [string | RegExp, string][]>): TaskDoc[] {
  for (const [name, changes] of Object.entries(files)) {
    const numbered = TASK.replace('# 01', `# ${name.slice(0, 2)}`);
    write(
      `${TASKS}/${name}`,
      changes.reduce((doc, [from, to]) => doc.replace(from, to), numbered),
    );
  }
  return readTasks(join(root, TASKS), rel);
}

/** Each problem names the file, is one line, and the list is as long as expected. */
function expectProblems(problems: string[], file: string, ...about: (string | RegExp)[]): void {
  expect(problems, problems.join('\n')).toHaveLength(about.length);
  about.forEach((part, index) => {
    expect(problems[index]).toContain(file);
    expect(problems[index]).not.toContain('\n');
    if (typeof part === 'string') expect(problems[index]).toContain(part);
    else expect(problems[index]).toMatch(part);
  });
}

describe('the idea gate', () => {
  it('finds nothing wrong with an item that holds what it asks for', () => {
    expect(ideaGate(item())).toEqual([]);
  });

  it('lets the out of scope section say nothing, and the ids skip a number', () => {
    const doc = item(['- Editing through a link.\n', ''], [/UN2/g, 'UN7'], ['**FR2**', '**FR9**']);

    expect(ideaGate(doc)).toEqual([]);
  });

  it.each([
    ['the problem has no text', [['Nobody can read a list without an account.\n', '']], 'Problem'],
    ['there is no problem section', [['## Problem\n', '']], 'Problem'],
    ['there is no out of scope section', [[NO_SCOPE, '']], 'Out of scope'],
    ['a user need is written twice', [['**UN2**', '**UN1**']], 'UN1'],
    ['a requirement is written twice', [['**FR2**', '**FR1**']], 'FR1'],
    ['a requirement names no user need', [['**FR1** (UN1)', '**FR1**']], 'FR1'],
    [
      'a requirement names a user need that is not there',
      [['(UN1, UN2)', '(UN1, UN2, UN5)']],
      'UN5',
    ],
    ['no requirement names a user need', [['(UN1, UN2)', '(UN1)']], 'UN2'],
    ['a list item under the user needs is not one', [['- **UN2** As', '- UN2 As']], /line 12\b/],
  ] as [string, [string, string][], string | RegExp][])('refuses when %s', (_, changes, about) => {
    const problems = ideaGate(item(...changes));

    // The need that lost its id is no longer named by a need: that is a second problem.
    expect(problems.length).toBeGreaterThan(0);
    expect(problems[0]).toContain(DOC);
    if (typeof about === 'string') expect(problems.join('\n')).toContain(about);
    else expect(problems.join('\n')).toMatch(about);
  });

  it('refuses an item with no user need and no requirement, once for each', () => {
    const doc = item([/- \*\*UN\d\*\* .*\n/g, ''], [/- \*\*FR\d\*\* .*\n/g, '']);

    expectProblems(ideaGate(doc), DOC, 'user need', 'requirement');
  });

  it('refuses a list item under the requirements that is not one', () => {
    const doc = item(
      ['- **FR2** (UN1, UN2)', '- FR2 (UN1, UN2)'],
      ['- **UN2** As a reader, I need no account.\n', ''],
    );

    expectProblems(ideaGate(doc), DOC, /line 16\b/);
  });

  it.each([
    ['indented', '  - **FR3** (UN1) The owner can revoke the link.'],
    ['indented by one space', ' - **FR3** (UN9) A link expires after a week.'],
    ['indented by a tab', '\t- **FR3** (UN1) The owner can revoke the link.'],
    ['written with a plus', '+ **FR3** (UN7) A link expires after a week.'],
    ['numbered', '1. **FR3** (UN7) A link expires after a week.'],
    ['numbered with a bracket', '2) **FR3** (UN7) A link expires after a week.'],
  ])('refuses a requirement that is %s, since it is not read as one', (_, line) => {
    const doc = item(['read the list.\n', `read the list.\n${line}\n`]);

    expectProblems(ideaGate(doc), DOC, /line 18\b/);
  });

  it('refuses a user need that is indented, since it is not read as one', () => {
    const doc = item(['- **UN2** As', ' - **UN2** As']);

    // The requirement that names it now names no user need: that is the second problem.
    expectProblems(ideaGate(doc), DOC, /line 12\b/, 'UN2');
  });

  it('lets a requirement run on to a second line, and hold a list below it', () => {
    const doc = item([
      'read the list.\n',
      'read the list\n  and cannot change it.\n  - A note with no id.\n  1. Another.\n',
    ]);

    expect(ideaGate(doc)).toEqual([]);
  });

  it('lists every problem it finds', () => {
    const doc = item(
      ['Nobody can read a list without an account.\n', ''],
      [NO_SCOPE, ''],
      ['**FR1** (UN1)', '**FR1** (UN8)'],
    );

    expectProblems(ideaGate(doc), DOC, 'Problem', 'UN8', 'Out of scope');
  });
});

describe('what a design page may hold', () => {
  const page = (from: string, to: string) => designProblems(HTML.replace(from, to), PAGE);

  it('lets a page through that is one file and runs nothing', () => {
    expect(designProblems(HTML, PAGE)).toEqual([]);
    expect(designProblems(`\n  <!DOCTYPE HTML>${HTML.slice(15)}`, PAGE)).toEqual([]);
  });

  it.each([
    ['it does not start with a doctype', '<!doctype html>\n', ''],
    ['something stands before its doctype', '<!doctype html>', '<p>x</p><!doctype html>'],
    ['it has no title', '<title>Share a list</title>', ''],
    ['it holds a script', '<body>', '<body><script>alert(1)</script>'],
    ['it holds a script, in capitals', '<body>', '<body><SCRIPT src="a.js"></SCRIPT>'],
    ['it holds an attribute that runs a script', '<body>', '<body onload="go()">'],
    [
      'it holds such an attribute after a quoted angle bracket',
      '<a href="#top"',
      '<a title=">" onClick = \'go()\' href="#top"',
    ],
    ['it holds a javascript: address', 'href="#top"', 'href="JavaScript:go()"'],
    ['it holds an iframe', '<body>', '<body><iframe srcdoc="x"></iframe>'],
    ['it holds an object', '<body>', '<body><object data="a.svg"></object>'],
    ['it holds an embed', '<body>', '<body><embed type="x">'],
    [
      'it sends the reader elsewhere',
      '<meta charset="utf-8" />',
      '<meta HTTP-EQUIV="Refresh" content="0; url=/x">',
    ],
    [
      'it loads an image from another place',
      'src="data:image/png;base64,AAAA"',
      'src="https://cdn.example/a.png"',
    ],
    ['it loads over http', 'src="data:image/png;base64,AAAA"', "src = 'http://cdn.example/a.png'"],
    [
      'it loads from an address with no scheme',
      'src="data:image/png;base64,AAAA"',
      'src=//cdn.example/a.png',
    ],
    [
      'it links a style sheet from another place',
      '<title>',
      '<link rel="stylesheet" href="https://fonts.example/css"><title>',
    ],
  ])('refuses a page when %s', (_, from, to) => {
    expectProblems(page(from, to), PAGE, '');
  });

  /** A page with no quote of its own, so that one written into it has no partner. */
  const bare = (body: string) =>
    designProblems(
      `<!doctype html><html><head><title>t</title></head><body>${body}</body></html>`,
      PAGE,
    );

  it.each([
    ['an attribute that runs a script', "<img src=x.png alt=it's onerror=alert(1)>", 'onerror'],
    ['such an attribute, after a double quote', '<p title=5" onclick=alert(1)>', 'onclick'],
    ['an image from another place', "<img alt=it's src=https://evil.example/x.png>", 'evil'],
    ['a refresh', "<meta name=d content=it's http-equiv=refresh>", 'refresh'],
  ])('refuses %s after a value that holds one quote', (_, body, about) => {
    expectProblems(bare(body), PAGE, about);
  });

  it.each([
    [
      'a style sheet from another place',
      '<link rel=stylesheet href=https://cdn.example/x.css>',
      'cdn.example',
    ],
    ['a refresh', '<meta http-equiv=refresh content=0>', 'refresh'],
  ])('refuses %s between two values that hold one quote each', (_, tag, about) => {
    expectProblems(bare(`<p title=it's>${tag}<p>it's</p>`), PAGE, about);
  });

  it('reads a quote inside a value with no quotes around it as part of the value', () => {
    expect(bare("<p title=d'once>x</p>")).toEqual([]);
    expect(bare('<p title=a="b>c" onclick=x></p>')).toEqual([]);
  });

  it('lets a link to another place through, and a style sheet of the folder', () => {
    expect(page('href="#top"', 'href="https://example.com"')).toEqual([]);
    expect(page('<title>', '<link rel="stylesheet" href="design.css"><title>')).toEqual([]);
  });

  it('lists every problem of a page', () => {
    const html = HTML.replace('<title>Share a list</title>', '').replace(
      '<body>',
      '<body><script></script><iframe></iframe>',
    );

    expect(designProblems(html, PAGE)).toHaveLength(3);
  });
});

describe('the design gate', () => {
  const page = () => ({ path: join(root, PAGE), file: PAGE });

  it('finds nothing wrong with a page that may be shown', () => {
    write(PAGE, HTML);

    expect(designGate(item(), page())).toEqual([]);
  });

  it('refuses when there is no page', () => {
    expectProblems(designGate(item(), page()), PAGE, '');
  });

  it('refuses a page of more than 300 KB, and takes one of exactly that', () => {
    const filler = (size: number) => `${HTML}${' '.repeat(size - Buffer.byteLength(HTML))}`;
    write(PAGE, filler(300 * 1024));
    expect(designGate(item(), page())).toEqual([]);

    write(PAGE, filler(300 * 1024 + 1));
    expectProblems(designGate(item(), page()), PAGE, '300');
  });

  it('passes on what the page may not hold', () => {
    write(PAGE, HTML.replace('<body>', '<body><script></script>'));

    expectProblems(designGate(item(), page()), PAGE, '');
  });

  it('asks for no page when the item has no screen', () => {
    expect(designGate(item(), undefined)).toEqual([]);
  });

  it('refuses an item with no Design section, where the line would go', () => {
    write(PAGE, HTML);
    const doc = item(['## Design\n', '']);

    expectProblems(designGate(doc, page()), DOC, 'Design');
    expectProblems(designGate(doc, undefined), DOC, 'Design');
  });
});

describe('the validate gate', () => {
  const page = () => ({ path: join(root, PAGE), file: PAGE });
  const state = (design: ItemState['steps']['design']): ItemState => ({
    ...newState('03', 'feature', NOW),
    steps: { idea: { done: NOW }, design },
  });

  it('finds nothing wrong when the design is a page that is there', () => {
    write(PAGE, HTML);

    expect(validateGate(item(), state({ done: NOW, file: 'design.html' }), page())).toEqual([]);
  });

  it('refuses when the design is none', () => {
    write(PAGE, HTML);
    const none = state({ done: NOW, none: 'no screen' });

    expectProblems(validateGate(item(), none, page()), PAGE, '');
  });

  it('refuses when no design is recorded', () => {
    write(PAGE, HTML);

    expectProblems(validateGate(item(), state(undefined), page()), PAGE, '');
  });

  it('refuses when the page is gone', () => {
    const recorded = state({ done: NOW, file: 'design.html' });

    expectProblems(validateGate(item(), recorded, page()), PAGE, '');
  });

  it('holds the page to the design gate again: it may have changed since', () => {
    write(PAGE, HTML.replace('<body>', '<body><script></script>'));
    const recorded = state({ done: NOW, file: 'design.html' });

    expect(validateGate(item(), recorded, page())).toEqual(designGate(item(), page()));
    expectProblems(validateGate(item(), recorded, page()), PAGE, 'script');
  });

  it('refuses an item with no Design section, where the stamp would go', () => {
    write(PAGE, HTML);
    const recorded = state({ done: NOW, file: 'design.html' });

    expectProblems(validateGate(item(['## Design\n', '']), recorded, page()), DOC, 'Design');
  });
});

describe('the item gate', () => {
  it('finds nothing wrong with an item that holds its rules and its work', () => {
    expect(itemGate(item(), KNOWN)).toEqual([]);
  });

  it('still holds the item to the idea gate', () => {
    const doc = item([NO_SCOPE, '']);

    expectProblems(itemGate(doc, KNOWN), DOC, 'Out of scope');
  });

  it.each([
    [
      'the rules have no text',
      [['- A-12: the link is created by a command handler.\n', '']],
      'Rules',
    ],
    ['the work has no text', [[/A new route.*\n/, '']], 'Work'],
    ['it cites a rule no standards doc defines', [['S-4', 'S-44']], 'S-44'],
    ['its rules name no rule', [['- A-12: the link', '- The link']], 'Rules'],
    [
      'it depends on a number that is no item',
      [['**Depends on:** 01', '**Depends on:** 01, 07']],
      '07',
    ],
    ['it depends on what is no number', [['**Depends on:** 01', '**Depends on:** auth']], 'auth'],
    ['it depends on itself', [['**Depends on:** 01', '**Depends on:** 03']], '03'],
  ] as [string, [string | RegExp, string][], string][])('refuses when %s', (_, changes, about) => {
    expectProblems(itemGate(item(...changes), KNOWN), DOC, about);
  });

  it('finds a rule id anywhere in the document', () => {
    const doc = item(['## Decisions\n', '## Decisions\n\n- 2026-12-27. Follow D-7? Yes.\n']);

    expectProblems(itemGate(doc, KNOWN), DOC, 'D-7');
  });

  it('asks for no rule when the standards docs define none', () => {
    const doc = item(['- A-12: the link', '- The link'], ['S-4', 'the stack doc']);

    expect(itemGate(doc, { ...KNOWN, rules: new Set() })).toEqual([]);
  });
});

describe('what a project knows', () => {
  it('is the rules its standards docs define, and the numbers of its items', () => {
    write('project.yml', 'standards:\n  naming: docs/naming.md\n  stack: docs/stack.md\n');
    write('docs/naming.md', '# Naming\n\n- **N-1** One rule.\n- **N-3** Another, like A-9.\n');
    write('docs/roadmap/README.md', '# Roadmap\n');
    write('docs/roadmap/02-first/README.md', '# 02 — First\n');
    write('docs/roadmap/11-second/README.md', '# 11 — Second\n');

    const known = knownTo(loadConfig(root));

    expect([...known.rules]).toEqual(['N-1', 'N-3']);
    expect([...known.items]).toEqual(['02', '11']);
  });

  it('reads the rule docs of a project made before the four standards docs', () => {
    write('project.yml', 'areas:\n  naming: docs/naming.md\n');
    write('docs/naming.md', '- **N-2** A rule.\n');

    expect([...knownTo(loadConfig(root)).rules]).toEqual(['N-2']);
  });
});

describe('the tasks gate', () => {
  const gate = (
    files: Record<string, [string | RegExp, string][]>,
    planning = true,
    doc = item(),
  ) => tasksGate(doc, KNOWN, { file: TASKS, tasks: tasks(files), planning });
  const second: [string, string][] = [['(FR1, FR2) (read)', '(FR2)']];

  it('finds nothing wrong with tasks that prove every requirement', () => {
    expect(
      gate({ '01-store.md': [], '02-show.md': [['Depends on:** —', 'Depends on:** 01']] }),
    ).toEqual([]);
  });

  it('still holds the item to the item gate', () => {
    const problems = gate({ '01-store.md': [] }, true, item([/A new route.*\n/, '']));

    expectProblems(problems, DOC, 'Work');
  });

  it('refuses a folder that holds no task', () => {
    expectProblems(gate({}), TASKS, '');
  });

  it.each([
    ['its tier is not one', [['**Tier:** standard', '**Tier:** huge']], 'huge'],
    ['its kind is not one', [['Depends on:** —', 'Depends on:** — · **Kind:** chore']], 'chore'],
    [
      'it depends on a task that is not in the folder',
      [['Depends on:** —', 'Depends on:** 09']],
      '09',
    ],
    ['it depends on itself', [['Depends on:** —', 'Depends on:** 01']], '01'],
    ['it has no context', [['The link needs a token.\n', '']], 'Context'],
    ['it has no references', [['- The item, Rules and Work.\n', '']], 'References'],
    [
      'a section is missing',
      [['## References\n\n- The item, Rules and Work.\n', '']],
      'References',
    ],
    [
      'it has one section more',
      [['## References', '## Technical details\n\nSome.\n\n## References']],
      'Technical details',
    ],
    [
      'its sections are in another order',
      [
        [/## Context[^]*?(?=## Acceptance)/, ''],
        ['## References', '## Context\n\nIt is.\n\n## References'],
      ],
      'Context',
    ],
    [
      'a criterion is ticked before anything is built',
      [['- [ ] (FR1) Creating', '- [x] (FR1) Creating']],
      /line 11\b/,
    ],
    [
      'it is a fix and no test proves it',
      [
        ['Depends on:** —', 'Depends on:** — · **Kind:** fix'],
        ['(FR1) Creating', '(FR1) (read) Creating'],
      ],
      'no criterion a test proves',
    ],
    ['a criterion names no requirement', [['- [ ] (FR1) Creating', '- [ ] Creating']], /line 11\b/],
    [
      'a criterion names a requirement that is not there',
      [['(FR1) Creating', '(FR1, FR7) Creating']],
      'FR7',
    ],
    ['its title and its file name carry two numbers', [['# 01 —', '# 04 —']], '04'],
    [
      'its context shows a criterion as an example',
      [
        [
          'The link needs a token.\n',
          'The link needs a token.\n\n```markdown\n## Acceptance criteria\n\n- [ ] (FR1) An example.\n```\n',
        ],
      ],
      /line 12\b/,
    ],
    [
      'its references hold a checkbox',
      [['Rules and Work.\n', 'Rules and Work.\n- [ ] Read the stack doc first.\n']],
      /line 17\b/,
    ],
  ] as [string, [string | RegExp, string][], string | RegExp][])(
    'refuses a task when %s',
    (_, changes, about) => {
      expectProblems(gate({ '01-store.md': changes }), `${TASKS}/01-store.md`, about);
    },
  );

  it('refuses a task whose criteria heading holds two spaces, which the engine does not read', () => {
    const problems = gate({
      '01-store.md': [['## Acceptance criteria', '##  Acceptance criteria']],
    });

    expect(problems.filter((problem) => problem.includes(`${TASKS}/01-store.md`))).not.toEqual([]);
  });

  it('refuses a task with no criterion', () => {
    const problems = gate({
      '01-store.md': [[/- \[ \] .*\n/g, '']],
      '02-show.md': [],
    });

    expectProblems(problems, `${TASKS}/01-store.md`, '');
  });

  it('refuses tasks that depend on each other in a circle, once', () => {
    const problems = gate({
      '01-store.md': [['Depends on:** —', 'Depends on:** 03']],
      '02-show.md': [['Depends on:** —', 'Depends on:** 01']],
      '03-send.md': [['Depends on:** —', 'Depends on:** 02']],
    });

    expectProblems(problems, TASKS, '');
  });

  it('refuses two tasks with one number', () => {
    const problems = gate({ '01-store.md': [], '01-show.md': [] });

    expectProblems(problems, `${TASKS}/01-store.md`, '01-show.md');
  });

  it('refuses when no criterion proves a requirement of the item', () => {
    const problems = gate({ '01-store.md': second.map(([from]) => [from, '(FR1)']) });

    expectProblems(problems, DOC, 'FR2');
  });

  it('lets a fix have a criterion that names no requirement, and still refuses one that is not there', () => {
    const fix: [string, string][] = [['Depends on:** —', 'Depends on:** — · **Kind:** fix']];

    expect(
      gate({ '01-store.md': [], '02-fix.md': [...fix, ['(FR1) Creating', 'Creating']] }),
    ).toEqual([]);
    expectProblems(
      gate({ '01-store.md': [], '02-fix.md': [...fix, ['(FR1) Creating', '(FR8) Creating']] }),
      `${TASKS}/02-fix.md`,
      'FR8',
    );
  });

  it('lets a criterion be ticked once the planning is over, when a fix is added later', () => {
    const built: [RegExp, string][] = [[/- \[ \]/g, '- [x]']];
    const fix: [string, string][] = [['Depends on:** —', 'Depends on:** — · **Kind:** fix']];

    expect(gate({ '01-store.md': built, '02-fix.md': fix }, false)).toEqual([]);
    expect(gate({ '01-store.md': built, '02-fix.md': fix }, true)).toHaveLength(2);
  });
});

describe('the review gate', () => {
  it('is the tasks gate again', () => {
    const folder = { file: TASKS, tasks: tasks({ '01-store.md': [] }), planning: true };
    expect(reviewGate(item(), KNOWN, folder)).toEqual([]);

    const broken = {
      ...folder,
      tasks: tasks({ '01-store.md': [['The link needs a token.\n', '']] }),
    };
    expect(reviewGate(item(), KNOWN, broken)).toEqual(tasksGate(item(), KNOWN, broken));
    expect(reviewGate(item(), KNOWN, broken)).toHaveLength(1);
  });
});
