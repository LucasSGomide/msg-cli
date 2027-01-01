import { afterEach, beforeEach, expect, it, vi } from 'vitest';

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ addEventListener: () => {} }));
  vi.stubGlobal('history', { replaceState: () => {} });
  const kept = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
  });
});
afterEach(() => vi.unstubAllGlobals());

it('reads the home that the address names, then the home chosen in the drop-down, then opens a doc of it and a web address, goes back and refreshes', async () => {
  const sent: unknown[] = [];
  const listeners: Record<string, (event: object) => void> = {};
  const app = {
    innerHTML: '',
    querySelector: () => null,
    addEventListener: (type: string, listener: (event: object) => void) =>
      (listeners[type] = listener),
  };
  vi.stubGlobal('location', { search: '?home=My%20own' });
  vi.stubGlobal('document', {
    activeElement: null,
    getElementById: () => app,
    querySelector: () => ({ content: 'a'.repeat(64) }),
  });
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    sent.push([url, body]);
    if (url === '/api/doc') return Response.json({ html: '<h1>A doc</h1>' });
    return Response.json({
      state: 'read',
      homes: ['work', 'own'],
      home: body.home ?? 'work',
      readAt: '2026-12-29T17:03:00Z',
      git: { changed: 0 },
      msgVersion: '0.5.0',
      account: {},
      projects: [{ name: 'garden', items: [] }],
    });
  });
  await import('../../src/dashboard/page/main');
  await vi.waitFor(() => expect(app.innerHTML).toContain('Read 29'), { interval: 1 });
  listeners.change!({ target: { value: 'own' } });
  await vi.waitFor(() => expect(app.innerHTML).toContain('Read 29'), { interval: 1 });
  const click = (dataset: object) =>
    listeners.click!({
      target: { closest: (selector: string) => (selector === 'a' ? null : { dataset }) },
    });
  click({ action: 'open', path: '/homes/own/doc.md' });
  await vi.waitFor(() => expect(app.innerHTML).toContain('<h1>A doc</h1>'), { interval: 1 });
  click({ action: 'web', path: 'https://a.example/' });
  expect(app.innerHTML).toContain('<h1>A doc</h1>');
  // A link of a diagram, whose address the library writes as `xlink:href` on a node and as `href` in a label.
  const preventDefault = vi.fn();
  for (const name of ['xlink:href', 'href']) {
    const link = {
      getAttribute: (asked: string) => (asked === name ? `https://b.example/${name}` : null),
    };
    listeners.click!({ target: { closest: () => link }, preventDefault });
  }
  expect(preventDefault).toHaveBeenCalledTimes(2);
  click({ action: 'home' });
  expect(app.innerHTML).not.toContain('<h1>A doc</h1>');
  click({ action: 'refresh' });
  expect(sent).toEqual([
    ['/api/home', { home: 'My own' }],
    ['/api/home', { home: 'own' }],
    ['/api/doc', { home: 'own', path: '/homes/own/doc.md' }],
    ['/api/open', { url: 'https://a.example/' }],
    ['/api/open', { url: 'https://b.example/xlink:href' }],
    ['/api/open', { url: 'https://b.example/href' }],
    ['/api/refresh', { home: 'own' }],
  ]);
});

/** The page at an address, before a server that has two homes. */
async function pageAt(search: string) {
  const homes = ['My own', 'a&b'];
  const location = { search };
  const asked: unknown[] = [];
  const listeners: Record<string, (event: object) => void> = {};
  const app = {
    innerHTML: '',
    querySelector: () => null,
    addEventListener: (type: string, listener: (event: object) => void) =>
      (listeners[type] = listener),
  };
  vi.stubGlobal('location', location);
  // It has nothing that adds a step, so a page that adds one fails.
  vi.stubGlobal('history', {
    replaceState: (_state: unknown, _title: string, address: string) =>
      (location.search = new URL(address, 'http://127.0.0.1').search),
  });
  vi.stubGlobal('document', {
    activeElement: null,
    getElementById: () => app,
    querySelector: () => ({ content: '' }),
  });
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    const wanted = JSON.parse(String(init.body));
    asked.push(wanted);
    const home = wanted.home ?? wanted.last ?? homes[0];
    if (!homes.includes(home))
      return Response.json({ state: 'missing', homes, home, lookedIn: '~/msg' });
    return Response.json({
      state: 'read',
      homes,
      home,
      readAt: '2026-12-29T17:03:00Z',
      git: { changed: 0 },
      msgVersion: '0.5.0',
      account: {},
      projects: [{ name: `garden of ${home}`, items: [] }],
    });
  });
  vi.resetModules();
  await import('../../src/dashboard/page/main');
  return {
    asked,
    address: () => location.search,
    choose: (home: string) => listeners.change!({ target: { value: home } }),
    shows: (text: string) =>
      vi.waitFor(() => expect(app.innerHTML).toContain(text), { interval: 1 }),
  };
}

it('counts an empty name in the address as none', async () => {
  expect((await pageAt('?home=')).asked).toEqual([{}]);
});

it.each(['', '?home=My+own'])(
  'puts the name of each home that was read in the address "%s", and adds no step to the history',
  async (search) => {
    const page = await pageAt(search);
    await page.shows('garden of My own');
    expect(page.address()).toBe('?home=My%20own');
    page.choose('a&b');
    await page.shows('garden of a&amp;b');
    expect(page.address()).toBe('?home=a%26b');
  },
);

it('sends the home that was read last, and never one that is missing, whose name stays in the address', async () => {
  await (await pageAt('?home=a%26b')).shows('garden of a&amp;b');
  const page = await pageAt('?home=wrok');
  await page.shows('There is no home named wrok');
  expect(page.address()).toBe('?home=wrok');
  expect((await pageAt('')).asked).toEqual([{ last: 'a&b' }]);
});

it('shows the homes in a browser that refuses to keep anything', async () => {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() {
      throw new Error('denied');
    },
  });
  await (await pageAt('')).shows('garden of My own');
});

it('makes the frame of a design as wide and as tall as the design, once it is loaded and when its place changes, without moving the reader', async () => {
  const listeners: Record<string, (event: object) => void> = {};
  const app = {
    innerHTML: '',
    querySelector: () => null,
    addEventListener: (type: string, listener: (event: object) => void) =>
      (listeners[type] = listener),
  };
  vi.stubGlobal('location', { search: '' });
  vi.stubGlobal('document', {
    activeElement: null,
    getElementById: () => app,
    querySelector: () => ({ content: '' }),
  });
  vi.stubGlobal('fetch', () => new Promise(() => undefined));
  let resized = () => {};
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        resized = callback;
      }
      observe() {}
    },
  );
  vi.resetModules();
  await import('../../src/dashboard/page/main');
  const design = { scrollWidth: 1100, scrollHeight: 2400 };
  // As a browser does, the fake pulls the reader back once what is under them gets shorter or narrower.
  const box = { style: { minHeight: '' }, offsetHeight: 2400, scrollLeft: 200 };
  const reader = { scrollY: 2000 };
  const frame = {
    style: { width: '', height: '' },
    parentElement: box,
    contentDocument: { documentElement: design },
  };
  Object.defineProperty(design, 'scrollWidth', {
    get() {
      reader.scrollY = Math.min(
        reader.scrollY,
        Math.max(parseInt(frame.style.height) || 0, parseInt(box.style.minHeight) || 0),
      );
      if (!frame.style.width) box.scrollLeft = 0;
      return 1100;
    },
  });
  listeners.load!({ target: frame });
  box.scrollLeft = 200;
  reader.scrollY = 2000;
  expect(frame.style).toEqual({ width: '1100px', height: '2400px' });
  design.scrollHeight = 1800;
  resized();
  expect(frame.style).toEqual({ width: '1100px', height: '1800px' });
  expect([reader.scrollY, box.scrollLeft, box.style.minHeight]).toEqual([2000, 200, '']);
});

/** The page of a home as in a browser, where each drawing makes what scrolls anew, at its start. */
async function scrollingPage(onPage: object = {}) {
  const listeners: Record<string, (event: object) => void> = {};
  let drawn = '';
  let parts: Record<string, { scrollTop: number }> = {};
  const app = {
    set innerHTML(html: string) {
      drawn = html;
      parts = html.includes('class="cols')
        ? { '.docs': { scrollTop: 0 }, '.main': { scrollTop: 0 } }
        : {};
    },
    querySelector: (selector: string) => parts[selector] ?? null,
    addEventListener: (type: string, listener: (event: object) => void) =>
      (listeners[type] = listener),
  };
  let reads = 0;
  vi.stubGlobal('location', { search: '' });
  vi.stubGlobal(
    'document',
    Object.assign(onPage, {
      activeElement: null,
      getElementById: () => app,
      querySelector: () => ({ content: '' }),
    }),
  );
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const { home = 'work', path } = JSON.parse(String(init.body));
    if (url === '/api/doc') return Response.json({ html: `<p>${path}, read ${++reads}</p>` });
    return Response.json({
      state: 'read',
      homes: ['work', 'own'],
      home,
      readAt: '2026-12-29T17:03:00Z',
      git: { changed: 0 },
      msgVersion: '0.5.0',
      account: {},
      projects: [
        {
          name: `garden of ${home}`,
          items: [],
          prompts: [
            {
              number: '08',
              title: 'Ask',
              doc: '/homes/work/ask.md',
              state: 'not-started',
              do: '/msg:run-prompt 08',
            },
          ],
          docs: {
            items: [],
            standards: [],
            explorations: [],
            ditched: [],
            prompts: [{ path: '/homes/work/ask.md', number: '08', title: 'Ask' }],
          },
        },
      ],
    });
  });
  vi.resetModules();
  await import('../../src/dashboard/page/main');
  const shows = (text: string) => vi.waitFor(() => expect(drawn).toContain(text), { interval: 1 });
  await shows('garden of work');
  return {
    shows,
    drawn: () => drawn,
    send: (type: string, target: object) => listeners[type]!({ target }),
    click: (dataset: object) =>
      listeners.click!({
        target: { closest: (selector: string) => (selector === 'a' ? null : { dataset }) },
      }),
    scroll: (list: number, right: number) =>
      [list, right].forEach((top, at) => (Object.values(parts)[at]!.scrollTop = top)),
    scrolled: () => Object.values(parts).map(({ scrollTop }) => scrollTop),
  };
}

it('shows a doc from its beginning, also when a link in another doc opens it, and leaves the list where it was', async () => {
  const page = await scrollingPage();
  for (const path of ['/homes/work/first.md', '/homes/work/linked.md']) {
    page.scroll(700, 500);
    page.click({ action: 'open', path });
    await page.shows(`${path}, read`);
    expect(page.scrolled()).toEqual([700, 0]);
  }
});

it('shows the list on Back to the list', async () => {
  const page = await scrollingPage();
  page.click({ action: 'list' });
  expect(page.drawn()).toContain('<div class="cols listed">');
});

it('shows Home from its beginning after a doc and after a dashboard, and leaves the list where it was', async () => {
  const page = await scrollingPage();
  for (const [chosen, shown] of [
    [{ action: 'open', path: '/homes/work/doc.md' }, 'doc.md, read'],
    [{ action: 'dashboard', path: 'garden of work' }, '<h2>Dashboard</h2>'],
  ] as const) {
    page.click(chosen);
    await page.shows(shown);
    page.scroll(700, 500);
    page.click({ action: 'home' });
    await page.shows('<h2>Home</h2>');
    expect(page.scrolled()).toEqual([700, 0]);
  }
});

it('leaves the list and the right side where they were on a fold, a letter typed and a refresh, and shows another home from the beginning', async () => {
  const page = await scrollingPage();
  page.click({ action: 'open', path: '/homes/work/doc.md' });
  await page.shows('doc.md, read 1');
  page.scroll(700, 500);
  page.click({ action: 'fold', path: 'garden of work' });
  expect(page.scrolled()).toEqual([700, 500]);
  page.send('input', { value: 'c', dataset: { action: 'find' } });
  expect(page.scrolled()).toEqual([700, 500]);
  page.click({ action: 'refresh' });
  await page.shows('doc.md, read 2');
  expect(page.scrolled()).toEqual([700, 500]);
  page.send('change', { value: 'own' });
  await page.shows('garden of own');
  expect(page.scrolled()).toEqual([0, 0]);
});

it('closes the menu of a row on a click elsewhere, not on one inside it, and moves neither the list nor the right side', async () => {
  const onPage: { onclick?: (event: object) => void; body: object } = { body: {} };
  const page = await scrollingPage(onPage);
  page.click({ action: 'dashboard', path: 'garden of work' });
  const open = () => page.drawn().includes('role="menu"');
  /** A click on what does nothing, inside the menu or not. */
  const click = (inMenu: boolean) =>
    page.send('click', {
      closest: (selector: string) => (selector === '.menu' && inMenu ? {} : null),
    });
  page.scroll(700, 500);
  for (const elsewhere of [() => click(false), () => onPage.onclick!({ target: onPage.body })]) {
    page.click({ action: 'menu', path: '/homes/work/ask.md' });
    click(true);
    expect(open()).toBe(true);
    expect(page.scrolled()).toEqual([700, 500]);
    elsewhere();
    expect(open()).toBe(false);
    expect(page.scrolled()).toEqual([700, 500]);
  }
});

it('keeps the frame of the open design while it draws the rest again, loads a design in it only when it changed, and shows another design from its beginning', async () => {
  class Part {
    parentElement!: Part;
    scrollTop = 0;
    constructor(
      readonly name: string,
      public children: Part[] = [],
    ) {
      for (const child of children) child.parentElement = this;
    }
    get parentNode() {
      return this.parentElement;
    }
    put(at: number, parts: Part[]) {
      for (const part of parts) part.parentElement = this.parentElement;
      this.parentElement.children.splice(
        this.parentElement.children.indexOf(this) + at,
        0,
        ...parts,
      );
    }
    before(...parts: Part[]) {
      this.put(0, parts);
    }
    after(...parts: Part[]) {
      this.put(1, parts);
    }
    remove() {
      this.parentElement.children = this.parentElement.children.filter((part) => part !== this);
    }
    get frame(): Frame | null {
      return this instanceof Frame
        ? this
        : (this.children.map((part) => part.frame).find(Boolean) ?? null);
    }
    find(name: string): Part | undefined {
      return this.name.startsWith(name)
        ? this
        : this.children.map((part) => part.find(name)).find(Boolean);
    }
    querySelector(selector: string): Part | null {
      if (selector === '.docs') return this.find('list') ?? null;
      if (selector === '.main') return this.find('main') ?? null;
      return selector === 'iframe' ? this.frame : null;
    }
    toString(): string {
      return this.children.length === 0 ? this.name : `${this.name}(${this.children.join(' ')})`;
    }
  }
  class Frame extends Part {
    loads: string[] = [];
    constructor(private design: string) {
      super('frame');
    }
    get srcdoc() {
      return this.design;
    }
    set srcdoc(design: string) {
      this.loads.push(design);
      this.design = design;
    }
  }
  let drawing = 0;
  class Root extends Part {
    listeners: Record<string, (event: object) => void> = {};
    content = this;
    addEventListener(type: string, listener: (event: object) => void) {
      this.listeners[type] = listener;
    }
    set innerHTML(html: string) {
      const design = /srcdoc="([^"]*)"/.exec(html)?.[1];
      const n = ++drawing;
      const main =
        design === undefined
          ? [new Part(`text${n}`)]
          : [new Part(`address${n}`), new Part('box', [new Frame(design)])];
      this.children = [
        new Part(`header${n}`),
        new Part('columns', [new Part(`list${n}`), new Part('main', main)]),
      ];
      for (const child of this.children) child.parentElement = this;
    }
  }
  const app = new Root('app');
  let design = 'first';
  vi.stubGlobal('location', { search: '' });
  vi.stubGlobal('document', {
    activeElement: null,
    getElementById: () => app,
    querySelector: () => ({ content: '' }),
    createElement: () => new Root('template'),
  });
  vi.stubGlobal('fetch', async (url: string) =>
    Response.json(
      url === '/api/doc'
        ? { design }
        : {
            state: 'read',
            homes: ['work'],
            home: 'work',
            readAt: '2026-12-29T17:03:00Z',
            git: { changed: 0 },
            msgVersion: '0.5.0',
            account: {},
            projects: [{ name: 'garden', items: [] }],
          },
    ),
  );
  vi.resetModules();
  await import('../../src/dashboard/page/main');
  const click = (dataset: object) =>
    app.listeners.click!({
      target: { closest: (selector: string) => (selector === 'a' ? null : { dataset }) },
    });
  await vi.waitFor(() => expect(drawing).toBe(2), { interval: 1 });
  click({ action: 'open', path: '/homes/work/design.html' });
  await vi.waitFor(() => expect(app.frame).not.toBeNull(), { interval: 1 });
  const frame = app.frame!;
  const scrolled = () => [app.find('list')!.scrollTop, app.find('main')!.scrollTop];
  app.find('list')!.scrollTop = 700;
  app.find('main')!.scrollTop = 500;

  click({ action: 'fold', path: 'garden' });
  expect(scrolled()).toEqual([700, 500]);
  expect(String(app)).toBe(
    `app(header${drawing} columns(list${drawing} main(address${drawing} box(frame))))`,
  );
  expect(app.frame).toBe(frame);
  expect(frame.loads).toEqual([]);

  design = 'second';
  click({ action: 'refresh' });
  await vi.waitFor(() => expect(app.frame!.srcdoc).toBe('second'), { interval: 1 });
  expect(app.frame).toBe(frame);
  expect(frame.loads).toEqual(['second']);

  design = 'another';
  click({ action: 'open', path: '/homes/work/another.html' });
  await vi.waitFor(() => expect(app.frame?.srcdoc).toBe('another'), { interval: 1 });
  expect(scrolled()).toEqual([700, 0]);
});

it('searches while words are typed in the field, which keeps the focus and the caret, and takes no home from it', async () => {
  const listeners: Record<string, (event: object) => void> = {};
  const caret = vi.fn();
  const control = { focus: vi.fn(), setSelectionRange: caret };
  const app = {
    innerHTML: '',
    querySelector: (selector: string) => (selector === '[data-action="find"]' ? control : null),
    addEventListener: (type: string, listener: (event: object) => void) =>
      (listeners[type] = listener),
  };
  const fetched = vi.fn(async () =>
    Response.json({
      state: 'read',
      homes: ['work'],
      home: 'work',
      readAt: '2026-12-29T17:03:00Z',
      git: { changed: 0 },
      msgVersion: '0.5.0',
      account: {},
      projects: [
        {
          name: 'garden',
          items: [],
          docs: { items: [], standards: [], explorations: [], ditched: [], prompts: [] },
        },
      ],
    }),
  );
  const page = {
    activeElement: null as object | null,
    getElementById: () => app,
    querySelector: () => ({ content: '' }),
  };
  vi.stubGlobal('location', { search: '' });
  vi.stubGlobal('document', page);
  vi.stubGlobal('fetch', fetched);
  vi.resetModules();
  await import('../../src/dashboard/page/main');
  await vi.waitFor(() => expect(app.innerHTML).toContain('Read 29'), { interval: 1 });
  const field = {
    type: 'search',
    value: 'cro',
    dataset: { action: 'find' },
    selectionStart: 2,
    selectionEnd: 2,
  };
  page.activeElement = field;
  // Text still being composed, as an accent is, must not be drawn over.
  listeners.input!({ target: field, isComposing: true });
  expect(app.innerHTML).not.toContain('No doc has');
  listeners.compositionend!({ target: field });
  expect(app.innerHTML).toContain('No doc has “cro”');
  listeners.input!({ target: { ...field, value: 'crop' } });
  expect(app.innerHTML).toContain('No doc has “crop”');
  expect(control.focus).toHaveBeenCalled();
  expect(caret).toHaveBeenLastCalledWith(2, 2);
  listeners.change!({ target: field });
  expect(fetched).toHaveBeenCalledTimes(1);
});

it("writes the path of the open doc to the browser's clipboard, and shows the path when the browser has none", async () => {
  const writeText = vi.fn(async () => {});
  vi.stubGlobal('navigator', { clipboard: { writeText } });
  const page = await scrollingPage();
  page.click({ action: 'open', path: '/homes/work/doc.md' });
  await page.shows('doc.md, read');
  page.click({ action: 'copy', path: '/homes/work/doc.md' });
  await page.shows('Path copied');
  expect(writeText).toHaveBeenCalledWith('/homes/work/doc.md');
  vi.stubGlobal('navigator', {});
  page.click({ action: 'copy', path: '/homes/work/doc.md' });
  await page.shows('The path could not be copied.');
});

it("has the server copy, and not the browser, when the server's page says that it does", async () => {
  const writeText = vi.fn(async () => {});
  vi.stubGlobal('navigator', { clipboard: { writeText } });
  const sent: unknown[] = [];
  const listeners: Record<string, (event: object) => void> = {};
  const app = {
    innerHTML: '',
    querySelector: () => null,
    addEventListener: (type: string, listener: (event: object) => void) =>
      (listeners[type] = listener),
  };
  vi.stubGlobal('location', { search: '' });
  vi.stubGlobal('document', {
    activeElement: null,
    getElementById: () => app,
    querySelector: (selector: string) => ({
      content: selector.includes('msg-homes-copy') ? 'server' : '',
    }),
  });
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (url === '/api/doc') return Response.json({ html: '<h1>A doc</h1>' });
    if (url === '/api/copy')
      return (sent.push(JSON.parse(String(init.body))), Response.json({ copied: true }));
    return Response.json({
      state: 'read',
      homes: ['work'],
      home: 'work',
      readAt: '2026-12-29T17:03:00Z',
      git: { changed: 0 },
      msgVersion: '0.5.0',
      account: {},
      projects: [{ name: 'garden', items: [] }],
    });
  });
  vi.resetModules();
  await import('../../src/dashboard/page/main');
  const click = (dataset: object) =>
    listeners.click!({
      target: { closest: (selector: string) => (selector === 'a' ? null : { dataset }) },
    });
  const shows = (text: string) =>
    vi.waitFor(() => expect(app.innerHTML).toContain(text), { interval: 1 });
  await shows('Read 29');
  click({ action: 'open', path: '/homes/work/doc.md' });
  await shows('<h1>A doc</h1>');
  click({ action: 'copy', path: '/homes/work/doc.md' });
  await shows('Path copied');
  expect(sent).toEqual([{ text: '/homes/work/doc.md' }]);
  expect(writeText).not.toHaveBeenCalled();
});

const GIVEN = 'https://laptop.example.ts.net';

/** The page with a doc open, as the server sends it with a given address, opened at `origin`. Its server copies. */
async function givenPage(origin: string) {
  const listeners: Record<string, (event: object) => void> = {};
  const app = {
    innerHTML: '',
    querySelector: () => null,
    addEventListener: (type: string, listener: (event: object) => void) =>
      (listeners[type] = listener),
  };
  const metas: Record<string, string> = { token: '', copy: 'server', origin: GIVEN };
  vi.stubGlobal('location', { search: '', origin });
  vi.stubGlobal('document', {
    activeElement: null,
    getElementById: () => app,
    querySelector: (selector: string) => ({
      content: metas[/msg-homes-(\w+)/.exec(selector)![1]!],
    }),
  });
  const opened = vi.fn();
  vi.stubGlobal('window', { open: opened });
  const writeText = vi.fn(async () => {});
  vi.stubGlobal('navigator', { clipboard: { writeText } });
  const sent: string[] = [];
  vi.stubGlobal('fetch', async (url: string) => {
    sent.push(url);
    if (url === '/api/doc') return Response.json({ html: '<h1>A doc</h1>' });
    if (url === '/api/open') return Response.json({});
    if (url === '/api/copy') return Response.json({ copied: true });
    return Response.json({
      state: 'read',
      homes: ['work'],
      home: 'work',
      readAt: '2026-12-29T17:03:00Z',
      git: { changed: 0 },
      msgVersion: '0.5.0',
      account: {},
      projects: [{ name: 'garden', items: [] }],
    });
  });
  vi.resetModules();
  await import('../../src/dashboard/page/main');
  const click = (dataset: object) =>
    listeners.click!({
      target: { closest: (selector: string) => (selector === 'a' ? null : { dataset }) },
    });
  const shows = (text: string) =>
    vi.waitFor(() => expect(app.innerHTML).toContain(text), { interval: 1 });
  await shows('Read 29');
  click({ action: 'open', path: '/homes/work/doc.md' });
  await shows('<h1>A doc</h1>');
  sent.length = 0;
  return {
    sent,
    opened,
    writeText,
    click,
    shows,
    drawn: () => app.innerHTML,
    follow: (href: string) =>
      listeners.click!({
        target: { closest: () => ({ getAttribute: () => href }) },
        preventDefault: () => {},
      }),
  };
}

it('opens a web address in a new tab of the browser on a page at the given address, and asks the server for nothing', async () => {
  const page = await givenPage(GIVEN);
  const before = page.drawn();
  page.click({ action: 'web', path: 'https://a.example/' });
  page.follow('http://b.example/');
  page.follow('file:///etc/hosts');
  // Checked at once: a browser stops a tab that is opened after the click.
  expect(page.opened.mock.calls).toEqual([
    ['https://a.example/', '_blank', 'noopener'],
    ['http://b.example/', '_blank', 'noopener'],
  ]);
  expect(page.sent).toEqual([]);
  expect(page.drawn()).toBe(before);
});

it('copies to the clipboard of the browser on a page at the given address, and shows the text when it cannot', async () => {
  const page = await givenPage(GIVEN);
  for (const text of ['/homes/work/doc.md', '/msg:build 7']) {
    page.click({ action: 'copy', path: text });
    expect(page.writeText).toHaveBeenLastCalledWith(text);
  }
  page.click({ action: 'copy', path: '/homes/work/doc.md' });
  await page.shows('Path copied');
  page.writeText.mockRejectedValueOnce(new Error('denied'));
  for (const navigator of [undefined, {}]) {
    if (navigator) vi.stubGlobal('navigator', navigator);
    page.click({ action: 'copy', path: '/homes/work/doc.md' });
    await page.shows('The path could not be copied.');
  }
  expect(page.sent).toEqual([]);
});

it('has the server open and copy on the local page of a server with a given address', async () => {
  const page = await givenPage('http://127.0.0.1:4321');
  page.click({ action: 'web', path: 'https://a.example/' });
  page.click({ action: 'copy', path: '/homes/work/doc.md' });
  await page.shows('Path copied');
  expect(page.sent).toEqual(['/api/open', '/api/copy']);
  expect(page.opened).not.toHaveBeenCalled();
  expect(page.writeText).not.toHaveBeenCalled();
});
