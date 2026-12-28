import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DocError, loadConfig } from '../../templates/scripts/roadmap-sync.mjs';
import {
  afterTheBuild,
  findItem,
  listItems,
  nextItemNumber,
  nextTaskNumber,
  readItem,
  readItemOf,
  readTask,
  readTasks,
  sectionOf,
  setDesignLine,
  slugOf,
} from '../../src/core/item';

const ITEM = `# 03 — Share a list by link

**Kind:** hotfix · **Depends on:** 01, 02 · **Status:** planning

## Problem

Nobody can read a list without an account.

## User needs

- **UN1** As a list owner, I need to let someone read my list, so that I can share it.
- **UN3** As a reader, I need no account.
- UN4 is written without its bold id.

## Requirements

- **FR1** (UN1) The owner can create a link to a list.
- **FR2** (UN1, UN3) Anyone with the link can read the list
  and cannot change it.
- **FR3** Nobody asked for this one.
- A requirement with no id.

## Out of scope

- Editing through a link.

## Design

## Rules

\`\`\`md
## Not a section
\`\`\`

- A-12: the link is created by a command handler.

## Work

## Decisions
`;

const TASK = `# 02 — Store the link

**Tier:** heavy · **Depends on:** 01 · **Kind:** docs

## Context

- [ ] A box that is no criterion.

## Acceptance criteria

- [ ] (FR1) Creating a link stores a token that cannot be guessed.
- [x] (FR1, FR3) (read) The token never appears in a log line.
- [ ] The link is short.
- [ ] (read) The page says so.

## References

- A-12, S-4.
`;

let root: string;

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'msg-item-')));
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

const item = (text: string) => readItem(write('docs/roadmap/03-share/README.md', text));
const task = (text: string) => readTask(write('docs/tasks/03-share/02-store.md', text));

describe('readItem', () => {
  it('reads the number, the title and the header', () => {
    expect(item(ITEM)).toMatchObject({
      number: '03',
      title: 'Share a list by link',
      kind: 'hotfix',
      deps: ['01', '02'],
      status: 'planning',
    });
  });

  it('takes an item whose header names no kind as a feature, and a dash as no dependency', () => {
    const doc = item('# 03 — Share\n\n**Depends on:** — · **Status:** planning\n');

    expect(doc).toMatchObject({ kind: 'feature', deps: [] });
  });

  it('names the file as it was told to, or by its path', () => {
    const path = write('docs/roadmap/03-share/README.md', ITEM);

    expect(readItem(path).file).toBe(path);
    expect(readItem(path, 'docs/roadmap/03-share/README.md').file).toBe(
      'docs/roadmap/03-share/README.md',
    );
  });

  it('splits the document into its sections, and leaves a heading inside a code block alone', () => {
    const doc = item(ITEM);

    expect(doc.sections.map((section) => section.title)).toEqual([
      'Problem',
      'User needs',
      'Requirements',
      'Out of scope',
      'Design',
      'Rules',
      'Work',
      'Decisions',
    ]);
    expect(sectionOf(doc, 'Problem')?.text).toBe('Nobody can read a list without an account.');
    expect(sectionOf(doc, 'Rules')?.text).toContain('## Not a section');
    expect(sectionOf(doc, 'Work')?.text).toBe('');
    expect(sectionOf(doc, 'Wireframes')).toBeUndefined();
  });

  it('reads the user needs, each with the line it is on', () => {
    expect(item(ITEM).needs).toEqual([
      { id: 'UN1', line: 11 },
      { id: 'UN3', line: 12 },
    ]);
  });

  it('reads the requirements, each with the user needs it names', () => {
    expect(item(ITEM).requirements).toEqual([
      { id: 'FR1', needs: ['UN1'], line: 17 },
      { id: 'FR2', needs: ['UN1', 'UN3'], line: 18 },
      { id: 'FR3', needs: [], line: 20 },
    ]);
  });

  it('keeps the list items of those two sections that are neither', () => {
    expect(item(ITEM).strays).toEqual([
      { section: 'User needs', line: 13 },
      { section: 'Requirements', line: 21 },
    ]);
  });

  it('refuses a document the engine cannot read, as the engine does', () => {
    expect(() => item('Share a list by link\n')).toThrow(DocError);
  });
});

describe('afterTheBuild', () => {
  it('is the list that ends the Work section, below the line that says so', () => {
    const work = [
      '### The API',
      '',
      '- A new route.',
      '',
      'After the build:',
      '',
      '- Run the first deploy,',
      '  to a stage that is not production.',
      '- Open a link on a real phone.',
    ];
    const doc = item(ITEM.replace('## Work\n', `## Work\n\n${work.join('\n')}\n`));

    expect(afterTheBuild(doc)).toEqual([
      'Run the first deploy, to a stage that is not production.',
      'Open a link on a real phone.',
    ]);
    expect(afterTheBuild(item(ITEM))).toEqual([]);
  });

  it.each([
    ['text on the line itself', ['After the build: deploy it.', '', 'Read the log', 'once.']],
    ['a heading', ['### After the build', '', '- deploy it.', '', 'Read the log once.']],
    [
      'a part before another heading',
      ['**After the build:** deploy it.', '- Read the log once.', '', '### Notes', '', 'A note.'],
    ],
  ])('is each thing it names, also as %s', (_, lines) => {
    const work = ['After the build of the API, the web app starts.', '', ...lines];
    const doc = item(ITEM.replace('## Work\n', `## Work\n\n${work.join('\n')}\n`));

    expect(afterTheBuild(doc)).toEqual(['deploy it.', 'Read the log once.']);
  });
});

describe('setDesignLine', () => {
  const LINE = '**Design:** [design.html](design.html)';

  it('adds the line as the first of the section when it holds none', () => {
    const text = '# 03 — Share\n\n## Design\n\nOne line per screen.\n\n## Rules\n';

    expect(setDesignLine(text, LINE)).toBe(
      `# 03 — Share\n\n## Design\n\n${LINE}\n\nOne line per screen.\n\n## Rules\n`,
    );
  });

  it('adds it to an empty section, also when the section is the last', () => {
    expect(setDesignLine('## Design\n\n## Rules\n', LINE)).toBe(
      `## Design\n\n${LINE}\n\n## Rules\n`,
    );
    expect(setDesignLine('## Design\n', LINE)).toBe(`## Design\n\n${LINE}\n`);
  });

  it('rewrites the line that is there, and nothing else', () => {
    const text =
      '## Design\n\n**Design:** none. No screen.\n\nA note.\n\n## Rules\n\n**Design:** x\n';

    expect(setDesignLine(text, LINE)).toBe(
      `## Design\n\n${LINE}\n\nA note.\n\n## Rules\n\n**Design:** x\n`,
    );
  });

  it('writes a line that holds a dollar sign as it is', () => {
    expect(
      setDesignLine('## Design\n\n**Design:** old\n', '**Design:** none. Costs $1 & $&.'),
    ).toBe('## Design\n\n**Design:** none. Costs $1 & $&.\n');
  });

  it('is undefined when the document has no Design section', () => {
    expect(setDesignLine('# 03 — Share\n\n## Rules\n', LINE)).toBeUndefined();
  });
});

describe('readTask', () => {
  it('reads the number, the title and the header', () => {
    expect(task(TASK)).toMatchObject({
      number: '02',
      title: 'Store the link',
      tier: 'heavy',
      kind: 'docs',
      deps: ['01'],
    });
  });

  it('takes a missing tier as standard and a missing kind as code', () => {
    expect(task('# 02 — Store\n\n**Depends on:** —\n')).toMatchObject({
      tier: 'standard',
      kind: 'code',
      deps: [],
    });
  });

  it('reads its sections in the order they are written', () => {
    expect(task(TASK).sections.map((section) => section.title)).toEqual([
      'Context',
      'Acceptance criteria',
      'References',
    ]);
  });

  it('reads each box under the acceptance criteria, and no other box', () => {
    expect(task(TASK).criteria).toEqual([
      { line: 11, ticked: false, requirements: ['FR1'], read: false },
      { line: 12, ticked: true, requirements: ['FR1', 'FR3'], read: true },
      { line: 13, ticked: false, requirements: [], read: false },
      { line: 14, ticked: false, requirements: [], read: true },
    ]);
    expect(task(TASK).strayBoxes).toEqual([7]);
  });
});

describe('readTasks', () => {
  it('reads the numbered files of a folder by number, and not its README', () => {
    write('docs/tasks/03-share/README.md', '# 03 — Share\n');
    write('docs/tasks/03-share/10-last.md', TASK.replace('# 02', '# 10'));
    write('docs/tasks/03-share/02-store.md', TASK);
    const folder = join(root, 'docs/tasks/03-share');

    const tasks = readTasks(folder, (path) => path.slice(root.length + 1));

    expect(tasks.map(({ number, file }) => [number, file])).toEqual([
      ['02', 'docs/tasks/03-share/02-store.md'],
      ['10', 'docs/tasks/03-share/10-last.md'],
    ]);
  });

  it('reads nothing from a folder that does not exist', () => {
    expect(readTasks(join(root, 'docs/tasks/03-share'))).toEqual([]);
  });
});

describe('slugOf', () => {
  it.each([
    ['Share a list by link', 'share-a-list-by-link'],
    ["  Keep every workflow's state — in code!  ", 'keep-every-workflow-s-state-in-code'],
    ['Autenticação e sessão: año, café', 'autenticacao-e-sessao-ano-cafe'],
    ['!!!', ''],
  ])('writes %j as %j', (title, slug) => {
    expect(slugOf(title)).toBe(slug);
  });

  it('cuts a long title at a dash, to 50 characters at most', () => {
    const slug = slugOf('Send the weekly summary of every shared list to each of its owners');

    expect(slug).toBe('send-the-weekly-summary-of-every-shared-list-to');
    expect(slugOf(`${'x'.repeat(60)} tail`)).toBe('x'.repeat(50));
  });
});

describe('the items of a project', () => {
  function project(): ReturnType<typeof loadConfig> {
    write('project.yml', 'structure:\n  roadmap: docs/roadmap/\n  tasks: docs/tasks/\n');
    write('docs/roadmap/README.md', '# Roadmap\n');
    write('docs/roadmap/02-first/README.md', '# 02 — First\n\n**Status:** planning\n');
    write('docs/roadmap/10-second/README.md', '# 10 — Second\n\n**Status:** planning\n');
    write('docs/roadmap/11-empty/notes.md', 'no document');
    return loadConfig(root);
  }

  it('are the numbered folders of the roadmap that hold a document, by number', () => {
    expect(listItems(project())).toEqual([
      {
        number: '02',
        slug: '02-first',
        folder: join(root, 'docs/roadmap/02-first'),
        doc: join(root, 'docs/roadmap/02-first/README.md'),
        tasks: join(root, 'docs/tasks/02-first'),
      },
      expect.objectContaining({ number: '10', slug: '10-second' }),
    ]);
  });

  it('are found by number, written with or without its zero', () => {
    const cfg = project();

    expect(findItem(cfg, '2').slug).toBe('02-first');
    expect(findItem(cfg, '02').slug).toBe('02-first');
    expect(findItem(cfg, '010').slug).toBe('10-second');
  });

  it('are read with the name the project calls their document', () => {
    const cfg = project();

    expect(readItemOf(cfg, findItem(cfg, '02'))).toMatchObject({
      number: '02',
      title: 'First',
      file: 'docs/roadmap/02-first/README.md',
    });
  });

  it('give the next item one more than the highest number used in any planning folder', () => {
    const cfg = project();
    expect(nextItemNumber(cfg)).toBe('12');

    write('docs/tasks/14-gone/01-task.md', '');
    expect(nextItemNumber(cfg)).toBe('15');

    write('docs/explorations/20-idea.md', '');
    expect(nextItemNumber(cfg)).toBe('21');

    write('docs/ditched/99-no.md', '');
    expect(nextItemNumber(cfg)).toBe('100');
  });

  it('give the next task one more than the highest number in its folder', () => {
    const folder = join(root, 'docs/tasks/02-first');
    expect(nextTaskNumber(folder)).toBe('01');

    write('docs/tasks/02-first/README.md', '');
    write('docs/tasks/02-first/01-a.md', '');
    write('docs/tasks/02-first/04-b.md', '');
    expect(nextTaskNumber(folder)).toBe('05');
    // A task the build knew keeps its number, also once its file is gone.
    expect(nextTaskNumber(folder, ['01', '07'])).toBe('08');
  });
});
