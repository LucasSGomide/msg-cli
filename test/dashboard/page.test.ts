import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { createPage } from '../../src/dashboard/page/controller';
import type {
  Build,
  DocAnswer,
  GitStatus,
  HomeAnswer,
  LastFetch,
  OpenItem,
  OpenRunnable,
  Project,
  ProjectDocs,
  Wanted,
} from '../../src/dashboard/shared/home';

beforeAll(() => void vi.stubEnv('TZ', 'America/Sao_Paulo'));
afterAll(() => void vi.unstubAllEnvs());

const HOMES = ['work', 'own'];
const ITEM: OpenItem = {
  item: '24',
  title: 'Export a baseline',
  kind: 'feature',
  doc: '/homes/work/crops/24/README.md',
  step: 'build',
  do: '/msg:build 24',
  build: null,
  ship: null,
  waitsFor: [],
  state: null,
};
const BUILD: Build = {
  started: true,
  count: 5,
  task: { number: '03', title: 'Write' },
  reason: null,
  label: 'task 03 of 05',
  fix: false,
};
const TABLE = 'Project Open items Open prompts Open explorations Design';
const ACCOUNT = { gitName: 'Ana Costa', email: 'ana@example.com', github: 'ana-costa' };
const FACTS = 'msg version 0.5.0 Git name Ana Costa Email ana@example.com GitHub account ana-costa';
const CROPS_AND_FIELDS = `crops fields Back to the list Home ${FACTS} Projects · 2 ${TABLE} crops 0 0 0 - fields 0 0 0 -`;
const GARDEN = `garden Back to the list Home ${FACTS} Projects · 1 ${TABLE} garden 0 0 0 -`;
const GIT = { changed: 0 } satisfies GitStatus;
const BAND = 'Git status No uncommitted changes Local only';
const NO_DOCS: ProjectDocs = {
  items: [],
  standards: [],
  explorations: [],
  ditched: [],
  prompts: [],
};
const WORK = {
  state: 'read',
  homes: HOMES,
  home: 'work',
  readAt: '2026-12-29T17:03:00Z',
  git: GIT,
  msgVersion: '0.5.0',
  account: ACCOUNT,
  projects: [
    { name: 'crops', items: [], docs: NO_DOCS },
    { name: 'fields', items: [], docs: NO_DOCS },
  ],
} satisfies HomeAnswer;
const OWN: HomeAnswer = {
  state: 'read',
  homes: HOMES,
  home: 'own',
  readAt: '2026-12-29T17:05:00Z',
  git: GIT,
  msgVersion: '0.5.0',
  account: ACCOUNT,
  projects: [{ name: 'garden', items: [], docs: NO_DOCS }],
};
const MISSING: HomeAnswer = {
  state: 'missing',
  homes: HOMES,
  home: 'wrok',
  lookedIn: '~/msg',
};
const NONE: HomeAnswer = { state: 'none', homes: [], lookedIn: '~/msg' };
const FAILURE = { reason: 'failed' as const, message: 'no roadmap' };
const NO_ANSWER =
  'Could not read the home: msg did not answer. Start msg dashboard again, then reload this page.';

/** What a person reads on the page, without the drop-down. */
const textOf = (html: string) =>
  html
    .replace(/<select.*?<\/select>/g, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&amp;', '&')
    .replace(/\s+/g, ' ')
    .trim();
const homesOf = (html: string) =>
  [...html.matchAll(/<option value="([^"]*)"([^>]*)>/g)].map(([, value, rest]) =>
    rest!.includes('selected') ? `(${value})` : value,
  );
const isFaded = (html: string) => / data-action="refresh" disabled>/.test(html);

/** The page before a server that answers a request only when the test says so. */
function start(
  asked: Wanted = {},
  mermaid: Parameters<typeof createPage>[0]['mermaid'] = () => new Promise(() => {}),
  copy: Parameters<typeof createPage>[0]['copy'] = async () => {},
  serverCopies = false,
) {
  const sent: {
    path: string;
    body: unknown;
    answer: (with_: HomeAnswer | DocAnswer) => void;
    fail: () => void;
  }[] = [];
  let drawn = '';
  let fromItsBeginning = false;
  const page = createPage({
    token: 'a'.repeat(64),
    ...asked,
    shown: () => {},
    fetch: (path, init) =>
      new Promise((resolve, reject) => {
        sent.push({
          path,
          body: JSON.parse(String(init.body)),
          answer: (value) => resolve(Response.json(value)),
          fail: () => reject(new TypeError('fetch failed')),
        });
      }),
    now: () => new Date('2026-12-29T18:00:00Z'),
    draw: (html, chosen) => void ((drawn = html), (fromItsBeginning = chosen)),
    mermaid,
    copy,
    serverCopies,
  });
  return { page, sent, last: () => drawn, chosen: () => fromItsBeginning };
}

async function opened(
  answer: HomeAnswer,
  asked?: Wanted,
  mermaid?: Parameters<typeof start>[1],
  copy?: Parameters<typeof start>[2],
) {
  const started = start(asked, mermaid, copy);
  const loading = started.page.load();
  started.sent[0]!.answer(answer);
  await loading;
  return started;
}

it('asks for the home of its address, and says that it reads it until the answer comes', async () => {
  const { page, sent, last } = start({ home: 'work' });
  const loading = page.load();
  expect(sent).toMatchObject([{ path: '/api/home', body: { home: 'work' } }]);
  expect(textOf(last())).toBe('Msg homes Msg Home Reading… Reading the home…');
  expect(isFaded(last())).toBe(true);
  sent[0]!.answer(WORK);
  await loading;
  expect(textOf(last())).toBe(
    `Msg homes Msg Home Read 29 December, 14:03 Refresh ${BAND} ${CROPS_AND_FIELDS}`,
  );
  expect(homesOf(last())).toEqual(['(work)', 'own']);
  expect(isFaded(last())).toBe(false);
});

it('shows the home chosen, with nothing left of the other', async () => {
  const { page, sent, last } = await opened(WORK);
  const choosing = page.choose('own');
  expect(sent[1]).toMatchObject({ path: '/api/home', body: { home: 'own' } });
  expect(textOf(last())).toBe('Msg homes Msg Home Reading… Reading the home… own');
  sent[1]!.answer(OWN);
  await choosing;
  expect(textOf(last())).toBe(
    `Msg homes Msg Home Read 29 December, 14:05 Refresh ${BAND} ${GARDEN}`,
  );
  expect(homesOf(last())).toEqual(['work', '(own)']);
});

it.each(['answer', 'fail'] as const)(
  'changes nothing when a read of the home left behind ends late with %s',
  async (end) => {
    const { page, sent, last } = await opened(WORK);
    const refreshing = page.refresh();
    const choosing = page.choose('own');
    sent[2]!.answer(OWN);
    await choosing;
    const before = last();
    sent[1]![end](WORK);
    await refreshing;
    expect(last()).toBe(before);
  },
);

it('keeps what was read while a refresh runs, then shows what it read', async () => {
  const { page, sent, last } = await opened(WORK);
  const refreshing = page.refresh();
  expect(sent[1]).toMatchObject({ path: '/api/refresh', body: { home: 'work' } });
  expect(textOf(last())).toBe(
    `Msg homes Msg Home Fetching and reading the home… Reading… ${BAND} ${CROPS_AND_FIELDS}`,
  );
  expect(isFaded(last())).toBe(true);
  sent[1]!.answer({
    ...WORK,
    readAt: '2026-12-29T17:30:00Z',
    projects: [{ name: 'crops', items: [], docs: NO_DOCS }],
  });
  await refreshing;
  expect(textOf(last())).toBe(
    `Msg homes Msg Home Read 29 December, 14:30 Refresh ${BAND} crops Back to the list Home ${FACTS} Projects · 1 ${TABLE} crops 0 0 0 -`,
  );
});

it('names a home that is missing and where msg looked, offers every home there is, and asks for it again on a refresh', async () => {
  const { page, sent, last } = await opened(MISSING, { home: 'wrok' });
  expect(textOf(last())).toBe(
    'Msg homes Msg Home Refresh There is no home named wrok Looked in ~/msg. Choose another home above, or correct the name in the address of this page.',
  );
  expect(homesOf(last())).toEqual(['()', 'work', 'own']);
  void page.refresh();
  expect(sent[1]).toMatchObject({ path: '/api/refresh', body: { home: 'wrok' } });
});

it('says that there is no home on the computer and where msg looked, with the command that creates one', async () => {
  const { last } = await opened(NONE);
  expect(textOf(last())).toBe(
    'Msg homes Msg Home Refresh There is no home on this computer yet Looked in ~/msg. Run msg init <name> to create one, then Refresh.',
  );
});

it('says that the server does not answer, over the home that was read before', async () => {
  const { page, sent, last } = await opened(WORK);
  for (const [index, read] of [() => page.refresh(), () => page.choose('own')].entries()) {
    const reading = read();
    sent[index + 1]!.fail();
    await reading;
    expect(textOf(last())).toBe(
      `Msg homes Msg Home Read 29 December, 14:03 Refresh ${BAND} ${NO_ANSWER} ${CROPS_AND_FIELDS}`,
    );
    expect(homesOf(last())).toEqual(['(work)', 'own']);
  }
});

it('says that a home has no project, with the command that adds one', async () => {
  const { last } = await opened({ ...WORK, projects: [] });
  expect(textOf(last())).toContain(
    `Home ${FACTS} This home has no project yet Run msg link <path> in the home to add a repository, then Refresh.`,
  );
});

it('words an account that is not recorded on Home', async () => {
  const { last } = await opened({ ...WORK, account: {} });
  expect(textOf(last())).toContain(
    'Git name Not recorded Email Not recorded GitHub account Not recorded',
  );
});

it('draws a name with HTML in it as text', async () => {
  const html = `"><img src=x onerror="a()">&amp;`;
  for (const answer of [
    {
      ...WORK,
      homes: [html],
      home: html,
      projects: [
        {
          name: html,
          items: [{ ...ITEM, title: html, do: html, build: { ...BUILD, reason: html } }],
        },
        { name: html, failure: { reason: 'failed' as const, message: html } },
      ],
    },
    { ...MISSING, homes: [html], home: html, lookedIn: html },
  ]) {
    const { page, last } = await opened(answer);
    expect(last()).not.toContain('<img');
    expect(textOf(last())).toContain(html);
    page.showDashboard(html);
    expect(last()).not.toContain('<img');
  }
});

it.each<[string, Partial<OpenItem>, string]>([
  ['a due step, with its place', { step: 'design' }, 'Design is due, step 2 of 7'],
  ['a hotfix, with no place', { kind: 'hotfix', step: 'problem' }, 'Problem is due'],
  ['a build at a task', { build: BUILD }, 'Build, task 03 of 5'],
  [
    'a fix',
    { build: { ...BUILD, fix: true, task: { number: '06', title: 'Mend' } } },
    'Fix, task 06',
  ],
  [
    'a stopped fix',
    { build: { ...BUILD, fix: true, task: { number: '06', title: 'Mend' }, reason: 'No answer' } },
    'Fix stopped at task 06 No answer',
  ],
  [
    'a build that waits for two',
    { do: null, waitsFor: ['70', '71'] },
    'Build is due, step 7 of 7 Waits for items 70, 71',
  ],
])('words %s', async (_, item, words) => {
  const { last } = await dashboardOf([
    { name: 'crops', items: [{ ...ITEM, ...item }], docs: NO_DOCS },
  ]);
  expect(cellsOf(last())[0]![1]).toBe(words);
});

const fetched = { at: '2026-12-29T17:03:00Z' };

it.each<[string, GitStatus, string]>([
  [
    'what waits',
    { changed: 2, remote: { toPush: 3, toPull: 1, fetched } },
    '2 files with uncommitted changes 3 commits to push 1 commit to pull Fetched 29 December, 14:03',
  ],
  [
    'one of each',
    { changed: 1, remote: { toPush: 1, toPull: 2, fetched: 'never' } },
    '1 file with uncommitted changes 1 commit to push 2 commits to pull Never fetched',
  ],
  [
    'nothing to do',
    { changed: 0, remote: { toPush: 0, toPull: 0, fetched: 'unknown' } },
    'No uncommitted changes Nothing to push Nothing to pull Time of the last fetch not known',
  ],
  ['a home with no remote', { changed: 2 }, '2 files with uncommitted changes Local only'],
  [
    'a status that cannot be read',
    { failure: 'not a git repository' },
    'Could not be read: not a git repository',
  ],
])('words the git status for %s, above the open items', async (_, git, words) => {
  const { last } = await opened({ ...WORK, git });
  expect(textOf(last())).toBe(
    `Msg homes Msg Home Read 29 December, 14:03 Refresh Git status ${words} ${CROPS_AND_FIELDS}`,
  );
});

it.each<[string, LastFetch, string, string]>([
  [
    'from their time',
    { at: '2026-12-28T12:12:00Z' },
    'Fetched 28 December, 09:12',
    'The numbers to push and to pull are from 28 December, 09:12.',
  ],
  ['of a home never fetched', 'never', 'Never fetched', 'Never fetched.'],
])(
  'warns that the fetch failed, with the reason, over the numbers %s',
  async (_, at, line, words) => {
    const { last } = await opened({
      ...WORK,
      git: { changed: 0, remote: { toPush: 3, toPull: 1, fetched: at } },
      fetchFailure: 'Permission denied (<publickey>)',
    });
    expect(textOf(last())).toContain(
      `3 commits to push 1 commit to pull ${line} The home could not be fetched: Permission denied (<publickey>). ${words} Refresh to try again. ${CROPS_AND_FIELDS}`,
    );
  },
);

const listed = (number: string, title: string) => ({
  path: `/homes/work/crops/${number}/README.md`,
  number,
  title,
  tasks: [],
});
const listing = (title: string): ProjectDocs => ({
  ...NO_DOCS,
  items: [listed('24', title), listed('23', 'Sort the farms')],
});
const DOCS = {
  ...WORK,
  projects: [
    {
      name: 'crops',
      items: [
        ITEM,
        { ...ITEM, item: '23', title: 'Sort the farms', doc: '/homes/work/crops/23/README.md' },
      ],
      docs: listing('Export a baseline'),
    },
    { name: 'fields', items: [], docs: NO_DOCS },
  ],
} satisfies HomeAnswer;
const HEAD = `Msg homes Msg Home Read 29 December, 14:03 Refresh ${BAND} crops fields`;
const PLACE = 'crops · Roadmap · 24 — Export a baseline';
/** What the list holds of the item's folders once its document was opened. */
const LIST = 'Dashboard Roadmap · 2 24 — Export a baseline Document 23 — Sort the farms';
const OPEN_HEAD = HEAD.replace('crops', `crops ${LIST}`);

/** The page with the document of item 24 open. */
async function openedDoc() {
  const started = await opened(DOCS);
  const opening = started.page.open(ITEM.doc);
  started.sent[1]!.answer({ html: '<h1>As it was</h1>' });
  await opening;
  return started;
}

it('opens the document of an item under where it is, and goes back to Home', async () => {
  const { page, sent, last } = await opened(DOCS);
  const items = last();
  const opening = page.open(ITEM.doc);
  expect(sent[1]).toMatchObject({ path: '/api/doc', body: { home: 'work', path: ITEM.doc } });
  expect(textOf(last())).toBe(`${OPEN_HEAD} Back to the list ${PLACE} Reading the doc…`);
  sent[1]!.answer({ html: '<h1>A doc</h1>' });
  await opening;
  expect(textOf(last())).toBe(`${OPEN_HEAD} Back to the list ${PLACE} Copy path A doc`);
  expect(last()).toContain('<h1>A doc</h1>');
  page.showHome();
  expect(textOf(last())).toBe(textOf(items).replace('crops', `crops ${LIST}`));
});

/** Whether the list is what a narrow tab shows. */
const showsList = (html: string) => html.includes('<div class="cols listed">');

it('has a button above Home, a dashboard and a doc that shows the list in their place, as it was unfolded', async () => {
  const { page, last } = await opened(DOCS);
  for (const choose of [
    () => {},
    () => page.showDashboard('crops'),
    () => void page.open(ITEM.doc),
  ]) {
    choose();
    expect(mainOf(last())).toMatch(
      /^<button [^>]*data-action="list"[^>]*>Back to the list<\/button>/,
    );
    expect(showsList(last())).toBe(false);
    const rows = rowsOf(last());
    page.showList(true);
    expect(showsList(last())).toBe(true);
    expect(rowsOf(last())).toEqual(rows);
  }
});

it.each<[string, (page: ReturnType<typeof start>['page']) => unknown]>([
  ['a doc', (page) => void page.open(ITEM.doc)],
  ['a dashboard', (page) => page.showDashboard('crops')],
  ['Msg Home', (page) => page.showHome()],
])('puts %s in the place of the list, also when it was chosen before', async (_, choose) => {
  const { page, last } = await opened(DOCS);
  choose(page);
  page.showList(true);
  choose(page);
  expect(showsList(last())).toBe(false);
});

it('does not mark Msg Home while the list shows', async () => {
  const { page, last } = await opened(DOCS);
  page.showList(true);
  expect(homeButton(last())).not.toContain('aria-current');
  // As when the tab is made wider, where Home stands beside the list.
  page.showList(false);
  expect(homeButton(last())).toContain('aria-current="page"');
});

it('keeps the list on screen on a refresh, and shows Home of another home chosen', async () => {
  const { page, sent, last } = await openedDoc();
  page.showList(true);
  const refreshing = page.refresh();
  sent[2]!.answer(DOCS);
  await vi.waitFor(() => expect(sent).toHaveLength(4), { interval: 1 });
  sent[3]!.answer({ html: '<h1>As it was</h1>' });
  await refreshing;
  expect(showsList(last())).toBe(true);
  const choosing = page.choose('own');
  sent[4]!.answer(OWN);
  await choosing;
  expect(showsList(last())).toBe(false);
});

it('stays on Home when a doc comes after they were chosen again', async () => {
  const { page, sent, last } = await opened(DOCS);
  const items = last();
  const opening = page.open(ITEM.doc);
  page.showHome();
  sent[1]!.answer({ html: '<h1>A doc</h1>' });
  await opening;
  expect(textOf(last())).toBe(textOf(items).replace('crops', `crops ${LIST}`));
});

it('says that a doc could not be read and what to do, and Home still works', async () => {
  const { page, sent, last } = await opened(DOCS);
  const items = last();
  const opening = page.open(ITEM.doc);
  sent[1]!.answer({});
  await opening;
  expect(textOf(last())).toBe(
    `${OPEN_HEAD} Back to the list ${PLACE} This doc could not be read It is no longer where it was. Refresh, then open it again.`,
  );
  page.showHome();
  expect(textOf(last())).toBe(textOf(items).replace('crops', `crops ${LIST}`));
});

it("reads the open doc again on a refresh, under the item's title of now, also once the item is not open any more", async () => {
  const { page, sent, last } = await openedDoc();
  for (const [index, items] of [[{ ...ITEM, title: 'Export it all' }], []].entries()) {
    const refreshing = page.refresh();
    const [refresh, doc] = [2 + index * 2, 3 + index * 2];
    sent[refresh]!.answer({
      ...DOCS,
      projects: [{ name: 'crops', items, docs: listing('Export it all') }],
    });
    await vi.waitFor(
      () =>
        expect(sent[doc]).toMatchObject({
          path: '/api/doc',
          body: { home: 'work', path: ITEM.doc },
        }),
      { interval: 1 },
    );
    sent[doc]!.answer({ html: `<h1>As it is ${index}</h1>` });
    await refreshing;
    expect(textOf(last())).toMatch(
      new RegExp(
        `Refresh ${BAND} crops .* crops · Roadmap · 24 — Export it all Copy path As it is ${index}$`,
      ),
    );
  }
});

it('shows Home of another home chosen while a doc is open', async () => {
  const { page, sent, last } = await openedDoc();
  const choosing = page.choose('own');
  sent[2]!.answer(OWN);
  await choosing;
  expect(textOf(last())).toBe(
    `Msg homes Msg Home Read 29 December, 14:05 Refresh ${BAND} ${GARDEN}`,
  );
  expect(sent).toHaveLength(3);
});

it('keeps the open doc when the server does not answer', async () => {
  const { page, sent, last } = await openedDoc();
  const refreshing = page.refresh();
  sent[2]!.fail();
  await refreshing;
  expect(textOf(last())).toBe(
    `Msg homes Msg Home Read 29 December, 14:03 Refresh ${BAND} ${NO_ANSWER} crops ${LIST} fields Back to the list ${PLACE} Copy path As it was`,
  );
  const opening = page.open(DOCS.projects[0]!.items[1]!.doc);
  sent[3]!.fail();
  await opening;
  expect(textOf(last())).toContain(
    `${NO_ANSWER} crops ${LIST} Document fields Back to the list ${PLACE} Copy path As it was`,
  );
});

const doc = (file: string, number: string | undefined, title: string) => ({
  path: `/homes/work/crops/${file}.md`,
  number,
  title,
});
const LIBRARY = {
  ...WORK,
  projects: [
    {
      name: 'crops',
      items: [],
      docs: {
        items: [
          {
            ...listed('24', 'Export a baseline'),
            tasks: [doc('24/01', '01', 'Read'), doc('24/02', '02', 'Write')],
          },
        ],
        standards: [doc('naming', undefined, 'Naming')],
        explorations: [doc('explorations/01', '01', 'Look')],
        ditched: [],
        prompts: [doc('prompts/08', '08', 'Ask')],
      },
    },
    { name: 'fields', items: [], docs: NO_DOCS },
  ],
} satisfies HomeAnswer;

/** The rows of the list, each marked `+` when unfolded and `*` when chosen. */
const rowsOf = (html: string) =>
  [...html.matchAll(/<(button|div)( type="button")? class="row[^>]*>.*?<\/\1>/g)].map(
    ([row]) =>
      `${row.includes('aria-expanded="true"') ? '+' : ''}${row.includes('aria-current') ? '*' : ''}${textOf(row)}`,
  );

/** Clicks the row of the list with these words, as the page's own listener does. */
function press({ page, last }: ReturnType<typeof start>, words: string) {
  const row = [
    ...last()
      .match(/<nav.*<\/nav>/)![0]
      .matchAll(/<button [^>]*>.*?<\/button>/g),
  ]
    .map(([html]) => html)
    .find((html) => textOf(html) === words)!;
  const [, action, path] = /data-action="([^"]*)"(?: data-path="([^"]*)")?/.exec(row)!;
  if (action === 'fold') page.fold(path!);
  if (action === 'open') void page.open(path!);
  if (action === 'dashboard') page.showDashboard(path!);
}

async function unfolded(answer: HomeAnswer, ...rows: string[]) {
  const started = await opened(answer);
  for (const words of rows) press(started, words);
  return started;
}

it('unfolds a project into its groups with their counts, each folded, and leaves an empty group out', async () => {
  const started = await unfolded(LIBRARY);
  expect(rowsOf(started.last())).toEqual(['crops', 'fields']);
  press(started, 'crops');
  expect(rowsOf(started.last())).toEqual([
    '+crops',
    'Dashboard',
    'Roadmap · 1',
    'Standards · 1',
    'Explorations · 1',
    'Prompts · 1',
    'fields',
  ]);
  press(started, 'crops');
  expect(rowsOf(started.last())).toEqual(['crops', 'fields']);
});

it.each<[string[], string, string]>([
  [
    ['Roadmap · 1', '24 — Export a baseline'],
    'Document',
    'crops · Roadmap · 24 — Export a baseline',
  ],
  [
    ['Roadmap · 1', '24 — Export a baseline'],
    'Task 01 — Read',
    'crops · Roadmap · 24 — Export a baseline · Task 01 — Read',
  ],
  [['Standards · 1'], 'Naming', 'crops · Standards · Naming'],
  [['Explorations · 1'], '01 — Look', 'crops · Explorations · 01 — Look'],
  [['Prompts · 1'], '08 — Ask', 'crops · Prompts · 08 — Ask'],
])(
  'opens from %j the doc %s, and marks its row as the chosen one',
  async (folders, words, place) => {
    const started = await unfolded(LIBRARY, 'crops', ...folders);
    press(started, words);
    expect(started.sent[1]).toMatchObject({ path: '/api/doc', body: { home: 'work' } });
    expect(rowsOf(started.last()).filter((row) => row.includes('*'))).toEqual([`*${words}`]);
    expect(textOf(started.last())).toContain(`${place} Reading the doc…`);
  },
);

it('lists an item with its document and its tasks in order, and the ditched ideas under their name', async () => {
  const ditched = [doc('ditched/02', '02', 'Drop')];
  const { last } = await unfolded(
    {
      ...LIBRARY,
      projects: [{ name: 'crops', items: [], docs: { ...LIBRARY.projects[0]!.docs, ditched } }],
    },
    'crops',
    'Roadmap · 1',
    '24 — Export a baseline',
    'Ditched ideas · 1',
  );
  expect(rowsOf(last()).join()).toContain(
    '+24 — Export a baseline,Document,Task 01 — Read,Task 02 — Write,',
  );
  expect(rowsOf(last()).join()).toContain('+Ditched ideas · 1,02 — Drop,');
});

it('unfolds the way to a doc opened from outside the list, and marks its row', async () => {
  const { page, last } = await opened(DOCS);
  void page.open(ITEM.doc);
  expect(rowsOf(last())).toEqual([
    '+crops',
    'Dashboard',
    '+Roadmap · 2',
    '+24 — Export a baseline',
    '*Document',
    '23 — Sort the farms',
    'fields',
  ]);
});

it('says Not read beside a project that cannot be read, and keeps the docs that were found', async () => {
  const started = await unfolded(
    {
      ...LIBRARY,
      projects: [
        { name: 'broken', failure: FAILURE, docs: LIBRARY.projects[0]!.docs },
        LIBRARY.projects[0]!,
        { name: 'locked', items: [] },
        { name: 'unlinked', failure: { reason: 'no-project-file' } },
      ],
    },
    'broken Not read',
    'Prompts · 1',
  );
  expect(rowsOf(started.last())).toEqual([
    '+broken Not read',
    'Dashboard',
    'Roadmap · 1',
    'Standards · 1',
    'Explorations · 1',
    '+Prompts · 1',
    '08 — Ask',
    'crops',
    'locked Not read',
    'unlinked Not read',
  ]);
});

const DESIGN = '/homes/work/crops/24/design.html';
const DESIGNED = {
  ...LIBRARY,
  projects: [
    {
      name: 'crops',
      items: [],
      docs: {
        ...NO_DOCS,
        items: [
          { ...listed('24', 'Export'), design: DESIGN, tasks: [doc('24/01', '01', 'Read')] },
          listed('23', 'Sort'),
        ],
      },
    },
  ],
} satisfies HomeAnswer;

it('lists the design of an item that has one between its document and its tasks', async () => {
  const { last } = await unfolded(DESIGNED, 'crops', 'Roadmap · 2', '24 — Export', '23 — Sort');
  expect(rowsOf(last()).slice(3)).toEqual([
    '+24 — Export',
    'Document',
    'Design',
    'Task 01 — Read',
    '+23 — Sort',
    'Document',
  ]);
});

async function openedDesign(answer: DocAnswer) {
  const started = await unfolded(DESIGNED, 'crops', 'Roadmap · 2', '24 — Export');
  press(started, 'Design');
  expect(started.sent[1]).toMatchObject({ path: '/api/doc', body: { home: 'work', path: DESIGN } });
  started.sent[1]!.answer(answer);
  await vi.waitFor(() => expect(started.last()).not.toContain('Reading the doc'), { interval: 1 });
  return started.last();
}

it('shows a design in a frame that runs no script and takes no click, under the address of its artifact', async () => {
  const html = await openedDesign({
    design: '<b title="a">&amp;</b>',
    artifact: 'https://claude.ai/artifact/x',
  });
  const frame = /<iframe [^>]*>/.exec(html)![0];
  expect(frame).toContain('srcdoc="&lt;b title=&quot;a&quot;&gt;&amp;amp;&lt;/b&gt;"');
  expect(frame).toContain(' sandbox="allow-same-origin" ');
  expect(frame).toContain(' inert ');
  expect(html).toMatch(
    /Artifact: <button [^>]*data-action="web" data-path="https:\/\/claude\.ai\/artifact\/x">.*<iframe /,
  );
  expect(textOf(html)).toContain('crops · Roadmap · 24 — Export · Design');
});

it('shows no line for the artifact of a design with none', async () => {
  expect(await openedDesign({ design: '<b></b>' })).not.toContain('Artifact');
});

/** A doc as the server formats it, with a block of each source. */
const withBlocks = (...sources: string[]) => ({
  html: `<h1>Plan</h1>\n${sources.map((source) => `<pre><code class="language-mermaid">${source}\n</code></pre>\n`).join('')}<p>After.</p>\n`,
});
const NOT_DRAWN = 'This diagram could not be drawn.';

/** A stand-in for the library, which draws every source but "broken". */
function library() {
  const initialize = vi.fn();
  const render = vi.fn(async (id: string, source: string) => {
    if (source.startsWith('broken')) throw new Error('Parse error');
    return { svg: `<svg id="${id}">${source.trim()}</svg>` };
  });
  return { initialize, render, load: vi.fn(async () => ({ initialize, render })) };
}

/** Opens a doc of the home and answers with its text. */
async function openedWith(
  started: Awaited<ReturnType<typeof opened>>,
  path: string,
  answer: DocAnswer,
) {
  const opening = started.page.open(path);
  started.sent.at(-1)!.answer(answer);
  await opening;
  return started.last();
}

it('draws each Mermaid block of a doc with the library in its strict mode', async () => {
  const { initialize, render, load } = library();
  const started = await opened(WORK, undefined, load);
  const html = await openedWith(started, '/homes/work/plan.md', withBlocks('A --&gt; B', 'C'));
  expect(initialize).toHaveBeenCalledWith(expect.objectContaining({ securityLevel: 'strict' }));
  expect(render.mock.calls.map(([, source]) => source.trim())).toEqual(['A --> B', 'C']);
  expect(html).toMatch(
    /<svg id="([^"]+)">A --> B<\/svg>.*<svg id="(?!\1")[^"]+">C<\/svg>.*After\./s,
  );
  expect(html).not.toContain('language-mermaid');
});

it('shows the source of a block that cannot be drawn under a sentence, with the rest of the doc', async () => {
  const started = await opened(WORK, undefined, library().load);
  const html = await openedWith(started, '/homes/work/plan.md', withBlocks('broken &lt;', 'C'));
  expect(textOf(html)).toContain(`Plan ${NOT_DRAWN} broken < C After.`);
  expect(html).toContain('<svg');
});

it('asks for the library only for a doc with a diagram, and once', async () => {
  const { load } = library();
  const started = await opened(WORK, undefined, load);
  await openedWith(started, '/homes/work/plain.md', { html: '<p>No diagram.</p>' });
  expect(load).not.toHaveBeenCalled();
  await openedWith(started, '/homes/work/plan.md', withBlocks('A', 'B'));
  await openedWith(started, '/homes/work/other.md', withBlocks('C'));
  expect(load).toHaveBeenCalledTimes(1);
});

it('shows the source of every block when the library cannot be loaded', async () => {
  const started = await opened(WORK, undefined, () => Promise.reject(new Error('not loaded')));
  const html = await openedWith(started, '/homes/work/plan.md', withBlocks('A', 'B'));
  expect(textOf(html)).toContain(`Plan ${NOT_DRAWN} A ${NOT_DRAWN} B After.`);
});

it('keeps a diagram drawn late out of the doc that was opened meanwhile', async () => {
  let finish = (_: { svg: string }) => {};
  const render = vi.fn(() => new Promise<{ svg: string }>((resolve) => (finish = resolve)));
  const started = await opened(WORK, undefined, async () => ({ initialize: () => {}, render }));
  const first = started.page.open('/homes/work/plan.md');
  started.sent.at(-1)!.answer(withBlocks('A'));
  await vi.waitFor(() => expect(render).toHaveBeenCalled(), { interval: 1 });
  const other = await openedWith(started, '/homes/work/other.md', { html: '<p>Other.</p>' });
  finish({ svg: '<svg></svg>' });
  await first;
  expect(started.last()).toBe(other);
});

/** The search field's words and what stands under it. */
const searchOf = (html: string) => [
  /data-action="find"[^>]* value="([^"]*)"/.exec(html)![1],
  textOf(html.match(/<nav.*<\/nav>/)![0]),
];

const TWO_PROJECTS = {
  ...WORK,
  projects: [
    LIBRARY.projects[0]!,
    {
      name: 'fields',
      items: [],
      docs: {
        ...NO_DOCS,
        items: [
          { ...listed('31', 'Export my notes'), tasks: [doc('31/02', '02', 'Write the EXPORT')] },
        ],
        ditched: [doc('ditched/03', '03', 'Export to paper')],
      },
    },
  ],
} satisfies HomeAnswer;

it.each([
  [
    'eXPort',
    '4 docs found crops 24 — Export a baseline Item fields 31 — Export my notes Item 02 — Write the EXPORT Task of 31 03 — Export to paper Ditched idea',
  ],
  [
    '0',
    '6 docs found crops 01 — Read Task of 24 02 — Write Task of 24 01 — Look Exploration 08 — Ask Prompt fields 02 — Write the EXPORT Task of 31 03 — Export to paper Ditched idea',
  ],
  ['nam', '1 doc found crops Naming Standard'],
])(
  'finds %j in the numbers and titles of every project, by project, each doc with its kind',
  async (words, found) => {
    const { page, sent, last } = await opened(TWO_PROJECTS);
    page.search(words);
    const [field, list] = searchOf(last());
    expect(field).toBe(words);
    expect(list).toBe(found);
    expect(sent).toHaveLength(1);
  },
);

it('opens a doc that was found, and marks its row', async () => {
  const started = await opened(TWO_PROJECTS);
  started.page.search('notes');
  press(started, '31 — Export my notes Item');
  expect(started.sent[1]).toMatchObject({
    path: '/api/doc',
    body: { home: 'work', path: '/homes/work/crops/31/README.md' },
  });
  expect(rowsOf(started.last()).filter((row) => row.includes('*'))).toEqual([
    '*31 — Export my notes Item',
  ]);
});

it('keeps what is at the right while words are typed, and brings the list back as it was unfolded once the field is emptied', async () => {
  const started = await unfolded(LIBRARY, 'crops', 'Prompts · 1', '08 — Ask');
  started.sent[1]!.answer({ html: '<h1>A doc</h1>' });
  await vi.waitFor(() => expect(started.last()).toContain('<h1>A doc</h1>'), { interval: 1 });
  const list = rowsOf(started.last());
  started.page.search('read');
  expect(started.last()).toContain('<h1>A doc</h1>');
  started.page.search('');
  expect(rowsOf(started.last())).toEqual(list);
  expect(started.last()).toContain('<h1>A doc</h1>');
});

it('says that nothing was found, with the words typed, which stay in the field', async () => {
  const { page, last } = await opened(LIBRARY);
  page.search('ex"p<rot');
  expect(searchOf(last())).toEqual([
    'ex&quot;p&lt;rot',
    'No doc has “ex"p<rot” in its number or title.',
  ]);
  expect(textOf(last())).toContain(`Projects · 2 ${TABLE}`);
});

/** What the right side holds. */
const mainOf = (html: string) => /<section class="main">(.*)<\/section><\/div>$/s.exec(html)![1]!;
/** The text of each cell of each item on a dashboard. */
const cellsOf = (html: string) =>
  [...html.matchAll(/<tr><th scope="row">.*?<\/tr>/g)].map(([row]) =>
    [...row.matchAll(/<(t[hd])[^>]*>(.*?)<\/\1>/g)].map(([, , cell]) => textOf(cell!)),
  );

async function dashboardOf(projects: Project[]) {
  const started = await opened({ ...WORK, projects });
  press(
    started,
    rowsOf(started.last()).find((row) => row.startsWith('crops'))!,
  );
  press(started, 'Dashboard');
  return started;
}

it('has a row Dashboard first under every unfolded project, also one with no doc, which shows its dashboard and is marked', async () => {
  const started = await unfolded(LIBRARY, 'fields');
  expect(rowsOf(started.last())).toEqual(['crops', '+fields', 'Dashboard']);
  press(started, 'Dashboard');
  expect(rowsOf(started.last())).toEqual(['crops', '+fields', '*Dashboard']);
  expect(textOf(mainOf(started.last()))).toContain('fields Dashboard');
  expect(started.chosen()).toBe(true);
});

it('shows on a dashboard the open items of its project only, with how many they are', async () => {
  const other = { ...ITEM, item: '31', title: 'Water the fields' };
  const { last } = await dashboardOf([
    { name: 'crops', items: [ITEM, { ...ITEM, item: '25', title: 'Copy a stage' }], docs: NO_DOCS },
    { name: 'fields', items: [other], docs: NO_DOCS },
  ]);
  expect(textOf(mainOf(last()))).toContain('Open items · 2 Item Status Next step Actions');
  expect(cellsOf(last()).map(([item]) => item)).toEqual([
    '24 — Export a baseline',
    '25 — Copy a stage',
  ]);
});

const STOPPED = { ...BUILD, reason: 'The checks failed: make test' };
const ENDED = { ...BUILD, task: null, label: 'done' };

it.each<[string, Partial<OpenItem>, string, string]>([
  [
    'planning',
    { state: 'planning', step: 'design', do: '/msg:design 24' },
    'Planning Design is due, step 2 of 7',
    '/msg:design 24',
  ],
  [
    'not started',
    { state: 'not-started' },
    'Not started Build is due, step 7 of 7',
    '/msg:build 24',
  ],
  [
    'a stopped build',
    { state: 'in-progress', build: STOPPED },
    'In progress Build stopped at task 03 of 5 The checks failed: make test',
    '/msg:build 24',
  ],
  [
    'a clean-up',
    { state: 'done', build: { ...BUILD, task: null, label: 'clean-up' } },
    'Done Build, clean-up',
    '/msg:build 24',
  ],
  [
    'a built item',
    { state: 'done', step: null, do: null, ship: 'waits', build: ENDED },
    'Done Waits to ship',
    '-',
  ],
  [
    'one that waits',
    { state: 'not-started', do: null, waitsFor: ['70'] },
    'Not started Build is due, step 7 of 7 Waits for item 70',
    '-',
  ],
  ['a parked one', { state: 'parked' }, 'Parked', '-'],
])('shows the status and the next step of an item: %s', async (_, item, status, next) => {
  const { last } = await dashboardOf([
    { name: 'crops', items: [{ ...ITEM, ...item }], docs: NO_DOCS },
  ]);
  expect(cellsOf(last())).toEqual([['24 — Export a baseline', status, next, '']]);
});

it('centres the next step of an item and the dash of one with none', async () => {
  const { last } = await dashboardOf([
    {
      name: 'crops',
      items: [
        { ...ITEM, state: 'not-started' },
        {
          ...ITEM,
          item: '25',
          title: 'Copy a stage',
          state: 'done',
          step: null,
          do: null,
          ship: 'waits',
          build: ENDED,
        },
      ],
      docs: NO_DOCS,
    },
  ]);
  expect(mainOf(last())).toMatch(/<th scope="col" class="c">Next step<\/th>/);
  expect(mainOf(last())).toMatch(/<td class="c"><span class="next"><code>\/msg:build 24<\/code>/);
  expect(mainOf(last())).toMatch(/<td class="c">-<\/td>/);
});

it('opens the document of an item from its title on a dashboard', async () => {
  const { page, sent, last } = await dashboardOf(DOCS.projects);
  expect(mainOf(last())).toMatch(
    /<button [^>]*data-action="open" data-path="\/homes\/work\/crops\/24\/README\.md">24 — Export a baseline<\/button>/,
  );
  void page.open(ITEM.doc);
  expect(sent[1]).toMatchObject({ path: '/api/doc', body: { path: ITEM.doc } });
  expect(textOf(mainOf(last()))).toContain('Reading the doc…');
});

it('says on a dashboard that nothing is open', async () => {
  const { last } = await dashboardOf(WORK.projects);
  expect(textOf(mainOf(last()))).toContain('crops Dashboard Open items Nothing is open.');
});

it('keeps the dashboard on a refresh, with what is open then, and leaves it when its project is gone', async () => {
  const { page, sent, last } = await dashboardOf(WORK.projects);
  let refreshing = page.refresh();
  sent[1]!.answer({ ...WORK, projects: [{ name: 'crops', items: [ITEM], docs: NO_DOCS }] });
  await refreshing;
  expect(textOf(mainOf(last()))).toContain('crops Dashboard Open items · 1');
  refreshing = page.refresh();
  sent[2]!.answer({ ...WORK, projects: [{ name: 'fields', items: [], docs: NO_DOCS }] });
  await refreshing;
  expect(textOf(mainOf(last()))).toBe(
    `Back to the list Home ${FACTS} Projects · 1 ${TABLE} fields 0 0 0 -`,
  );
});

it('says on a dashboard, in place of the open items, that msg failed', async () => {
  const { last } = await dashboardOf([{ name: 'crops', failure: FAILURE, docs: NO_DOCS }]);
  expect(textOf(mainOf(last()))).toBe(
    'Back to the list crops Dashboard Open items The open items could not be read: msg failed: no roadmap. Refresh to try again. Open prompts No prompt is open. Open explorations No exploration is open.',
  );
});

it.each<[string, Project, string]>([
  [
    'its project.yml is missing',
    { name: 'crops', failure: { reason: 'no-project-file' } },
    'its project.yml is missing',
  ],
  ['msg answered', { name: 'crops', items: [] }, 'its files could not be read'],
])(
  'unfolds a project that cannot be read to its dashboard, which holds only why: %s',
  async (_, project, why) => {
    const { last } = await dashboardOf([project]);
    expect(rowsOf(last())).toEqual(['+crops Not read', '*Dashboard']);
    expect(textOf(mainOf(last()))).toBe(
      `Back to the list crops Dashboard crops could not be read: ${why}. Refresh to try again.`,
    );
  },
);

const prompt = (number: string, state: OpenRunnable['state'] = 'not-started'): OpenRunnable => ({
  number,
  title: `Ask ${number}`,
  doc: `/homes/work/crops/prompts/${number}.md`,
  state,
  do: state === 'parked' ? null : `/msg:run-prompt ${number}`,
});
/** A prompt as the list at the left has it. */
const listedPrompt = (number: string) => ({
  path: prompt(number).doc,
  number,
  title: `Goal: ask ${number}`,
});
const PROMPT_DOCS = {
  ...NO_DOCS,
  prompts: [listedPrompt('09'), listedPrompt('08'), listedPrompt('07')],
};

it('lists on a dashboard the open prompts of its project with their status and next step, named as the list names them, and opens one', async () => {
  const prompts = [prompt('09'), prompt('08', 'in-progress'), prompt('07', 'parked')];
  const { page, sent, last } = await dashboardOf([
    { name: 'crops', items: [], prompts, docs: PROMPT_DOCS },
    { name: 'fields', items: [], prompts: [prompt('12')], docs: NO_DOCS },
  ]);
  expect(textOf(mainOf(last()))).toBe(
    'Back to the list crops Dashboard Open items Nothing is open. Open prompts · 3 Prompt Status Next step Actions 09 — Goal: ask 09 Not started /msg:run-prompt 09 08 — Goal: ask 08 In progress /msg:run-prompt 08 07 — Goal: ask 07 Parked - Open explorations No exploration is open.',
  );
  expect(mainOf(last())).toMatch(
    /<button [^>]*data-action="open" data-path="\/homes\/work\/crops\/prompts\/09\.md">09 — Goal: ask 09<\/button>/,
  );
  expect(mainOf(last())).toMatch(/<th scope="col" class="c">Next step<\/th>/);
  expect(mainOf(last())).toMatch(
    /<td class="c"><span class="next"><code>\/msg:run-prompt 09<\/code>/,
  );
  expect(mainOf(last())).toMatch(/<td class="c">-<\/td>/);
  expect(mainOf(last())).not.toContain('next step of prompt 07');
  void page.open(prompts[0]!.doc);
  expect(sent[1]).toMatchObject({ path: '/api/doc', body: { path: prompts[0]!.doc } });
});

it('says on a dashboard that no prompt is open', async () => {
  const { last } = await dashboardOf([{ name: 'crops', items: [], prompts: [], docs: NO_DOCS }]);
  expect(textOf(mainOf(last()))).toContain('Open prompts No prompt is open.');
});

it('says on a dashboard that the prompts alone could not be read, and shows the open items', async () => {
  const { last } = await dashboardOf([
    { name: 'crops', items: [ITEM], prompts: FAILURE, docs: NO_DOCS },
  ]);
  expect(textOf(mainOf(last()))).toContain('Open items · 1');
  expect(textOf(mainOf(last()))).toMatch(
    /Open prompts The open prompts could not be read: msg failed: no roadmap\. Refresh to try again\. Open explorations No exploration is open\.$/,
  );
});

it('shows the prompts when the open items cannot be read', async () => {
  const { last } = await dashboardOf([
    { name: 'crops', failure: FAILURE, prompts: [prompt('09')], docs: PROMPT_DOCS },
  ]);
  expect(textOf(mainOf(last()))).toContain(
    'Open prompts · 1 Prompt Status Next step Actions 09 — Goal: ask 09 Not started /msg:run-prompt 09',
  );
});

const exploration = (
  number: string,
  state: OpenRunnable['state'] = 'not-started',
): OpenRunnable => ({
  number,
  title: `Try ${number}`,
  doc: `/homes/work/crops/explorations/${number}.md`,
  state,
  do: state === 'parked' ? null : `/msg:run-exploration ${number}`,
});

it('lists on a dashboard the open explorations under the prompts, named as the list names them, and opens one', async () => {
  const explorations = [
    exploration('03', 'in-progress'),
    exploration('02'),
    exploration('01', 'parked'),
  ];
  const listed = explorations.map(({ doc, number }) => ({
    path: doc,
    number,
    title: `Idea ${number}`,
  }));
  const { page, sent, last } = await dashboardOf([
    {
      name: 'crops',
      items: [],
      prompts: [],
      explorations,
      docs: { ...NO_DOCS, explorations: listed },
    },
  ]);
  expect(textOf(mainOf(last()))).toBe(
    'Back to the list crops Dashboard Open items Nothing is open. Open prompts No prompt is open. Open explorations · 3 Exploration Status Next step Actions 03 — Idea 03 In progress /msg:run-exploration 03 02 — Idea 02 Not started /msg:run-exploration 02 01 — Idea 01 Parked -',
  );
  expect(mainOf(last())).toMatch(
    /<button [^>]*data-action="open" data-path="\/homes\/work\/crops\/explorations\/03\.md">03 — Idea 03<\/button>/,
  );
  expect(mainOf(last())).not.toContain('next step of exploration 01');
  void page.open(explorations[0]!.doc);
  expect(sent[1]).toMatchObject({ path: '/api/doc', body: { path: explorations[0]!.doc } });
});

it('says on a dashboard that the explorations alone could not be read, and shows the items and the prompts', async () => {
  const { last } = await dashboardOf([
    {
      name: 'crops',
      items: [ITEM],
      prompts: [prompt('09')],
      explorations: FAILURE,
      docs: PROMPT_DOCS,
    },
  ]);
  expect(textOf(mainOf(last()))).toContain('Open items · 1');
  expect(textOf(mainOf(last()))).toContain('Open prompts · 1');
  expect(textOf(mainOf(last()))).toMatch(
    /Open explorations The open explorations could not be read: msg failed: no roadmap\. Refresh to try again\.$/,
  );
});

const TWO_OPEN = [prompt('09'), prompt('07', 'parked')];

it('lists on Home every project with how many items, prompts and explorations are open', async () => {
  const { last } = await opened({
    ...WORK,
    projects: [
      { name: 'crops', items: [ITEM], prompts: TWO_OPEN, docs: NO_DOCS },
      { name: 'fields', items: [], prompts: [], docs: NO_DOCS },
    ],
  });
  expect(cellsOf(last())).toEqual([
    ['crops', '1', '2', '0', '-'],
    ['fields', '0', '0', '0', '-'],
  ]);
});

it('opens the dashboard of a project from its name on Home, and unfolds the project in the list', async () => {
  const { page, last } = await opened(WORK);
  expect(mainOf(last())).toMatch(
    /<button [^>]*data-action="dashboard" data-path="fields">fields<\/button>/,
  );
  page.showDashboard('fields');
  expect(textOf(mainOf(last()))).toContain('fields Dashboard');
  expect(rowsOf(last())).toEqual(['crops', '+fields', '*Dashboard']);
});

const homeButton = (html: string) =>
  /<button [^>]*data-action="home"[^>]*>(?:(?!<\/button>).)*Msg Home<\/button>/.exec(html)![0];

it('marks Msg Home while Home shows, and not while a doc or a dashboard does', async () => {
  const { page, last } = await opened(DOCS);
  const marked = () => homeButton(last()).includes('aria-current="page"');
  expect(marked()).toBe(true);
  void page.open(ITEM.doc);
  expect(marked()).toBe(false);
  page.showDashboard('crops');
  expect(marked()).toBe(false);
  page.showHome();
  expect(marked()).toBe(true);
});

it('shows Home again during a search, and keeps what was found', async () => {
  const { page, last } = await opened(DOCS);
  page.showDashboard('crops');
  page.search('sort');
  page.showHome();
  expect(textOf(mainOf(last()))).toContain(`Home ${FACTS} Projects · 2`);
  expect(searchOf(last())).toEqual(['sort', '1 doc found crops 23 — Sort the farms Item']);
});

it.each<[string, HomeAnswer]>([
  ['the home cannot be found', MISSING],
  ['there is no home', NONE],
])('fades Msg Home during the first read and when %s', async (_, answer) => {
  const { page, sent, last } = start();
  const loading = page.load();
  expect(homeButton(last())).toContain(' disabled');
  sent[0]!.answer(answer);
  await loading;
  expect(homeButton(last())).toContain(' disabled');
});

it('says Not read on Home for what cannot be read of a project, with a warning for each above the table', async () => {
  const { last } = await opened({
    ...WORK,
    projects: [
      { name: 'a', failure: { reason: 'no-project-file' } },
      { name: 'b', failure: FAILURE, prompts: TWO_OPEN, docs: NO_DOCS },
      { name: 'c', failure: FAILURE, prompts: FAILURE, docs: NO_DOCS },
      {
        name: 'd',
        failure: FAILURE,
        prompts: { reason: 'failed', message: 'no prompts' },
        docs: NO_DOCS,
      },
      { name: 'e', items: [ITEM], prompts: TWO_OPEN },
      { name: 'f', items: [], prompts: FAILURE, docs: NO_DOCS },
    ],
  });
  const warned = (name: string, why: string) =>
    `${name} could not be read: ${why}. Refresh to try again.`;
  const failed = 'msg failed: no roadmap';
  expect(textOf(mainOf(last()))).toContain(
    `Projects · 6 ${warned('a', 'its project.yml is missing')} ${warned('b', failed)} ${warned('c', failed)} ${warned('d', failed)} ${warned('d', 'msg failed: no prompts')} ${warned('e', 'its files could not be read')} ${warned('f', failed)} ${TABLE}`,
  );
  expect(cellsOf(last())).toEqual([
    ['a', 'Not read', 'Not read', 'Not read', 'Not read'],
    ['b', 'Not read', '2', '0', '-'],
    ['c', 'Not read', 'Not read', '0', '-'],
    ['d', 'Not read', 'Not read', '0', '-'],
    ['e', 'Not read', 'Not read', 'Not read', 'Not read'],
    ['f', '0', 'Not read', '0', '-'],
  ]);
  expect(rowsOf(last())).toContain('f');
});

it('counts on Home the open explorations of each project, between the prompts and the design', async () => {
  const { last } = await opened({
    ...WORK,
    projects: [
      {
        name: 'crops',
        items: [],
        docs: NO_DOCS,
        prompts: TWO_OPEN,
        explorations: [exploration('03'), exploration('01', 'parked')],
      },
      { name: 'fields', items: [], docs: NO_DOCS, prompts: [], explorations: [] },
    ],
  });
  expect(cellsOf(last())).toEqual([
    ['crops', '0', '2', '2', '-'],
    ['fields', '0', '0', '0', '-'],
  ]);
});

it('says Not read in the column of the explorations alone when they cannot be read, and leaves the sidebar alone', async () => {
  const { last } = await opened({
    ...WORK,
    projects: [
      {
        name: 'crops',
        items: [ITEM],
        docs: NO_DOCS,
        prompts: TWO_OPEN,
        explorations: FAILURE,
      },
    ],
  });
  expect(cellsOf(last())).toEqual([['crops', '1', '2', 'Not read', '-']]);
  expect(textOf(mainOf(last()))).toContain(
    `Projects · 1 crops could not be read: msg failed: no roadmap. Refresh to try again. ${TABLE}`,
  );
  expect(rowsOf(last())).toEqual(['crops']);
});

it('warns once above the table when the prompts and the explorations of a project failed for the same reason', async () => {
  const { last } = await opened({
    ...WORK,
    projects: [
      {
        name: 'crops',
        items: [ITEM],
        docs: NO_DOCS,
        prompts: FAILURE,
        explorations: FAILURE,
      },
    ],
  });
  expect(textOf(mainOf(last()))).toContain(
    `Projects · 1 crops could not be read: msg failed: no roadmap. Refresh to try again. ${TABLE}`,
  );
  expect(cellsOf(last())).toEqual([['crops', '1', 'Not read', 'Not read', '-']]);
});

it('links each project on Home to its design, also one of which only the open items failed', async () => {
  const docs = { ...NO_DOCS, artifact: 'https://claude.ai/artifact/x' };
  const { last } = await opened({
    ...WORK,
    projects: [
      { name: 'crops', items: [], docs },
      { name: 'fields', failure: FAILURE, docs },
    ],
  });
  expect(cellsOf(last()).map((cells) => cells[4])).toEqual(['Artifact URL', 'Artifact URL']);
  expect(mainOf(last())).toMatch(
    /<button [^>]*data-action="web" data-path="https:\/\/claude\.ai\/artifact\/x">Artifact URL<\/button>/,
  );
});

const COPY_BUTTON = /<button [^>]*data-action="copy" data-path="([^"]*)"/;

/** The page with a doc open, and what was written to the clipboard. */
async function openedToCopy(
  path = ITEM.doc,
  read: DocAnswer = { html: '<h1>A doc</h1>' },
  write = async () => {},
) {
  const written: string[] = [];
  const started = await opened(DOCS, undefined, undefined, (text) => (written.push(text), write()));
  const opening = started.page.open(path);
  started.sent[1]!.answer(read);
  await opening;
  return { ...started, written };
}

it.each<[string, string, DocAnswer]>([
  ['the document of an item', ITEM.doc, { html: '<h1>A doc</h1>' }],
  ['a doc that the list does not hold', '/homes/work/crops/notes.md', { html: '<h1>A doc</h1>' }],
  ['a design', '/homes/work/crops/24/design.html', { design: '<p>Drawn</p>' }],
])('copies the full path of %s from the button on it', async (_, path, read) => {
  const { page, last, written } = await openedToCopy(path, read);
  expect(COPY_BUTTON.exec(last())?.[1]).toBe(path);
  await page.copy(path);
  expect(written).toEqual([path]);
  expect(textOf(last())).toContain('Path copied');
  expect(last()).not.toMatch(COPY_BUTTON);
});

it('says that the path was copied through a fold, a search and a refresh, until something else is opened or another home is chosen', async () => {
  const { page, sent, last } = await openedToCopy();
  await page.copy(ITEM.doc);
  page.fold('fields');
  page.search('export');
  const refreshing = page.refresh();
  sent[2]!.answer(DOCS);
  await vi.waitFor(() => expect(sent).toHaveLength(4), { interval: 1 });
  sent[3]!.answer({ html: '<h1>A doc</h1>' });
  await refreshing;
  expect(textOf(last())).toContain('Path copied');

  page.showHome();
  void page.open(ITEM.doc);
  sent[4]!.answer({ html: '<h1>A doc</h1>' });
  await vi.waitFor(() => expect(last()).toMatch(COPY_BUTTON), { interval: 1 });
  expect(textOf(last())).not.toContain('Path copied');

  await page.copy(ITEM.doc);
  // Also when the home chosen is never read, so that the doc stays.
  const choosing = page.choose('own');
  sent[5]!.fail();
  await choosing;
  expect(textOf(last())).not.toContain('Path copied');
});

it('says nothing of a copy that ends after something else was opened', async () => {
  let end = () => {};
  const { page, sent, last } = await openedToCopy(
    ITEM.doc,
    undefined,
    () => new Promise<void>((resolve) => (end = resolve)),
  );
  const copying = page.copy(ITEM.doc);
  void page.open('/homes/work/crops/23/README.md');
  sent[2]!.answer({ html: '<h1>Another</h1>' });
  end();
  await copying;
  await vi.waitFor(() => expect(last()).toContain('<h1>Another</h1>'), { interval: 1 });
  expect(textOf(last())).not.toContain('Path copied');
});

it('shows the path to select under the button when the clipboard refuses it', async () => {
  const { page, last } = await openedToCopy(ITEM.doc, undefined, () =>
    Promise.reject(new Error('denied')),
  );
  await page.copy(ITEM.doc);
  expect(textOf(last())).toContain(
    `Copy path The path could not be copied. Select it here: ${ITEM.doc}`,
  );
});

it.each<[string, (request: ReturnType<typeof start>['sent'][number]) => void]>([
  ['says that it could not', (request) => request.answer({ copied: false } as never)],
  ['does not answer', (request) => request.fail()],
])(
  'shows the path to select when the server that copies %s, though the browser would report success',
  async (_, end) => {
    const { page, sent, last } = start(undefined, undefined, async () => {}, true);
    const loading = page.load();
    sent[0]!.answer(DOCS);
    await loading;
    void page.open(ITEM.doc);
    sent[1]!.answer({ html: '<h1>A doc</h1>' });
    await vi.waitFor(() => expect(last()).toContain('<h1>A doc</h1>'), { interval: 1 });
    const copying = page.copy(ITEM.doc);
    end(sent[2]!);
    await copying;
    expect(textOf(last())).toContain(`The path could not be copied. Select it here: ${ITEM.doc}`);
  },
);

it('has no button to copy the path of a doc that could not be read', async () => {
  const { last } = await openedToCopy(ITEM.doc, {});
  expect(textOf(last())).toContain('This doc could not be read');
  expect(last()).not.toMatch(COPY_BUTTON);
});

const PROMPT = prompt('34');
const EXPLORATION = exploration('02');
const ROWS = [
  { name: 'crops', items: [ITEM], prompts: [PROMPT], explorations: [EXPLORATION], docs: NO_DOCS },
];
/** How many rows have their menu open. */
const menusOf = (html: string) =>
  [...html.matchAll(/aria-expanded="true" aria-label="Actions for [^"]*"[^>]*>/g)].length;
const menuOf = (html: string) => /<div class="menu" role="menu">(.*?)<\/div>/.exec(html)?.[1];

/** A dashboard with an item, a prompt and an exploration, and what was written to the clipboard. */
async function dashboardToCopy(write = async () => {}) {
  const written: string[] = [];
  const started = await opened(
    { ...WORK, projects: ROWS },
    undefined,
    undefined,
    (text) => (written.push(text), write()),
  );
  started.page.showDashboard('crops');
  return { ...started, written };
}

it('opens the menu of a row from its three dots, in all three tables, with only one open at a time', async () => {
  const { page, last } = await dashboardToCopy();
  expect(menuOf(last())).toBeUndefined();
  for (const path of [ITEM.doc, PROMPT.doc, EXPLORATION.doc]) {
    page.menu(path);
    expect(menusOf(last())).toBe(1);
    expect(textOf(menuOf(last())!)).toBe('Copy path');
    expect(menuOf(last())).toContain(`data-action="copy" data-path="${path}"`);
  }
  page.menu();
  expect(menuOf(last())).toBeUndefined();
});

it.each([ITEM.doc, PROMPT.doc, EXPLORATION.doc])(
  'copies %s from the menu of its row, and says so there until the menu is closed',
  async (path) => {
    const { page, last, written } = await dashboardToCopy();
    page.menu(path);
    await page.copy(path);
    expect(written).toEqual([path]);
    expect(textOf(menuOf(last())!)).toBe('Path copied');
    expect(textOf(mainOf(last()))).toContain('crops Dashboard');
    page.menu();
    page.menu(path);
    expect(textOf(menuOf(last())!)).toBe('Copy path');
  },
);

it.each([
  [ITEM.doc, `Open items · 1 The path of 24 could not be copied. Select it here: ${ITEM.doc} Item`],
  [
    PROMPT.doc,
    `Open prompts · 1 The path of 34 could not be copied. Select it here: ${PROMPT.doc} Prompt`,
  ],
  [
    EXPLORATION.doc,
    `Open explorations · 1 The path of 02 could not be copied. Select it here: ${EXPLORATION.doc} Exploration`,
  ],
])(
  'closes the menu when %s could not be copied, and warns above the table of its row',
  async (path, words) => {
    const { page, last } = await dashboardToCopy(() => Promise.reject(new Error('denied')));
    page.menu(path);
    await page.copy(path);
    expect(menuOf(last())).toBeUndefined();
    expect(textOf(mainOf(last()))).toContain(words);
  },
);

it('takes the warning of a row away when something else is opened, another home is chosen or another path is copied', async () => {
  let refuse = true;
  const { page, sent, last } = await dashboardToCopy(() =>
    refuse ? Promise.reject(new Error('denied')) : Promise.resolve(),
  );
  const warned = () => textOf(last()).includes('could not be copied');
  const fail = async () => {
    refuse = true;
    await page.copy(ITEM.doc);
    expect(warned()).toBe(true);
  };

  await fail();
  page.showHome();
  page.showDashboard('crops');
  expect(warned()).toBe(false);

  await fail();
  refuse = false;
  await page.copy(PROMPT.doc);
  expect(warned()).toBe(false);

  await fail();
  const choosing = page.choose('own');
  sent[1]!.fail();
  await choosing;
  expect(warned()).toBe(false);
});

const NEXT_BUTTON =
  /<button [^>]*data-action="copy" data-path="\/msg:build 24" aria-label="Copy the next step of item 24" title="Copy next step">/;

it('copies the next step of an item from the button after its command, and ticks it in its place, on the dashboard', async () => {
  const { page, last, written } = await dashboardToCopy();
  expect(mainOf(last())).toMatch(new RegExp(`<code>/msg:build 24</code>${NEXT_BUTTON.source}`));
  await page.copy(ITEM.do!);
  expect(written).toEqual(['/msg:build 24']);
  expect(last()).not.toMatch(NEXT_BUTTON);
  expect(mainOf(last())).toMatch(
    /<code>\/msg:build 24<\/code><span [^>]*aria-label="Next step of item 24 copied" title="Next step copied">/,
  );
  expect(textOf(mainOf(last()))).toContain('crops Dashboard');
});

it('keeps the tick of a next step while the menu of a row opens and closes, until a path is copied', async () => {
  const { page, last } = await dashboardToCopy();
  await page.copy(ITEM.do!);
  page.menu(ITEM.doc);
  page.menu();
  expect(last()).not.toMatch(NEXT_BUTTON);
  await page.copy(PROMPT.doc);
  expect(last()).toMatch(NEXT_BUTTON);
});

it('has no button to copy where there is no next step', async () => {
  const { last } = await dashboardOf([
    { name: 'crops', items: [{ ...ITEM, do: null }], docs: NO_DOCS },
  ]);
  expect(mainOf(last())).not.toContain('data-action="copy"');
});

it('warns above the table with the command when a next step could not be copied', async () => {
  const { page, last } = await dashboardToCopy(() => Promise.reject(new Error('denied')));
  await page.copy(ITEM.do!);
  expect(textOf(mainOf(last()))).toContain(
    'Open items · 1 The next step of 24 could not be copied. Select it here: /msg:build 24 Item',
  );
  expect(last()).toMatch(NEXT_BUTTON);
});

it("takes the warning of a row's path away when a next step is copied", async () => {
  let refuse = true;
  const { page, last } = await dashboardToCopy(async () => {
    if (refuse) throw new Error('denied');
  });
  await page.copy(PROMPT.doc);
  refuse = false;
  await page.copy(ITEM.do!);
  expect(textOf(last())).not.toContain('could not be copied');
});

const PROMPT_BUTTON =
  /<button [^>]*data-action="copy" data-path="\/msg:run-prompt 34" aria-label="Copy the next step of prompt 34" title="Copy next step">/;

it('copies the next step of a prompt from the button after its command, and ticks it in its place, on the dashboard', async () => {
  const { page, last, written } = await dashboardToCopy();
  expect(mainOf(last())).toMatch(
    new RegExp(`<code>/msg:run-prompt 34</code>${PROMPT_BUTTON.source}`),
  );
  await page.copy(PROMPT.do!);
  expect(written).toEqual(['/msg:run-prompt 34']);
  expect(last()).not.toMatch(PROMPT_BUTTON);
  expect(mainOf(last())).toMatch(
    /<code>\/msg:run-prompt 34<\/code><span [^>]*aria-label="Next step of prompt 34 copied" title="Next step copied">/,
  );
  expect(textOf(mainOf(last()))).toContain('crops Dashboard');
});

it('warns above the table of the prompts alone when the next step of a prompt could not be copied', async () => {
  const { page, last } = await dashboardToCopy(() => Promise.reject(new Error('denied')));
  await page.copy(PROMPT.do!);
  expect(textOf(mainOf(last()))).toContain(
    'Open prompts · 1 The next step of 34 could not be copied. Select it here: /msg:run-prompt 34 Prompt',
  );
  expect(textOf(mainOf(last())).match(/could not be copied/g)).toHaveLength(1);
});

const EXPLORATION_BUTTON =
  /<button [^>]*data-action="copy" data-path="\/msg:run-exploration 02" aria-label="Copy the next step of exploration 02" title="Copy next step">/;

it('copies the next step of an exploration from the button after its command, and ticks it in its place', async () => {
  const { page, last, written } = await dashboardToCopy();
  expect(mainOf(last())).toMatch(
    new RegExp(`<code>/msg:run-exploration 02</code>${EXPLORATION_BUTTON.source}`),
  );
  await page.copy(EXPLORATION.do!);
  expect(written).toEqual(['/msg:run-exploration 02']);
  expect(last()).not.toMatch(EXPLORATION_BUTTON);
  expect(mainOf(last())).toMatch(
    /<code>\/msg:run-exploration 02<\/code><span [^>]*aria-label="Next step of exploration 02 copied" title="Next step copied">/,
  );
});

it('warns above the table of the explorations alone when the next step of an exploration could not be copied', async () => {
  const { page, last } = await dashboardToCopy(() => Promise.reject(new Error('denied')));
  await page.copy(EXPLORATION.do!);
  expect(textOf(mainOf(last()))).toContain(
    'Open explorations · 1 The next step of 02 could not be copied. Select it here: /msg:run-exploration 02 Exploration',
  );
  expect(textOf(mainOf(last())).match(/could not be copied/g)).toHaveLength(1);
});

it('puts a circle of its own kind, hidden from a screen reader, before the status in each of the three tables', async () => {
  const states = ['planning', 'not-started', 'in-progress', 'parked', 'done'];
  const items = states.map((state, at) => ({ ...ITEM, item: `2${at}`, state }));
  const { last } = await dashboardOf([
    {
      name: 'crops',
      items,
      prompts: [prompt('09', 'parked')],
      explorations: [exploration('01', 'in-progress')],
      docs: NO_DOCS,
    },
  ]);
  const circles = [
    ...mainOf(last()).matchAll(
      /<span class="dot ([\w-]+)" aria-hidden="true"><\/span><span>([^<]+)/g,
    ),
  ].map(([, kind, word]) => [kind, word]);
  expect(circles).toEqual([
    ['planning', 'Planning'],
    ['not-started', 'Not started'],
    ['in-progress', 'In progress'],
    ['parked', 'Parked'],
    ['done', 'Done'],
    ['parked', 'Parked'],
    ['in-progress', 'In progress'],
  ]);
});

it('gives an item with no state neither a word nor a circle, and keeps the lines under them', async () => {
  const { last } = await dashboardOf([
    { name: 'crops', items: [{ ...ITEM, state: null }], docs: NO_DOCS },
  ]);
  expect(cellsOf(last())[0]![1]).toBe('Build is due, step 7 of 7');
  expect(mainOf(last())).not.toContain('class="dot ');
});

type Started = ReturnType<typeof start>;

/** Chooses a home in the drop-down, and answers its read and the read of the doc that was open there. */
async function goTo({ page, sent }: Started, answer: HomeAnswer, doc?: DocAnswer) {
  const requests = sent.length;
  const choosing = page.choose((answer as { home: string }).home);
  sent[requests]!.answer(answer);
  if (doc) {
    await vi.waitFor(() => expect(sent).toHaveLength(requests + 2), { interval: 1 });
    sent[requests + 1]!.answer(doc);
  }
  await choosing;
}

it('shows again the doc that was open in a home, read again, with the rows as they were', async () => {
  const started = await openedDoc();
  started.page.fold('crops');
  started.page.fold('fields');
  const before = started.last();
  await goTo(started, OWN);
  await goTo(started, DOCS, { html: '<h1>As it is</h1>' });
  expect(started.sent.at(-1)).toMatchObject({
    path: '/api/doc',
    body: { home: 'work', path: ITEM.doc },
  });
  expect(started.last()).toBe(before.replace('As it was', 'As it is'));
});

it.each<[string, (page: Started['page']) => void]>([
  ['the dashboard of a project', (page) => page.showDashboard('crops')],
  ['Home with a row unfolded', (page) => page.fold('fields')],
])('shows again %s in a home that is chosen again', async (_, show) => {
  const started = await opened(DOCS);
  show(started.page);
  const before = started.last();
  await goTo(started, OWN);
  await goTo(started, DOCS);
  expect(started.last()).toBe(before);
});

it('keeps for each home its own', async () => {
  const started = await openedDoc();
  const work = started.last();
  await goTo(started, OWN);
  started.page.showDashboard('garden');
  const own = started.last();
  for (let round = 0; round < 2; round++) {
    await goTo(started, DOCS, { html: '<h1>As it was</h1>' });
    expect(started.last()).toBe(work);
    await goTo(started, OWN);
    expect(started.last()).toBe(own);
  }
});

it('says that the doc that was open could not be read, when it is gone', async () => {
  const started = await openedDoc();
  await goTo(started, OWN);
  await goTo(started, DOCS, {});
  expect(textOf(started.last())).toContain('This doc could not be read');
  expect(started.last()).not.toContain('As it was');
});

it('shows Home when the project of the dashboard that was open is gone', async () => {
  const started = await opened(DOCS);
  started.page.showDashboard('fields');
  await goTo(started, OWN);
  await goTo(started, { ...DOCS, projects: [DOCS.projects[0]!] });
  expect(textOf(started.last())).toContain('Home msg version');
});

it('shows a doc that was still being read only in its own home', async () => {
  const started = await opened(DOCS);
  const opening = started.page.open(ITEM.doc);
  await goTo(started, OWN);
  const own = started.last();
  started.sent[1]!.answer({ html: '<h1>Late</h1>' });
  await opening;
  expect(started.last()).toBe(own);
  await goTo(started, DOCS, { html: '<h1>As it is</h1>' });
  expect(started.last()).toContain('<h1>As it is</h1>');
});

it('keeps what was open when the server does not answer a choice', async () => {
  const { page, sent, last } = await openedDoc();
  const choosing = page.choose('own');
  sent[2]!.fail();
  await choosing;
  expect(textOf(last())).toContain(NO_ANSWER);
  expect(last()).toContain('<h1>As it was</h1>');
});
