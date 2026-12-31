import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Plain JS, checked under tsconfig.js.json rather than this project.
import * as engine from '../../templates/scripts/roadmap-sync.mjs';

const {
  checkboxState,
  deriveStatuses,
  loadConfig,
  loadRoadmap,
  parseDeps,
  parseHeader,
  parseSimpleYaml,
  replaceField,
  splitLines,
  taskStatus,
  validate,
} = engine as Record<string, any>;

// The engine reads no home and runs no git. The tests still keep both away from
// whoever runs them, like every other test here.
let sandbox: string;

beforeEach(() => {
  sandbox = mkdtempSync(join(tmpdir(), 'msg-engine-env-'));
  vi.stubEnv('HOME', join(sandbox, 'user'));
  vi.stubEnv('MSG_HOMES', join(sandbox, 'homes'));
  vi.stubEnv('GIT_CONFIG_GLOBAL', join(sandbox, 'gitconfig'));
  vi.stubEnv('GIT_CONFIG_NOSYSTEM', '1');
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(sandbox, { recursive: true, force: true });
});

describe('splitLines', () => {
  it('drops the trailing empty element, like Python splitlines', () => {
    expect(splitLines('a\nb\n')).toEqual(['a', 'b']);
    expect(splitLines('a\nb')).toEqual(['a', 'b']);
    expect(splitLines('')).toEqual([]);
    expect(splitLines('\n')).toEqual(['']);
  });
});

describe('checkboxState', () => {
  it('reads a ticked, an open and a missing checkbox, whatever the case of the x', () => {
    expect(checkboxState('- [x] done')).toBe('x');
    expect(checkboxState('  - [X] done')).toBe('x');
    expect(checkboxState('- [ ] open')).toBe(' ');
    expect(checkboxState('- plain bullet')).toBeNull();
    expect(checkboxState('## Acceptance criteria')).toBeNull();
  });
});

describe('parseSimpleYaml', () => {
  it('reads scalars, one level of nesting and flow lists', () => {
    const raw = parseSimpleYaml(
      [
        '# a leading comment',
        'msg_version: 1.0.0',
        '',
        'structure:',
        '  roadmap: docs/roadmap/',
        '  tasks: docs/tasks/',
        '',
        'tags: [one, two, three]',
        'quoted: "value"',
        'command: sh -c "npm test"',
      ].join('\n'),
    );

    expect(raw.get('msg_version')).toBe('1.0.0');
    expect(raw.get('quoted')).toBe('value');
    expect(raw.get('command')).toBe('sh -c "npm test"');
    expect(raw.get('tags')).toEqual(['one', 'two', 'three']);
    expect([...raw.get('structure')]).toEqual([
      ['roadmap', 'docs/roadmap/'],
      ['tasks', 'docs/tasks/'],
    ]);
  });

  it('strips an inline comment but keeps a hash that is not one', () => {
    const raw = parseSimpleYaml(['a: value # trailing', 'b: value#nospace'].join('\n'));
    expect(raw.get('a')).toBe('value');
    expect(raw.get('b')).toBe('value#nospace');
  });

  it('splits on the first colon only', () => {
    const raw = parseSimpleYaml('sync: make roadmap-sync: extra');
    expect(raw.get('sync')).toBe('make roadmap-sync: extra');
  });

  it('accepts a tab-indented nested key', () => {
    const raw = parseSimpleYaml('areas:\n\tNaming: docs/naming.md');
    expect([...raw.get('areas')]).toEqual([['Naming', 'docs/naming.md']]);
  });

  it('preserves the written order of a block', () => {
    const raw = parseSimpleYaml('areas:\n  10: a.md\n  2: b.md\n  1: c.md');
    // Integer-like keys would reorder in a plain object; Maps do not.
    expect([...raw.get('areas').keys()]).toEqual(['10', '2', '1']);
  });
});

describe('parseDeps', () => {
  it('treats an em dash, a hyphen and blank as no dependencies', () => {
    expect(parseDeps('—')).toEqual([]);
    expect(parseDeps('-')).toEqual([]);
    expect(parseDeps('  ')).toEqual([]);
    expect(parseDeps('')).toEqual([]);
  });

  it('keeps the numbers as written', () => {
    expect(parseDeps('01, 02')).toEqual(['01', '02']);
    expect(parseDeps('01,,03 ')).toEqual(['01', '03']);
  });
});

describe('replaceField', () => {
  it('preserves the trailing space that separates it from the next field', () => {
    const line = '**Status:** not-started · **Estimate:** 8';
    expect(replaceField(line, 'Status', 'done')).toBe('**Status:** done · **Estimate:** 8');
  });

  it('adds no trailing space when the field ends the line', () => {
    expect(replaceField('**Status:** not-started', 'Status', 'done')).toBe('**Status:** done');
  });

  it('replaces only the first occurrence', () => {
    const text = '**Status:** a\n**Status:** b';
    expect(replaceField(text, 'Status', 'z')).toBe('**Status:** z\n**Status:** b');
  });

  it('treats $ in the value as literal', () => {
    expect(replaceField('**Note:** old', 'Note', '$& $1 $$')).toBe('**Note:** $& $1 $$');
  });
});

describe('deriveStatuses', () => {
  const item = (status: string, ticked: number, total: number) => ({
    number: 1,
    status,
    text: `# 01 — Item\n\n**Depends on:** — · **Status:** ${status}\n`,
    tasks: [{ ticked, total }],
  });
  const derive = (entry: ReturnType<typeof item>) => {
    const changes = deriveStatuses(new Map([[1, entry]]));
    return { changes, status: entry.status, text: entry.text };
  };

  it('takes the status of an item from its tasks', () => {
    const started = derive(item('not-started', 1, 3));
    expect(started.changes).toEqual(['roadmap 01 not-started -> in-progress']);
    expect(started.status).toBe('in-progress');
    expect(started.text).toContain('**Status:** in-progress\n');

    expect(derive(item('in-progress', 3, 3)).status).toBe('done');
    expect(derive(item('done', 0, 3)).status).toBe('not-started');
  });
});

describe('validate', () => {
  const item = (number: number, status: string, extra: Record<string, unknown> = {}) => ({
    number,
    slug: `0${number}-item`,
    kind: 'feature',
    status,
    deps: [],
    tasks: [],
    ...extra,
  });
  const problemsOf = (...list: Array<ReturnType<typeof item>>) => {
    const problems: string[] = [];
    const nameOf = ({ slug }: { slug: string }) => slug;
    validate(new Map(list.map((i) => [i.number, i])), problems, nameOf);
    return problems;
  };

  it('reports a finished item that depends on one being planned', () => {
    expect(problemsOf(item(1, 'planning'), item(2, 'done', { deps: ['01'] }))).toEqual([
      '02-item: done, but 01 is not',
    ]);
  });
});

describe('taskStatus', () => {
  it('is done only when every criterion is ticked', () => {
    expect(taskStatus({ ticked: 3, total: 3 })).toBe('done');
    expect(taskStatus({ ticked: 1, total: 3 })).toBe('in-progress');
    expect(taskStatus({ ticked: 0, total: 3 })).toBe('not-started');
  });

  it('is not done with no criteria at all', () => {
    expect(taskStatus({ ticked: 0, total: 0 })).toBe('not-started');
  });
});

// A roadmap item is now the folder `docs/roadmap/NN-slug/`, and its document is
// the `README.md` inside it. These touch the filesystem because `parseHeader`
// and `loadRoadmap` read real files — everything above this line is pure.
describe('parseHeader label', () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  it('names the doc by its label, not its filename, in an error message', () => {
    const dir = mkdtempSync(join(tmpdir(), 'msg-header-'));
    dirs.push(dir);
    const path = join(dir, 'README.md');
    writeFileSync(path, 'not a title line\n', 'utf8');

    // Without a label the message would just say `README.md`, which is useless
    // when every roadmap item's doc is named that.
    expect(() => parseHeader(path)).toThrow(/^README\.md: first line is not/);
    expect(() => parseHeader(path, '01-slug')).toThrow(/^01-slug: first line is not/);
  });
});

describe('loadRoadmap folder shape', () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  const project = () => {
    const dir = mkdtempSync(join(tmpdir(), 'msg-roadmap-'));
    dirs.push(dir);
    mkdirSync(join(dir, 'docs', 'roadmap'), { recursive: true });
    return dir;
  };

  const item = (dir: string, slug: string, header: string) => {
    const folder = join(dir, 'docs', 'roadmap', slug);
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, 'README.md'), `# ${header}\n\n## Context\n\n- x.\n`, 'utf8');
  };

  it('reads NN-slug/README.md, with slug = folder and path = the README', () => {
    const dir = project();
    item(dir, '01-first', '01 — First\n\n**Estimate:** 2 · **Status:** not-started');
    const problems: string[] = [];
    const items = loadRoadmap(loadConfig(dir), problems);

    expect(problems).toEqual([]);
    expect(items.get(1).slug).toBe('01-first');
    expect(items.get(1).path).toBe(join(dir, 'docs', 'roadmap', '01-first', 'README.md'));
  });

  it('reports a numbered folder with no README.md as a problem, not a crash', () => {
    const dir = project();
    mkdirSync(join(dir, 'docs', 'roadmap', '01-no-readme'), { recursive: true });
    const problems: string[] = [];
    const items = loadRoadmap(loadConfig(dir), problems);

    expect(items.size).toBe(0);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toBe(
      "docs/roadmap/01-no-readme: no README.md inside — that file is the item's document",
    );
  });

  it('reports a leftover single-file item and names where to move it', () => {
    const dir = project();
    writeFileSync(
      join(dir, 'docs', 'roadmap', '01-old.md'),
      '# 01 — Old\n\n**Estimate:** 1 · **Status:** not-started\n',
      'utf8',
    );
    const problems: string[] = [];
    const items = loadRoadmap(loadConfig(dir), problems);

    expect(items.size).toBe(0);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('docs/roadmap/01-old.md');
    expect(problems[0]).not.toContain('msg migrate-roadmap');
    expect(problems[0]).toContain('01-old/README.md');
  });

  it('still throws when two folders claim the same number', () => {
    const dir = project();
    item(dir, '01-clash', '01 — Clash\n\n**Estimate:** 1 · **Status:** not-started');
    item(dir, '01-first', '01 — First\n\n**Estimate:** 1 · **Status:** not-started');
    expect(() => loadRoadmap(loadConfig(dir), [])).toThrow(
      /01-first: number 01 is already taken by 01-clash\//,
    );
  });

  it('refuses a status it does not know', () => {
    const dir = project();
    item(dir, '01-first', '01 — First\n\n**Status:** someday');

    expect(() => loadRoadmap(loadConfig(dir), [])).toThrow(
      /^01-first: status 'someday' not one of /,
    );
  });
});
