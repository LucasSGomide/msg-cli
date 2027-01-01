import { createPage } from './controller';
import type { Mermaid } from './diagrams';

const app = document.getElementById('app')!;

const selectorOf = ({ action, path }: DOMStringMap) =>
  `[data-action="${action}"]${path === undefined ? '' : `[data-path="${CSS.escape(path)}"]`}`;

/** What finds the control that lost the focus because a drawing disabled it: "Refresh", until its read has ended. */
let waiting: string | undefined;

/** Draws all but the frame of the open design. Off the page, a frame would lose its size and load again, which moves the reader. */
function drawAround(frame: HTMLIFrameElement, html: string) {
  const template = document.createElement('template');
  template.innerHTML = html;
  const drawn = template.content.querySelector('iframe');
  if (!drawn) return false;
  if (frame.srcdoc !== drawn.srcdoc) frame.srcdoc = drawn.srcdoc;
  for (
    let old: Element = frame, next: Element = drawn;
    old !== app;
    old = old.parentElement!, next = next.parentElement!
  ) {
    const parts = Array.from(next.parentNode!.children);
    const at = parts.indexOf(next);
    for (const part of Array.from(old.parentNode!.children)) if (part !== old) part.remove();
    old.before(...parts.slice(0, at));
    old.after(...parts.slice(at + 1));
  }
  return true;
}

/** What scrolls. */
const SCROLLING = ['.docs', '.main'];

/** A drawing replaces every control, so the one that had the focus is found again by what it does. It replaces what scrolls too, which is put back where it stood. */
function draw(html: string, chosen: boolean) {
  const tops = SCROLLING.map((part) => app.querySelector(part)?.scrollTop ?? 0);
  const field = document.activeElement as HTMLInputElement | null;
  const active = field?.dataset;
  const selector = active?.action ? selectorOf(active) : waiting;
  const frame = app.querySelector('iframe');
  if (!frame || !drawAround(frame, html)) app.innerHTML = html;
  const control =
    selector === undefined
      ? null
      : app.querySelector<HTMLButtonElement | HTMLSelectElement | HTMLInputElement>(selector);
  control?.focus({ preventScroll: true });
  // The search field is drawn again at each letter, and a new field would have its caret at the start.
  if (field?.selectionStart != null)
    (control as HTMLInputElement | null)?.setSelectionRange(
      field.selectionStart,
      field.selectionEnd,
    );
  waiting = control?.disabled ? selector : undefined;
  SCROLLING.forEach((part, at) => {
    const drawn = app.querySelector(part);
    if (drawn) drawn.scrollTop = chosen && part !== '.docs' ? 0 : tops[at]!;
  });
}

const LAST_HOME = 'msg-homes-last';

/** Undefined too in a browser that refuses to keep anything, where the first use of `localStorage` is an error. */
function lastHome(): string | undefined {
  try {
    return localStorage.getItem(LAST_HOME) ?? undefined;
  } catch {
    return undefined;
  }
}

/** Has a reload show this home again, and a page whose address names none. */
function keepHome(home: string) {
  history.replaceState(null, '', `?home=${encodeURIComponent(home)}`);
  try {
    localStorage.setItem(LAST_HOME, home);
  } catch {
    // The address keeps it for this tab.
  }
}

const meta = (name: string) =>
  document.querySelector<HTMLMetaElement>(`meta[name="msg-homes-${name}"]`)?.content;

/** The page was opened at the given address, so a link and a copy belong to this browser and not to the server. */
const elsewhere = meta('origin') === location.origin;

const page = createPage({
  token: document.querySelector<HTMLMetaElement>('meta[name="msg-homes-token"]')!.content,
  home: new URLSearchParams(location.search).get('home') || undefined,
  last: lastHome(),
  shown: keepHome,
  fetch: (url, init) => fetch(url, init),
  now: () => new Date(),
  draw,
  // Async, so that a browser with no clipboard refuses as one that says no does.
  copy: async (text) => navigator.clipboard.writeText(text),
  serverCopies: !elsewhere && meta('copy') === 'server',
  openTab: elsewhere ? (url) => void window.open(url, '_blank', 'noopener') : undefined,
  // A classic script, which leaves the library in `mermaid` of the window.
  mermaid: () =>
    new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = '/mermaid.js';
      script.onload = () => resolve((window as unknown as { mermaid: Mermaid }).mermaid);
      script.onerror = reject;
      document.head.append(script);
    }),
});

/** Gives a frame the size of its design, so that it has no scroll bar. A wide design scrolls in the box around it. */
function fit(frame: HTMLIFrameElement) {
  const root = frame.contentDocument?.documentElement;
  if (!root) return;
  // From nothing, or a frame could grow and never shrink. The box keeps its height and place meanwhile, or the browser moves the reader.
  const box = frame.parentElement!;
  const { scrollLeft } = box;
  box.style.minHeight = `${box.offsetHeight}px`;
  frame.style.width = '';
  frame.style.height = '0';
  frame.style.width = `${root.scrollWidth}px`;
  frame.style.height = `${root.scrollHeight}px`;
  box.style.minHeight = '';
  box.scrollLeft = scrollLeft;
}

// "load" does not bubble, so it is caught on its way down.
app.addEventListener(
  'load',
  ({ target }) => {
    const frame = target as HTMLIFrameElement;
    if (!frame.contentDocument) return;
    fit(frame);
    new ResizeObserver(() => fit(frame)).observe(frame.parentElement!);
  },
  true,
);
app.addEventListener('change', (event) => {
  const target = event.target as HTMLSelectElement | HTMLInputElement;
  // The search field has a "change" of its own, when it is left.
  if (target.type !== 'search') void page.choose(target.value);
});
function search({ target }: Event) {
  const field = target as HTMLInputElement;
  if (field.dataset.action === 'find') page.search(field.value);
}
// A drawing would break off text that is still being composed, as an accented letter is.
app.addEventListener('input', (event) => {
  if (!(event as InputEvent).isComposing) search(event);
});
app.addEventListener('compositionend', search);
app.addEventListener('click', (event) => {
  const target = event.target as Element;
  // A diagram keeps its links as `<a>`, which would lead the page away.
  const link = target.closest('a');
  if (link) {
    event.preventDefault();
    const url = link.getAttribute('href') ?? link.getAttribute('xlink:href');
    if (url && /^https?:\/\//i.test(url)) void page.browse(url);
    return;
  }
  const { action, path } = target.closest<HTMLElement>('[data-action]')?.dataset ?? {};
  if (action === 'menu') page.menu(path);
  else if (!target.closest('.menu')) page.menu();
  if (action === 'refresh') void page.refresh();
  if (action === 'home') page.showHome();
  if (action === 'dashboard') page.showDashboard(path!);
  if (action === 'list') page.showList(true);
  if (action === 'fold') page.fold(path!);
  if (action === 'open') void page.open(path!);
  if (action === 'copy') void page.copy(path!);
  if (action === 'web') void page.browse(path!);
});

// Beside the frame of the app, on a wide tab, is a click elsewhere too.
document.onclick = ({ target }) => {
  if (target === document.body) page.menu();
};

// A wide tab shows both sides, so the list no longer stands for what is chosen, and "Msg Home" is marked again.
matchMedia('(min-width: 720px)').addEventListener('change', ({ matches }) => {
  if (matches) page.showList(false);
});

void page.load();
