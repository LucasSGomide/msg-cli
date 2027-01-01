import type {
  DocAnswer,
  Failure,
  HomeAnswer,
  ListedDoc,
  OpenItem,
  OpenRunnable,
  Project,
  ProjectDocs,
} from '../shared/home';
import * as say from '../shared/sentences';

export interface OpenDoc {
  path: string;
  /** Undefined until it was read. */
  read?: DocAnswer;
}

export interface PageState {
  /** The last answer. Undefined until the first one. */
  answer?: HomeAnswer;
  /** The read that runs, with the home when it was chosen in the drop-down. A `refresh` fetches the home too. */
  reading?: { choice?: string; refresh: boolean };
  /** Whether the server gave no answer to the last request. */
  unanswered: boolean;
  /** The doc at the right. Without one, the dashboard or "Home" stands there. */
  doc?: OpenDoc;
  /** The name of the project whose dashboard is chosen. */
  dashboard?: string;
  /** Whether a narrow tab shows the list in place of what is chosen. */
  listed?: boolean;
  /** The keys of the rows of the list that are unfolded. */
  unfolded: ReadonlySet<string>;
  /** The words in the search field. */
  search?: string;
  /** The path of the row whose menu is open. */
  menu?: string;
  /** What was copied last. Without `failed`, the clipboard has not answered yet. */
  copied?: { text: string; failed?: boolean };
}

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };

/** Makes a text safe between tags and in a double-quoted attribute. */
const escaped = (text: string) => text.replace(/[&<>"]/g, (character) => ENTITIES[character]!);

function picker(homes: string[], shown: string | undefined): string {
  if (homes.length === 0) return '';
  const options = homes.map(
    (home) =>
      `<option value="${escaped(home)}"${home === shown ? ' selected' : ''}>${escaped(home)}</option>`,
  );
  // With no option for what is shown, a browser would show the first home as chosen, and choosing it would do nothing.
  if (shown === undefined || !homes.includes(shown))
    options.unshift(`<option value="" selected disabled hidden>${say.CHOOSE}</option>`);
  return `<select class="sel" data-action="choose" aria-label="${say.HOME_PICKER}">${options.join('')}</select>`;
}

/** Whether the read that runs has nothing to keep on the page: no home was read yet, or another one was chosen. */
const startsEmpty = ({ answer, reading }: PageState) =>
  reading !== undefined && (answer === undefined || reading.choice !== undefined);

const readingLine = ({ reading }: PageState) => (reading?.refresh ? say.FETCHING : say.READING);

function statusLine(state: PageState, now: Date): string {
  if (startsEmpty(state)) return '';
  const line = state.reading
    ? readingLine(state)
    : state.answer?.state === 'read'
      ? say.readLine(state.answer.readAt, now)
      : undefined;
  return line === undefined ? '' : `<span class="read" role="status">${line}</span>`;
}

const HOUSE = `<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11 12 3l9 8M5 9v12h14V9M10 21v-7h4v7"></path></svg>`;

function homeButton(state: PageState): string {
  const read = !startsEmpty(state) && state.answer?.state === 'read';
  const current =
    read && !state.listed && !state.doc && state.dashboard === undefined
      ? ' aria-current="page"'
      : '';
  return `<button type="button" class="button home" data-action="home"${current}${read ? '' : ' disabled'}>${HOUSE}${say.HOME_BUTTON}</button>`;
}

function header(state: PageState, now: Date): string {
  const { answer, reading } = state;
  const shown = reading?.choice ?? (answer && 'home' in answer ? answer.home : undefined);
  const refresh = `<button type="button" class="button" data-action="refresh"${reading ? ' disabled' : ''}>${reading ? say.READING_BUTTON : say.REFRESH}</button>`;
  return `<header class="top"><h1 class="sr">${say.TITLE}</h1>${homeButton(state)}${picker(answer?.homes ?? [], shown)}<span class="grow"></span>${statusLine(state, now)}${refresh}</header>`;
}

function gitBand(state: PageState, now: Date): string {
  const { answer } = state;
  if (startsEmpty(state) || answer?.state !== 'read') return '';
  const words = say
    .gitWords(answer.git)
    .map((text) => `<span>${escaped(text)}</span>`)
    .join('');
  const fetched =
    'remote' in answer.git && answer.git.remote
      ? `<span class="small">${say.fetchedLine(answer.git.remote.fetched, now)}</span>`
      : '';
  return `<section class="git" aria-label="Git status of the home"><strong>${say.GIT_STATUS}</strong>${words}<span class="grow"></span>${fetched}</section>`;
}

function screen({ title, text }: say.Words): string {
  const drawn = [say.INIT_COMMAND, say.LINK_COMMAND]
    .map(escaped)
    .reduce((all, code) => all.replace(code, `<code>${code}</code>`), escaped(text));
  return `<section class="screen"><h2>${escaped(title)}</h2><p>${drawn}</p></section>`;
}

const warning = (words: string) => `<div class="band warning" role="alert">${words}</div>`;

const section = (title: string, content: string) =>
  `<section class="proj"><h3>${title}</h3>${content}</section>`;

/** A section of a dashboard: its table with how many rows it has, or what says that there is none. */
function listing(
  title: string,
  columns: string[],
  rows: string[],
  none: string,
  warnings = '',
  kind = '',
): string {
  if (rows.length === 0) return section(title, `<p>${none}</p>`);
  const centred = [say.NEXT_STEP, say.ACTIONS];
  const head = columns
    .map(
      (column) => `<th scope="col"${centred.includes(column) ? ' class="c"' : ''}>${column}</th>`,
    )
    .join('');
  return section(
    `${title} · ${rows.length}`,
    `${warnings}<table class="ptab${kind && ` ${kind}`}" aria-label="${title}"><thead><tr>${head}</tr></thead><tbody>${rows.join('')}</tbody></table>`,
  );
}

const titleCell = (path: string, name: string) =>
  `<th scope="row"><button type="button" class="link" data-action="open" data-path="${escaped(path)}">${escaped(name)}</button></th>`;

type Copying = Pick<PageState, 'menu' | 'copied'>;

/** The last cell of a row: the three dots, and under them the menu when it is open. */
function actions(path: string, row: string, { menu, copied }: Copying): string {
  const open = menu === path;
  const copy =
    copied?.text === path && copied.failed === false
      ? `<span role="status">${TICK}${say.PATH_COPIED}</span>`
      : `<button type="button" role="menuitem" data-action="copy" data-path="${escaped(path)}">${COPY_ICON}${say.COPY_PATH}</button>`;
  const dots = `<button type="button" class="dots" data-action="menu" data-path="${escaped(path)}" aria-haspopup="menu" aria-expanded="${open}" aria-label="${escaped(say.actionsFor(row))}" title="${say.ACTIONS}">${DOTS}</button>`;
  return `<td class="c"><div class="acts">${dots}${open ? `<div class="menu" role="menu">${copy}</div>` : ''}</div></td>`;
}

const byHand = (words: string, path: string) =>
  warning(`${words}<code class="path">${escaped(path)}</code>`);

/** The warning of the row whose text could not be copied, when it is in this table. */
function rowNotCopied(
  rows: { text: string; number: string }[],
  { copied }: Copying,
  words = say.rowPathNotCopied,
): string {
  const row = copied?.failed ? rows.find(({ text }) => text === copied.text) : undefined;
  return row ? byHand(escaped(words(row.number)), row.text) : '';
}

/** The command of a next step, with its copy button or the tick that takes its place. */
function nextStep(row: string, command: string, { copied }: Copying): string {
  const control =
    copied?.text === command && copied.failed === false
      ? `<span class="button step done" role="status" aria-label="${escaped(say.nextCopiedOf(row))}" title="${say.NEXT_COPIED}">${TICK}</span>`
      : `<button type="button" class="button step" data-action="copy" data-path="${escaped(command)}" aria-label="${escaped(say.copyNextOf(row))}" title="${say.COPY_NEXT}">${COPY_ICON}</button>`;
  return `<span class="next"><code>${escaped(command)}</code>${control}</span>`;
}

/** The status of a row: its circle and its word, with what stands under the word. */
function status(state: string | null | undefined, under = ''): string {
  const word = say.ITEM_STATES[state ?? ''];
  if (word === undefined) return under;
  return `<span class="state"><span class="dot ${state}" aria-hidden="true"></span><span>${word}${under}</span></span>`;
}

function itemLine(item: OpenItem, copying: Copying): string {
  const under = say
    .statusLines(item)
    .map((line) => `<span class="small">${escaped(line)}</span>`)
    .join('');
  const command = say.nextStep(item);
  const next =
    command === undefined
      ? '<td class="c">-</td>'
      : `<td class="c">${nextStep(`item ${item.item}`, command, copying)}</td>`;
  return `<tr>${titleCell(item.doc, say.itemName(item))}<td>${status(item.state, under)}</td>${next}${actions(item.doc, `item ${item.item}`, copying)}</tr>`;
}

function dashboardItems(shown: Project, copying: Copying): string {
  if ('failure' in shown)
    return section(say.OPEN_ITEMS, warning(escaped(say.itemsNotRead(shown.failure))));
  const commands = shown.items.flatMap((item) => {
    const command = say.nextStep(item);
    return command === undefined ? [] : [{ text: command, number: item.item }];
  });
  const notCopied =
    rowNotCopied(
      shown.items.map(({ doc, item }) => ({ text: doc, number: item })),
      copying,
    ) + rowNotCopied(commands, copying, say.nextNotCopied);
  return listing(
    say.OPEN_ITEMS,
    say.ITEM_COLUMNS,
    shown.items.map((item) => itemLine(item, copying)),
    say.NOTHING_OPEN,
    notCopied,
  );
}

const PROMPTS = {
  kind: 'prompt',
  title: say.OPEN_PROMPTS,
  columns: say.PROMPT_COLUMNS,
  none: say.NO_PROMPT,
  notRead: say.promptsNotRead,
};
const EXPLORATIONS = {
  kind: 'exploration',
  title: say.OPEN_EXPLORATIONS,
  columns: say.EXPLORATION_COLUMNS,
  none: say.NO_EXPLORATION,
  notRead: say.explorationsNotRead,
};

/** The section of the open prompts, or of the open explorations. */
function dashboardRunnables(
  { kind, title, columns, none, notRead }: typeof PROMPTS,
  open: OpenRunnable[] | Failure,
  listed: ListedDoc[],
  copying: Copying,
): string {
  if (!Array.isArray(open)) return section(title, warning(escaped(notRead(open))));
  const rows = open.map((one) => {
    // msg's own title leaves out the "Goal:" of a prompt that the list shows.
    const name = say.docName(
      listed.find(({ path }) => path === one.doc) ?? { ...one, path: one.doc },
    );
    const row = `${kind} ${one.number}`;
    const next =
      one.do === null
        ? '<td class="c">-</td>'
        : `<td class="c">${nextStep(row, one.do, copying)}</td>`;
    return `<tr>${titleCell(one.doc, name)}<td>${status(one.state)}</td>${next}${actions(one.doc, row, copying)}</tr>`;
  });
  const numbered = open.map(({ doc, number }) => ({ text: doc, number }));
  const commands = open.flatMap(({ do: command, number }) =>
    command === null ? [] : [{ text: command, number }],
  );
  const notCopied =
    rowNotCopied(numbered, copying) + rowNotCopied(commands, copying, say.nextNotCopied);
  return listing(title, columns, rows, none, notCopied, 'runs');
}

function dashboard(shown: Project, copying: Copying): string {
  const head = `<div class="head"><p class="crumb">${escaped(shown.name)}</p><h2>${say.DASHBOARD}</h2></div>`;
  if (!shown.docs) return head + warning(escaped(whyProjectNotRead(shown)));
  const prompts = dashboardRunnables(PROMPTS, shown.prompts ?? [], shown.docs.prompts, copying);
  const explorations = dashboardRunnables(
    EXPLORATIONS,
    shown.explorations ?? [],
    shown.docs.explorations,
    copying,
  );
  return head + dashboardItems(shown, copying) + prompts + explorations;
}

const whyProjectNotRead = (shown: Project) =>
  'failure' in shown ? say.notRead(shown.name, shown.failure) : say.filesNotRead(shown.name);

function projectRow(shown: Project): string {
  const items = shown.docs && 'items' in shown ? shown.items.length : say.NOT_READ;
  const count = (list: Project['prompts'] = []) =>
    shown.docs && Array.isArray(list) ? list.length : say.NOT_READ;
  const prompts = count(shown.prompts);
  const explorations = count(shown.explorations);
  const name = `<button type="button" class="link" data-action="dashboard" data-path="${escaped(shown.name)}">${escaped(shown.name)}</button>`;
  const address = shown.docs?.artifact;
  const link =
    address === undefined
      ? '-'
      : `<button type="button" class="link" data-action="web" data-path="${escaped(address)}">${say.ARTIFACT_LINK}</button>`;
  const design = shown.docs ? link : say.NOT_READ;
  return `<tr><th scope="row">${name}</th><td class="c">${items}</td><td class="c">${prompts}</td><td class="c">${explorations}</td><td class="c">${design}</td></tr>`;
}

/** The warnings of a project above the table of "Home": one for each reason why something of it could not be read. */
function projectWarnings(shown: Project): string[] {
  if (!shown.docs) return [whyProjectNotRead(shown)];
  const failures = [
    'failure' in shown ? shown.failure : undefined,
    Array.isArray(shown.prompts) ? undefined : shown.prompts,
    Array.isArray(shown.explorations) ? undefined : shown.explorations,
  ];
  return [
    ...new Set(failures.flatMap((failure) => (failure ? [say.notRead(shown.name, failure)] : []))),
  ];
}

function facts({ msgVersion, account }: Extract<HomeAnswer, { state: 'read' }>): string {
  const values = [
    msgVersion,
    ...[account.gitName, account.email, account.github].map((value) => value ?? say.NOT_RECORDED),
  ];
  return `<dl class="facts">${say.FACTS.map((fact, at) => `<div><dt>${fact}</dt><dd>${escaped(values[at]!)}</dd></div>`).join('')}</dl>`;
}

function home(answer: Extract<HomeAnswer, { state: 'read' }>): string {
  const { projects } = answer;
  const title = `<h2>${say.HOME}</h2>${facts(answer)}`;
  if (projects.length === 0) return title + screen(say.NO_PROJECT);
  const warned = projects.flatMap(projectWarnings);
  const warnings = warned.map((words) => warning(escaped(words))).join('');
  const head = say.PROJECT_COLUMNS.map(
    (column, at) => `<th scope="col"${at ? ' class="c"' : ''}>${column}</th>`,
  ).join('');
  const table = `<table class="ptab projects" aria-label="${say.PROJECT_TABLE}"><thead><tr>${head}</tr></thead><tbody>${projects.map(projectRow).join('')}</tbody></table>`;
  return title + section(`${say.PROJECTS} · ${projects.length}`, warnings + table);
}

interface Row {
  /** How deep in the list: a project is at none. */
  level: 0 | 1 | 2 | 3;
  label: string;
  kind?: string | number;
  action?: 'fold' | 'open' | 'dashboard';
  path?: string;
  expanded?: boolean;
  current?: boolean;
}

const chevron = (open: boolean) =>
  `<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${open ? 'm6 9 6 6 6-6' : 'm9 6 6 6-6 6'}"></path></svg>`;

/** A row with no action is a `div`: there is nothing to press. */
function row({ level, label, kind, action, path, expanded, current }: Row): string {
  const tag = action ? 'button' : 'div';
  const does = action ? ` type="button"` : '';
  const data = action
    ? ` data-action="${action}"${path === undefined ? '' : ` data-path="${escaped(path)}"`}`
    : '';
  const state = `${expanded === undefined ? '' : ` aria-expanded="${expanded}"`}${current ? ' aria-current="page"' : ''}`;
  const after = kind === undefined ? '' : ` <span class="small">${kind}</span>`;
  return `<${tag}${does} class="row l${level}"${data}${state} title="${escaped(label)}">${expanded === undefined ? '' : chevron(expanded)}<span class="name">${escaped(label)}</span>${after}</${tag}>`;
}

/** Every doc with a number or a title. A design has neither of its own. */
function docsOf(docs: ProjectDocs): (ListedDoc & { kind: string })[] {
  return say.GROUPS.flatMap(([group, , kind]) =>
    group === 'items'
      ? docs.items.flatMap((item) => [
          { ...item, kind },
          ...item.tasks.map((task) => ({ ...task, kind: say.taskKind(item) })),
        ])
      : docs[group].map((listed) => ({ ...listed, kind })),
  );
}

/** What takes the place of the list during a search. */
function found(projects: Project[], words: string, current: string | undefined): string {
  const wanted = words.toLowerCase();
  let count = 0;
  const rows = projects.flatMap(({ name, docs }) => {
    const matches = (docs ? docsOf(docs) : []).filter(({ number, title }) =>
      [number, title].some((text) => text?.toLowerCase().includes(wanted)),
    );
    count += matches.length;
    const rowOf = (match: (typeof matches)[number]) =>
      row({
        level: 1,
        label: say.docName(match),
        kind: match.kind,
        action: 'open',
        path: match.path,
        current: current === match.path,
      });
    return matches.length === 0 ? [] : [row({ level: 0, label: name }), ...matches.map(rowOf)];
  });
  return `<p class="found" role="status">${escaped(say.foundLine(count, words))}</p>${rows.join('')}`;
}

function docList(
  { projects }: Extract<HomeAnswer, { state: 'read' }>,
  { doc, dashboard, unfolded, search = '' }: PageState,
): string {
  const field = `<input type="search" class="search" data-action="find" aria-label="${say.FIND}" placeholder="${say.FIND}" value="${escaped(search)}">`;
  const nav = (content: string) =>
    `<nav class="docs" aria-label="Docs of the home">${field}${content}</nav>`;
  if (search.trim()) return nav(found(projects, search.trim(), doc?.path));

  const docRow = (level: Row['level'], path: string, label: string) =>
    row({ level, label, action: 'open', path, current: doc?.path === path });
  const folding = (level: Row['level'], key: string, label: string, content: () => string[]) => {
    const expanded = unfolded.has(key);
    return [
      row({ level, label, action: 'fold', path: key, expanded }),
      ...(expanded ? content() : []),
    ];
  };

  const projectRows = ({ name, docs, ...read }: Project): string[] => {
    const kind = !docs || 'failure' in read ? say.NOT_READ : undefined;
    const expanded = unfolded.has(name);
    const head = row({ level: 0, label: name, kind, action: 'fold', path: name, expanded });
    if (!expanded) return [head];
    const own = row({
      level: 2,
      label: say.DASHBOARD,
      action: 'dashboard',
      path: name,
      current: !doc && dashboard === name,
    });
    if (!docs) return [head, own];
    return [
      head,
      own,
      ...say.GROUPS.filter(([group]) => docs[group].length).flatMap(([group, label]) =>
        folding(1, say.groupKey(name, group), `${label} · ${docs[group].length}`, () =>
          group === 'items'
            ? docs.items.flatMap((item) =>
                folding(2, item.path, say.docName(item), () => [
                  docRow(3, item.path, say.DOCUMENT),
                  ...(item.design ? [docRow(3, item.design, say.DESIGN)] : []),
                  ...item.tasks.map((task) => docRow(3, task.path, say.taskName(task))),
                ]),
              )
            : docs[group].map((listed) => docRow(2, listed.path, say.docName(listed))),
        ),
      ),
    ];
  };

  return nav(projects.flatMap(projectRows).join(''));
}

// The sandbox runs no script, and lets the page measure the design. `inert` keeps the mouse and the keyboard out of it.
function design(html: string, artifact: string | undefined): string {
  const address =
    artifact === undefined
      ? ''
      : `<p class="artifact">${say.ARTIFACT} <button type="button" class="link" data-action="web" data-path="${escaped(artifact)}">${escaped(artifact)}</button></p>`;
  return `${address}<div class="design"><iframe title="${say.DESIGN}" sandbox="allow-same-origin" inert scrolling="no" srcdoc="${escaped(html)}"></iframe></div>`;
}

const icon = (path: string) =>
  `<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;

const COPY_ICON = icon(
  `<rect x="8" y="8" width="14" height="14" rx="2"></rect><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"></path>`,
);
const TICK = icon(`<path d="M4 12l5 5L20 6"></path>`);
const DOTS = `<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="2"></circle><circle cx="12" cy="12" r="2"></circle><circle cx="12" cy="19" r="2"></circle></svg>`;

/** The line that says where the doc is, with "Copy path" at its right, and under it the path when it could not be copied. */
function placeAndCopy(path: string, line: string, copied: PageState['copied']): string {
  const failed = copied?.text === path ? copied.failed : undefined;
  const control =
    failed === false
      ? `<span class="copied" role="status">${TICK}${say.PATH_COPIED}</span>`
      : `<button type="button" class="button copy" data-action="copy" data-path="${escaped(path)}">${COPY_ICON}${say.COPY_PATH}</button>`;
  return `<div><div class="where">${line}${control}</div>${failed ? byHand(say.PATH_NOT_COPIED, path) : ''}</div>`;
}

function openDoc(
  { path, read }: OpenDoc,
  place: string | undefined,
  copied: PageState['copied'],
): string {
  const line = `<p class="crumb">${escaped(place ?? '')}</p>`;
  if (!read) return `${line}<p role="status">${say.READING_DOC}</p>`;
  if (read.design === undefined && read.html === undefined) return line + screen(say.DOC_NOT_READ);
  const content =
    read.design !== undefined
      ? design(read.design, read.artifact)
      : `<article class="doc">${read.html}</article>`;
  return placeAndCopy(path, line, copied) + content;
}

function columns(answer: Extract<HomeAnswer, { state: 'read' }>, state: PageState): string {
  const { doc } = state;
  const chosen = answer.projects.find(({ name }) => name === state.dashboard);
  if (answer.projects.length === 0) return `<section class="main">${home(answer)}</section>`;
  // In a narrow tab the list and what is chosen take turns, and this button, which only shows there, brings the list.
  const back = `<button type="button" class="button back" data-action="list">${say.BACK}</button>`;
  const main = doc
    ? openDoc(doc, say.locate(doc.path, answer.projects)?.place, state.copied)
    : chosen
      ? dashboard(chosen, state)
      : home(answer);
  return `<div class="cols${state.listed ? ' listed' : ''}">${docList(answer, state)}<section class="main">${back}${main}</section></div>`;
}

function body(state: PageState): string {
  const { answer, reading } = state;
  if (startsEmpty(state))
    return `<section class="screen" role="status"><h2>${readingLine(state)}</h2>${reading?.choice === undefined ? '' : `<p>${escaped(reading.choice)}</p>`}</section>`;
  switch (answer?.state) {
    case undefined:
      return '';
    case 'read':
      return columns(answer, state);
    case 'missing':
      return screen(say.missing(answer));
    case 'none':
      return screen(say.none(answer));
  }
}

function bands(state: PageState, now: Date): string {
  const { answer, unanswered } = state;
  const shown = unanswered ? [`<div class="band error" role="alert">${say.NO_ANSWER}</div>`] : [];
  if (!startsEmpty(state) && answer?.state === 'read' && answer.fetchFailure !== undefined) {
    const fetched = 'remote' in answer.git ? answer.git.remote?.fetched : undefined;
    shown.push(
      `<div class="band warning" role="alert">${escaped(say.notFetched(answer.fetchFailure, fetched, now))}</div>`,
    );
  }
  return shown.length === 0 ? '' : `<div class="bands">${shown.join('')}</div>`;
}

export function renderPage(state: PageState, now: Date): string {
  return header(state, now) + gitBand(state, now) + bands(state, now) + body(state);
}
