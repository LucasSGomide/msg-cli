import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { newState, writeState } from '../../src/core/state';
import { listDocs } from '../../src/dashboard/server/docs';

let project: string;

function write(file: string, text: string) {
  mkdirSync(path.dirname(path.join(project, file)), { recursive: true });
  writeFileSync(path.join(project, file), text);
}

beforeEach(() => {
  project = mkdtempSync(path.join(os.tmpdir(), 'msg-homes-docs-'));
  write('project.yml', 'target: main\n');
});

afterEach(() => rmSync(project, { recursive: true, force: true }));

const at = (file: string) => path.join(project, file);
const paths = (docs: { path: string }[]) => docs.map((doc) => path.relative(project, doc.path));

it("lists every doc in msg's usual folders, and no index or other file beside them", () => {
  const files = [
    'docs/roadmap/README.md',
    'docs/roadmap/02-old/README.md',
    'docs/roadmap/02-old/notes.md',
    'docs/roadmap/02-old/design.html',
    'docs/roadmap/10-new/README.md',
    'docs/roadmap/10-new/state.json',
    'docs/tasks/README.md',
    'docs/tasks/10-new/02-b.md',
    'docs/tasks/10-new/01-a.md',
    'docs/tasks/10-new/README.md',
    'docs/naming.md',
    'docs/architecture.md',
    'docs/stack.md',
    'docs/design.md',
    ...['explorations', 'ditched', 'prompts'].flatMap((folder) => [
      `docs/${folder}/README.md`,
      `docs/${folder}/10-b.md`,
      `docs/${folder}/02-a.md`,
      `docs/${folder}/02-a.sh`,
    ]),
  ];
  for (const file of files) if (file !== 'docs/roadmap/10-new/state.json') write(file, '');
  write('docs/roadmap/10-new/state.json', '{}');

  const docs = listDocs(project)!;
  expect(paths(docs.items)).toEqual([
    'docs/roadmap/10-new/README.md',
    'docs/roadmap/02-old/README.md',
  ]);
  expect(docs.items.map((item) => item.design && path.relative(project, item.design))).toEqual([
    undefined,
    'docs/roadmap/02-old/design.html',
  ]);
  expect(docs.items.map((item) => paths(item.tasks))).toEqual([
    ['docs/tasks/10-new/01-a.md', 'docs/tasks/10-new/02-b.md'],
    [],
  ]);
  expect(paths(docs.standards)).toEqual([
    'docs/naming.md',
    'docs/architecture.md',
    'docs/stack.md',
    'docs/design.md',
  ]);
  expect(paths(docs.explorations)).toEqual([
    'docs/explorations/02-a.md',
    'docs/explorations/10-b.md',
  ]);
  expect(paths(docs.ditched)).toEqual(['docs/ditched/02-a.md', 'docs/ditched/10-b.md']);
  expect(paths(docs.prompts)).toEqual(['docs/prompts/10-b.md', 'docs/prompts/02-a.md']);
});

it('finds the docs where project.yml says they are', () => {
  write(
    'project.yml',
    'target: main\n\nstructure:\n  roadmap: plans/items/ # here\n  tasks: "plans/tasks/"\n  explorations: plans/ideas\n  ditched: plans/no\n\nstandards:\n  design: ui/look.md\n',
  );
  for (const file of [
    'plans/items/01-a/README.md',
    'plans/tasks/01-a/01-t.md',
    'plans/ideas/01-e.md',
    'plans/no/01-d.md',
    'ui/look.md',
    'docs/naming.md',
  ])
    write(file, '');

  const docs = listDocs(project)!;
  expect(docs.items).toMatchObject([
    { path: at('plans/items/01-a/README.md'), tasks: [{ path: at('plans/tasks/01-a/01-t.md') }] },
  ]);
  expect(paths(docs.explorations)).toEqual(['plans/ideas/01-e.md']);
  expect(paths(docs.ditched)).toEqual(['plans/no/01-d.md']);
  expect(paths(docs.standards)).toEqual(['docs/naming.md', 'ui/look.md']);
});

it("takes the title from the first heading, without the doc's number, and else from the file's name", () => {
  write('docs/roadmap/07-a/README.md', 'Intro\n\n# 07 — Share a `list`\n\n## Later\n');
  write('docs/prompts/03-b.md', '```sh\n# not a heading\n```\n\n# Goal: ship it\n');
  write('docs/prompts/02-c.md', 'No heading here.\n');
  write('docs/design.md', '# Design\n');

  const docs = listDocs(project)!;
  expect(docs.items).toMatchObject([{ number: '07', title: 'Share a list' }]);
  expect(docs.prompts).toMatchObject([
    { number: '03', title: 'Goal: ship it' },
    { number: '02', title: '02-c.md' },
  ]);
  expect(docs.standards).toEqual([{ path: at('docs/design.md'), title: 'Design' }]);
});

it("lists a doc that cannot be read under its file's name, and keeps the others", () => {
  write('docs/prompts/01-a.md', '# Ask\n');
  symlinkSync(at('gone.md'), at('docs/prompts/02-gone.md'));

  expect(listDocs(project)!.prompts).toMatchObject([{ title: '02-gone.md' }, { title: 'Ask' }]);
});

const artifact = (id: string) => `https://claude.ai/artifact/${id}`;
const recorded = (item: string, address: string) => {
  write(`docs/roadmap/${item}/README.md`, '');
  const design = { done: '2026-12-29', file: 'design.html', artifact: address };
  writeState(at(`docs/roadmap/${item}`), {
    ...newState(item.slice(0, 2), 'feature', '2026-12-28'),
    steps: { design },
  });
};

it.each([`(${artifact('Ab-1')}).`, `See ${artifact('Ab-1')}.`, `<${artifact('Ab-1')}>, then`])(
  "takes the design's address from %j, without what stands around it",
  (text) => {
    write('docs/design.md', `# Design\n\n${text}\n`);

    expect(listDocs(project)!.artifact).toBe(artifact('Ab-1'));
  },
);

it('takes, of several addresses, the one the highest numbered item records, without what follows #', () => {
  write('docs/design.md', `${artifact('system')} ${artifact('old')} ${artifact('canvas')}\n`);
  recorded('02-old', artifact('old'));
  recorded('10-new', `${artifact('canvas')}#page-msghomes`);
  recorded('11-other', artifact('unnamed'));

  expect(listDocs(project)!.artifact).toBe(artifact('canvas'));
});

it('takes the first of several addresses when no item records one of them', () => {
  write('docs/design.md', `${artifact('canvas')} beside ${artifact('system')}\n`);
  recorded('01-a', artifact('unnamed'));

  expect(listDocs(project)!.artifact).toBe(artifact('canvas'));
});

it('gives no address without a design standard, or with one that names no artifact', () => {
  expect(listDocs(project)!.artifact).toBeUndefined();
  write('docs/design.md', 'See https://claude.ai/share/x and https://example.com/artifact/y.\n');
  expect(listDocs(project)!.artifact).toBeUndefined();
});
