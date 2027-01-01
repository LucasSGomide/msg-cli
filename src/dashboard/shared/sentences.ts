import type { Step, STEPS } from '../../core/state';
import type {
  Build,
  Failure,
  GitStatus,
  HomeAnswer,
  LastFetch,
  ListedDoc,
  OpenItem,
  Project,
  ProjectDocs,
} from './home';

export interface Words {
  title: string;
  text: string;
}

export const TITLE = 'Msg homes';
export const HOME = 'Home';
export const HOME_BUTTON = 'Msg Home';
export const HOME_PICKER = 'Home to show';
export const FACTS = ['msg version', 'Git name', 'Email', 'GitHub account'];
export const NOT_RECORDED = 'Not recorded';
export const PROJECTS = 'Projects';
export const PROJECT_TABLE = 'Projects of the home';
export const CHOOSE = 'Choose a home';
export const REFRESH = 'Refresh';
export const READING_BUTTON = 'Reading…';
export const READING = 'Reading the home…';
export const FETCHING = 'Fetching and reading the home…';
export const OPEN_ITEMS = 'Open items';
export const DASHBOARD = 'Dashboard';
export const OPEN_PROMPTS = 'Open prompts';
export const OPEN_EXPLORATIONS = 'Open explorations';
export const PROJECT_COLUMNS = ['Project', OPEN_ITEMS, OPEN_PROMPTS, OPEN_EXPLORATIONS, 'Design'];
export const ARTIFACT_LINK = 'Artifact URL';
export const ACTIONS = 'Actions';
export const NEXT_STEP = 'Next step';
export const actionsFor = (row: string) => `${ACTIONS} for ${row}`;
export const PROMPT_COLUMNS = ['Prompt', 'Status', NEXT_STEP, ACTIONS];
export const NO_PROMPT = 'No prompt is open.';
export const EXPLORATION_COLUMNS = ['Exploration', 'Status', NEXT_STEP, ACTIONS];
export const NO_EXPLORATION = 'No exploration is open.';
export const ITEM_COLUMNS = ['Item', 'Status', NEXT_STEP, ACTIONS];
export const ITEM_STATES: Record<string, string> = {
  planning: 'Planning',
  'not-started': 'Not started',
  'in-progress': 'In progress',
  parked: 'Parked',
  done: 'Done',
};
export const BACK = 'Back to the list';
export const READING_DOC = 'Reading the doc…';
export const NOT_DRAWN = 'This diagram could not be drawn.';
export const NOTHING_OPEN = 'Nothing is open.';
export const NO_ANSWER =
  'Could not read the home: msg did not answer. Start msg dashboard again, then reload this page.';
export const INIT_COMMAND = 'msg init <name>';
export const LINK_COMMAND = 'msg link <path>';

export const NO_PROJECT: Words = {
  title: 'This home has no project yet',
  text: `Run ${LINK_COMMAND} in the home to add a repository, then Refresh.`,
};

export const DOC_NOT_READ: Words = {
  title: 'This doc could not be read',
  text: 'It is no longer where it was. Refresh, then open it again.',
};

/** The date and the time, in the developer's own time zone. */
function when(at: string, now: Date): string {
  const date = new Date(at);
  const year = date.getFullYear() === now.getFullYear() ? undefined : 'numeric';
  const day = date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year });
  return `${day}, ${date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
}

export const readLine = (readAt: string, now: Date) => `Read ${when(readAt, now)}`;

export const GIT_STATUS = 'Git status';

const commits = (count: number, verb: string) =>
  count === 0 ? `Nothing to ${verb}` : `${count} commit${count === 1 ? '' : 's'} to ${verb}`;

export function gitWords(git: GitStatus): string[] {
  if ('failure' in git) return [`Could not be read: ${git.failure}`];
  const { changed, remote } = git;
  const files =
    changed === 0
      ? 'No uncommitted changes'
      : `${changed} file${changed === 1 ? '' : 's'} with uncommitted changes`;
  return remote
    ? [files, commits(remote.toPush, 'push'), commits(remote.toPull, 'pull')]
    : [files, 'Local only'];
}

export function fetchedLine(fetched: LastFetch, now: Date): string {
  if (fetched === 'never') return 'Never fetched';
  return fetched === 'unknown'
    ? 'Time of the last fetch not known'
    : `Fetched ${when(fetched.at, now)}`;
}

export function notFetched(failure: string, fetched: LastFetch | undefined, now: Date): string {
  const from =
    fetched === undefined
      ? ''
      : typeof fetched === 'string'
        ? ` ${fetchedLine(fetched, now)}.`
        : ` The numbers to push and to pull are from ${when(fetched.at, now)}.`;
  return `The home could not be fetched: ${failure}.${from} Refresh to try again.`;
}

export function missing({ home, lookedIn }: Extract<HomeAnswer, { state: 'missing' }>): Words {
  return {
    title: `There is no home named ${home}`,
    text: `Looked in ${lookedIn}. Choose another home above, or correct the name in the address of this page.`,
  };
}

export const none = ({ lookedIn }: Extract<HomeAnswer, { state: 'none' }>): Words => ({
  title: 'There is no home on this computer yet',
  text: `Looked in ${lookedIn}. Run ${INIT_COMMAND} to create one, then Refresh.`,
});

const FEATURE_STEPS: readonly Step[] = [
  'idea',
  'design',
  'validate',
  'item',
  'tasks',
  'review',
  'build',
] satisfies typeof STEPS;
const STEP_DUE: Record<Step, string> = {
  idea: 'Idea is due',
  design: 'Design is due',
  validate: 'Validation is due',
  item: 'Item is due',
  tasks: 'Tasks are due',
  review: 'Review is due',
  build: 'Build is due',
  problem: 'Problem is due',
};

function buildLine({ fix, task, count, reason, label }: Build): string {
  const kind = fix ? 'Fix' : 'Build';
  // A fix is one task more, after the others, so how many there are says nothing.
  const place = task && `task ${task.number}${fix ? '' : ` of ${count}`}`;
  if (reason) return `${kind} stopped${place ? ` at ${place}` : ''}`;
  return `${kind}, ${place ?? label}`;
}

export const itemName = ({ item, title }: OpenItem) => `${item} — ${title}`;

export const COPY_PATH = 'Copy path';
export const PATH_COPIED = 'Path copied';
export const PATH_NOT_COPIED = 'The path could not be copied. Select it here:';
export const rowPathNotCopied = (number: string) =>
  `The path of ${number} could not be copied. Select it here:`;

export const COPY_NEXT = 'Copy next step';
export const copyNextOf = (row: string) => `Copy the next step of ${row}`;
export const NEXT_COPIED = 'Next step copied';
export const nextCopiedOf = (row: string) => `Next step of ${row} copied`;
export const nextNotCopied = (number: string) =>
  `The next step of ${number} could not be copied. Select it here:`;

export const DOCUMENT = 'Document';
export const DESIGN = 'Design';
export const ARTIFACT = 'Artifact:';
export const NOT_READ = 'Not read';

export const GROUPS = [
  ['items', 'Roadmap', 'Item'],
  ['standards', 'Standards', 'Standard'],
  ['explorations', 'Explorations', 'Exploration'],
  ['ditched', 'Ditched ideas', 'Ditched idea'],
  ['prompts', 'Prompts', 'Prompt'],
] as const;

export const docName = ({ number, title }: ListedDoc) =>
  number === undefined ? title : `${number} — ${title}`;
export const taskName = (task: ListedDoc) => `Task ${docName(task)}`;
export const FIND = 'Find a doc by number or title';
export const taskKind = (item: ListedDoc) => `Task of ${item.number}`;
export const foundLine = (count: number, words: string) =>
  count === 0
    ? `No doc has “${words}” in its number or title.`
    : `${count} doc${count === 1 ? '' : 's'} found`;
export const groupKey = (project: string, group: string) => `${project}/${group}`;

/** Where a doc is, in words, and what unfolds in the list to show its row. Undefined when the list does not hold it. */
export function locate(
  path: string,
  projects: Project[],
): { place: string; keys: string[] } | undefined {
  for (const { name, docs } of projects) {
    for (const [group, label] of GROUPS) {
      const keys = [name, groupKey(name, group)];
      for (const doc of docs?.[group] ?? []) {
        const place = `${name} · ${label} · ${docName(doc)}`;
        if (doc.path === path) return { place, keys: 'tasks' in doc ? [...keys, doc.path] : keys };
        if ('design' in doc && doc.design === path)
          return { place: `${place} · ${DESIGN}`, keys: [...keys, doc.path] };
        const task =
          'tasks' in doc
            ? (doc as ProjectDocs['items'][number]).tasks.find((one) => one.path === path)
            : undefined;
        if (task) return { place: `${place} · ${taskName(task)}`, keys: [...keys, doc.path] };
      }
    }
  }
  return undefined;
}

/** What the page says of an open item: where it stands, and why it does not move. */
export function itemWords({ step, kind, build, waitsFor }: OpenItem): {
  line: string;
  why?: string;
} {
  if (step === 'build' && build?.started)
    return { line: buildLine(build), why: build.reason ?? undefined };
  const place =
    kind === 'hotfix'
      ? ''
      : `, step ${FEATURE_STEPS.indexOf(step!) + 1} of ${FEATURE_STEPS.length}`;
  const why =
    waitsFor.length === 0
      ? undefined
      : `Waits for item${waitsFor.length === 1 ? '' : 's'} ${waitsFor.join(', ')}`;
  return { line: `${STEP_DUE[step!] ?? step}${place}`, why };
}

/** What stands under the state of an item on a dashboard. */
export function statusLines(item: OpenItem): string[] {
  if (item.state === 'parked') return [];
  // "Done" above it already says that it is built.
  if (item.ship === 'waits') return ['Waits to ship'];
  const { line, why } = itemWords(item);
  return why ? [line, why] : [line];
}

/** A parked item has none, though msg may still give a command for it. */
export const nextStep = ({ state, do: command }: OpenItem) =>
  state === 'parked' ? undefined : (command ?? undefined);

const whyNotRead = (failure: Failure) =>
  ({
    'no-project-file': 'its project.yml is missing',
    failed: failure.reason === 'failed' ? `msg failed: ${failure.message}` : '',
  })[failure.reason];

export const notRead = (project: string, failure: Failure) =>
  `${project} could not be read: ${whyNotRead(failure)}. Refresh to try again.`;
export const itemsNotRead = (failure: Failure) =>
  `The open items could not be read: ${whyNotRead(failure)}. Refresh to try again.`;
export const promptsNotRead = (failure: Failure) =>
  `The open prompts could not be read: ${whyNotRead(failure)}. Refresh to try again.`;
export const filesNotRead = (project: string) =>
  `${project} could not be read: its files could not be read. Refresh to try again.`;
export const explorationsNotRead = (failure: Failure) =>
  `The open explorations could not be read: ${whyNotRead(failure)}. Refresh to try again.`;
