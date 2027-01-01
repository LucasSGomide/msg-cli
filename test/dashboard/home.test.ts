import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { runDoc } from '../../src/commands/run-doc';
import { status } from '../../src/commands/status';
import { newState, writeState } from '../../src/core/state';
import type { FetchHome, ReadGit } from '../../src/dashboard/server/git';
import { homeReader } from '../../src/dashboard/server/home';
import type { Wanted } from '../../src/dashboard/shared/home';

const NOW = '2026-12-29T17:03:00.000Z';

let root: string;
let homesFolder: string;

beforeEach(() => {
  root = mkdtempSync(path.join(os.tmpdir(), 'msg-homes-'));
  homesFolder = path.join(root, 'homes');
  mkdirSync(homesFolder);
  vi.stubEnv('HOME', path.join(root, 'user'));
  vi.stubEnv('MSG_HOMES', homesFolder);
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(root, { recursive: true, force: true });
});

/** Writes a file below the folder of the homes. */
function write(file: string, text: string) {
  mkdirSync(path.dirname(path.join(homesFolder, file)), { recursive: true });
  writeFileSync(path.join(homesFolder, file), text);
}

function makeHome(folder: string, ...projects: string[]) {
  write(`${folder}/home.yml`, 'name: made-up\n');
  for (const project of projects) write(`${folder}/${project}/project.yml`, 'target: main\n');
}

/** An item whose first step is due. */
function makeItem(project: string, number: string, title = `# ${number} — Share a list`) {
  write(`${project}/docs/roadmap/${number}-a/README.md`, `${title}\n\n**Status:** planning\n`);
  writeState(
    path.join(homesFolder, project, 'docs/roadmap', `${number}-a`),
    newState(number, 'feature', NOW),
  );
}

const LISTS = ['prompts', 'explorations'] as const;
const makeRunnable = (
  project: string,
  list: (typeof LISTS)[number],
  number: string,
  state: string,
) => write(`${project}/docs/${list}/${number}-a.md`, `# Ask ${number}\n\n**Status:** ${state}\n`);

/** A project with an item, a prompt and an exploration, each open. */
function makeFull(project: string) {
  makeItem(project, '01');
  for (const list of LISTS) makeRunnable(project, list, '01', 'not-started');
}

const CLEAN: ReadGit = async () => ({ changed: 0 });
const readerWith = (git: ReadGit, fetch: FetchHome = async () => undefined) =>
  homeReader({ version: '0.5.0', now: () => new Date(NOW), git, fetch });
const read = (wanted: Wanted, git: ReadGit = CLEAN) => readerWith(git)(wanted, false);

it('lists every home by the name of its folder, A to Z, and no folder without a home.yml', async () => {
  makeHome('work');
  makeHome('own');
  mkdirSync(path.join(homesFolder, 'drafts'));
  expect((await read({})).homes).toEqual(['own', 'work']);
});

it('opens on the home asked for, else on the one shown last, else on the first by name', async () => {
  makeHome('work');
  makeHome('own');
  expect(await read({ home: 'work', last: 'own' })).toMatchObject({ state: 'read', home: 'work' });
  expect(await read({ last: 'work' })).toMatchObject({ state: 'read', home: 'work' });
  for (const wanted of [{}, { last: 'gone' }])
    expect(await read(wanted)).toMatchObject({ state: 'read', home: 'own' });
});

it.each(['gone', '..', '.', 'work/inner'])(
  'counts the name %j as no home, and reads no folder for it',
  async (home) => {
    for (const folder of ['work', '..', '.', 'work/inner']) makeHome(folder);
    const git = vi.fn(CLEAN);
    const fetch = vi.fn<FetchHome>();
    expect(await readerWith(git, fetch)({ home, last: 'work' }, true)).toEqual({
      state: 'missing',
      homes: ['work'],
      home,
      lookedIn: homesFolder,
    });
    expect(git).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  },
);

it('says where it looked when there is no home, or no folder for the homes', async () => {
  expect(await read({ home: 'work' })).toEqual({ state: 'none', homes: [], lookedIn: homesFolder });
  vi.stubEnv('MSG_HOMES', path.join(root, 'user', 'msg'));
  expect(await read({})).toEqual({ state: 'none', homes: [], lookedIn: '~/msg' });
});

it('names every project of the home, a folder with a project.yml, and says when it was read and by which msg', async () => {
  makeHome('work', 'fields', 'crops');
  mkdirSync(path.join(homesFolder, 'work', 'drafts'));
  const docs = { items: [], standards: [], explorations: [], ditched: [], prompts: [] };
  expect(await read({ home: 'work' })).toEqual({
    state: 'read',
    homes: ['work'],
    home: 'work',
    readAt: NOW,
    git: { changed: 0 },
    msgVersion: '0.5.0',
    account: {},
    projects: [
      { name: 'crops', items: [], prompts: [], explorations: [], docs },
      { name: 'fields', items: [], prompts: [], explorations: [], docs },
    ],
  });
});

it('gives what is open in a project as msg prints it, the highest prompt and exploration first', async () => {
  makeHome('work', 'fields');
  for (const number of ['01', '02']) makeItem('work/fields', number);
  const states = {
    '01': 'parked',
    '02': 'done',
    '03': 'ran on Monday',
    '04': 'in-progress',
    '05': 'not-started',
  };
  for (const list of LISTS)
    for (const [number, state] of Object.entries(states))
      makeRunnable('work/fields', list, number, state);

  const project = path.join(homesFolder, 'work', 'fields');
  const printed = ({ out }: { out: string[] }): { number: string }[] => JSON.parse(out.join('\n'));
  const open = (kind: 'prompt' | 'exploration') => {
    const all = printed(runDoc(kind, project, [], { json: true }));
    return ['05', '04', '01'].map((number) => all.find((one) => one.number === number));
  };
  expect(await read({})).toMatchObject({ projects: [{ items: [{ item: '01' }, { item: '02' }] }] });
  expect(await read({})).toHaveProperty(
    'projects.0.items',
    printed(status(project, { json: true })),
  );
  expect(await read({})).toHaveProperty('projects.0.prompts', open('prompt'));
  expect(await read({})).toHaveProperty('projects.0.explorations', open('exploration'));
});

it('says why the items of a project cannot be read, and keeps the rest of it and every other project', async () => {
  makeHome('work', 'broken', 'good');
  makeFull('work/broken');
  makeFull('work/good');
  makeItem('work/broken', '02', '# 03 — Share a list');
  const one = [{ number: '01' }];
  const rest = { prompts: one, explorations: one };
  expect(await read({})).toMatchObject({
    projects: [
      {
        name: 'broken',
        failure: {
          reason: 'failed',
          message:
            'docs/roadmap/02-a/README.md is titled 03 and its folder is numbered 02 — give the title the number of the folder',
        },
        ...rest,
        docs: { items: [{ number: '02' }, { number: '01' }], ...rest },
      },
      { name: 'good', items: [{ item: '01' }], ...rest, docs: { items: one, ...rest } },
    ],
  });
});

it.each([
  ['prompts', 'explorations'],
  ['explorations', 'prompts'],
] as const)(
  'says why the %s of a project cannot be read, and keeps its items, its %s and its other docs',
  async (broken, kept) => {
    makeHome('work', 'fields');
    makeFull('work/fields');
    rmSync(path.join(homesFolder, 'work/fields/docs', broken), { recursive: true });
    write(`work/fields/docs/${broken}`, '');
    const one = [{ number: '01' }];
    expect(await read({})).toMatchObject({
      projects: [
        {
          items: [{ item: '01' }],
          [broken]: { reason: 'failed', message: expect.stringContaining('not a directory') },
          [kept]: one,
          docs: { items: one, [kept]: one },
        },
      ],
    });
  },
);

it('counts a folder with docs and no project.yml as a project that cannot be read, and one with neither as none', async () => {
  makeHome('work');
  for (const folder of ['unlinked/docs', 'drafts'])
    mkdirSync(path.join(homesFolder, 'work', folder), { recursive: true });
  expect(await read({})).toMatchObject({
    projects: [{ name: 'unlinked', failure: { reason: 'no-project-file' } }],
  });
});

it('reads the accounts of home.yml again at each read, and leaves out what it does not record', async () => {
  makeHome('work');
  write(
    'work/home.yml',
    'name: made-up\n\ngit:\n  name: Ada\n  email: ada@work.example\n  sshHost: host\n\ngithub:\n  account: ada-at-work\n',
  );
  expect(await read({})).toHaveProperty('account', {
    gitName: 'Ada',
    email: 'ada@work.example',
    github: 'ada-at-work',
  });
  write('work/home.yml', 'git:\n  name: Ada L.\ngithub:\n');
  expect(await read({})).toHaveProperty('account', { gitName: 'Ada L.' });
});

it("reads the git status of the home's own folder, and the projects also when it cannot be read", async () => {
  makeHome('work', 'fields');
  const git: ReadGit = async (folder) => ({ failure: folder });
  expect(await read({}, git)).toMatchObject({
    git: { failure: path.join(homesFolder, 'work') },
    projects: [{ name: 'fields', items: [] }],
  });
});

it('fetches the home on a refresh only, before it reads anything, and reads it also when the fetch fails', async () => {
  makeHome('work', 'fields');
  makeHome('own');
  const done: string[] = [];
  const fetch: FetchHome = async (folder) => {
    done.push(`fetch ${path.basename(folder)}`);
    await new Promise((resolve) => setTimeout(resolve, 10));
    // Only what is read after the fetch has it.
    makeItem('work/fields', '01');
    done.push('fetched');
    return 'no network';
  };
  const reader = readerWith(async () => (done.push('git'), { changed: 0 }), fetch);
  await reader({ home: 'work' }, false);
  expect(done.splice(0)).toEqual(['git']);
  expect(await reader({ home: 'work' }, true)).toMatchObject({
    state: 'read',
    fetchFailure: 'no network',
    git: { changed: 0 },
    projects: [{ name: 'fields', items: [{ item: '01' }] }],
  });
  expect(done).toEqual(['fetch work', 'fetched', 'git']);
});
