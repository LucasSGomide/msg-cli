import type { DocAnswer, HomeAnswer, Wanted, WantedDoc } from '../shared/home';
import { locate } from '../shared/sentences';
import { diagramDrawer, type Mermaid } from './diagrams';
import { renderPage, type OpenDoc, type PageState } from './render';

export interface PageOptions {
  token: string;
  /** The home that the page's address names, if it names one. */
  home?: string;
  /** The home that was shown last in this browser. */
  last?: string;
  /** Takes the name of each home that was read. */
  shown: (home: string) => void;
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  now: () => Date;
  draw: (html: string, chosen: boolean) => void;
  /** Loads the library that draws the diagrams. */
  mermaid: () => Promise<Mermaid>;
  /** Writes to the clipboard. */
  copy: (text: string) => Promise<void>;
  /** The server copies instead, where the browser reports a write that it did not make. */
  serverCopies?: boolean;
  /** Opens a web address in this browser, where the server would open it on another device. */
  openTab?: (url: string) => void;
}

export interface Page {
  load: () => Promise<void>;
  choose: (home: string) => Promise<void>;
  /** Reads the home on the page again. */
  refresh: () => Promise<void>;
  /** Shows the doc of a path at the right. */
  open: (path: string) => Promise<void>;
  showHome: () => void;
  showDashboard: (project: string) => void;
  /** Has a narrow tab show the list, or what is chosen. */
  showList: (listed: boolean) => void;
  /** Shows the docs with these words in place of the list. Without words, the list. */
  search: (words: string) => void;
  /** Opens a web address in a new tab, or has the server open it in the browser. */
  browse: (url: string) => Promise<void>;
  /** Copies a text, and says on the page whether it could. */
  copy: (text: string) => Promise<void>;
  /** Opens the menu of the row of a path, or closes it when it is open. Without a path, closes the one that is open. */
  menu: (path?: string) => void;
  /** Folds a row of the list, or unfolds it. */
  fold: (key: string) => void;
}

export function createPage({
  token,
  home,
  last,
  shown,
  fetch,
  now,
  draw,
  mermaid,
  copy: write,
  serverCopies,
  openTab,
}: PageOptions): Page {
  const drawDiagrams = diagramDrawer(mermaid);
  let state: PageState = { unanswered: false, unfolded: new Set() };
  /** What "Refresh" asks for. */
  let wanted: Wanted = { home, last };
  let lastRead = 0;
  /** What was open in each home that was left, for as long as the tab lives. */
  const left = new Map<string, Pick<PageState, 'doc' | 'dashboard' | 'unfolded'>>();

  function set(change: Partial<PageState>) {
    // What is chosen: a doc has a full path, which no project's name is.
    const chosen = () => state.doc?.path ?? state.dashboard;
    const before = chosen();
    state = { ...state, ...change };
    // What was said of a copy belongs to what was chosen then.
    if (chosen() !== before) state.copied = state.menu = undefined;
    draw(renderPage(state, now()), chosen() !== before);
  }

  async function post<Answer>(
    path: string,
    body: Wanted | WantedDoc | { url: string } | { text: string },
  ): Promise<Answer> {
    const answer = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Msg-Homes-Token': token },
      body: JSON.stringify(body),
    });
    if (!answer.ok) throw new Error(`${path} answered ${answer.status}`);
    return (await answer.json()) as Answer;
  }

  async function read(path: string, asked: Wanted, choice?: string) {
    const thisRead = ++lastRead;
    set({
      reading: { choice, refresh: path === '/api/refresh' },
      unanswered: false,
      ...(choice !== undefined && { copied: undefined, menu: undefined }),
    });
    const answer = await post<HomeAnswer>(path, asked).catch(() => undefined);
    if (thisRead !== lastRead) return;
    if (!answer) return set({ reading: undefined, unanswered: true });
    if (answer.state === 'read') {
      wanted = { home: answer.home };
      shown(answer.home);
    } else wanted = asked;
    const before = state.answer;
    const sameHome =
      choice === undefined &&
      answer.state === 'read' &&
      before?.state === 'read' &&
      before.home === answer.home;
    if (!sameHome && before?.state === 'read') left.set(before.home, state);
    const kept = sameHome ? state : answer.state === 'read' ? left.get(answer.home) : undefined;
    const doc = kept?.doc;
    const dashboard =
      answer.state === 'read' && answer.projects.some(({ name }) => name === kept?.dashboard)
        ? kept?.dashboard
        : undefined;
    set({
      reading: undefined,
      answer,
      doc,
      dashboard,
      unfolded: kept?.unfolded ?? new Set(),
      ...(!sameHome && { listed: false }),
    });
    if (doc) await open(doc.path);
  }

  async function open(path: string) {
    const { answer, doc: before } = state;
    if (answer?.state !== 'read') return;
    const again = before?.path === path ? before : undefined;
    const doc: OpenDoc = { path, read: again?.read };
    // A doc read again leaves the list as the developer folded it.
    const shown = again ? [] : (locate(path, answer.projects)?.keys ?? []);
    set({ doc, unfolded: new Set([...state.unfolded, ...shown]), unanswered: false });
    const read = await post<DocAnswer>('/api/doc', { home: answer.home, path }).catch(
      () => undefined,
    );
    if (read?.html !== undefined) read.html = await drawDiagrams(read.html);
    // Something else was chosen meanwhile, or a refresh reads the doc again.
    if (state.doc !== doc) return;
    if (read) set({ doc: { ...doc, read } });
    else set({ doc: before?.read && before, unanswered: true });
  }

  async function copy(text: string) {
    const copied: PageState['copied'] = { text };
    set({ copied });
    // The browser's write starts here, within the click: Safari refuses it later.
    const failing = serverCopies
      ? post<{ copied: boolean }>('/api/copy', { text }).then(({ copied }) => !copied)
      : write(text).then(() => false);
    const failed = await failing.catch(() => true);
    // Something else was chosen or copied meanwhile.
    // The warning of a row stands above its table, so its menu closes.
    if (state.copied === copied)
      set({ copied: { text, failed }, ...(failed && state.menu === text && { menu: undefined }) });
  }

  return {
    load: () => read('/api/home', wanted),
    choose: (home) => read('/api/home', { home }, home),
    refresh: () => read('/api/refresh', wanted),
    open: (path) => {
      // Not in `open` itself, which a refresh uses too and leaves the list on screen.
      state.listed = false;
      return open(path);
    },
    copy,
    menu: (path) => {
      if (path === undefined && state.menu === undefined) return;
      // A menu opened again offers to copy again. What could not be copied stays to be selected.
      // The tick of a next step is not the menu's to take away.
      const said = state.copied?.failed === false && [state.menu, path].includes(state.copied.text);
      set({ menu: state.menu === path ? undefined : path, ...(said && { copied: undefined }) });
    },
    showHome: () => set({ doc: undefined, dashboard: undefined, listed: false }),
    showDashboard: (dashboard) =>
      set({
        doc: undefined,
        dashboard,
        listed: false,
        unfolded: new Set([...state.unfolded, dashboard]),
      }),
    showList: (listed) => set({ listed }),
    search: (search) => set({ search }),
    // The tab opens before anything is awaited, or the browser stops it.
    browse: async (url) => {
      if (openTab) return openTab(url);
      await post('/api/open', { url }).catch(() => set({ unanswered: true }));
    },
    fold: (key) => {
      const unfolded = new Set(state.unfolded);
      if (!unfolded.delete(key)) unfolded.add(key);
      set({ unfolded });
    },
  };
}
