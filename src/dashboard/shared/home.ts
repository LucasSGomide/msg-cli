import type { BuildProgress } from '../../core/build';
import type { Next } from '../../core/workflow';

/** Which home a request asks for. With no `home`, it is `last`, the one that was shown last in the browser. */
export interface Wanted {
  home?: string;
  last?: string;
}

/** Which doc a request asks for. `path` is a full one, or starts at the folder of the home. */
export interface WantedDoc {
  home: string;
  path: string;
}

/** The text of a doc, formatted, or a design as it is. Both are missing when the doc could not be read. */
export interface DocAnswer {
  html?: string;
  design?: string;
  /** The address of the design's artifact, when its item records one. */
  artifact?: string;
}

/** Where the build of an item stands, with the fields that the page shows. */
export type Build = Pick<BuildProgress, 'started' | 'count' | 'task' | 'reason' | 'label' | 'fix'>;

/** One open item, with the fields that the page shows. */
export type OpenItem = Pick<
  Next,
  'item' | 'title' | 'kind' | 'doc' | 'step' | 'do' | 'ship' | 'waitsFor' | 'state'
> & { build: Build | null };

export type Failure = { reason: 'no-project-file' } | { reason: 'failed'; message: string };

/** When the home was last fetched. `unknown` when the last fetch failed. */
export type LastFetch = { at: string } | 'never' | 'unknown';

/** The git status of a home. `remote` is missing when the home has none. */
export type GitStatus =
  | { failure: string }
  | { changed: number; remote?: { toPush: number; toPull: number; fetched: LastFetch } };

/** One doc in the list at the left. */
export interface ListedDoc {
  /** The full path of the file. */
  path: string;
  /** As the name of its file or folder writes it. A standards doc has none. */
  number?: string;
  title: string;
}

export interface ProjectDocs {
  /** Each is its document, with its design when it has one and its tasks in order. */
  items: (ListedDoc & { design?: string; tasks: ListedDoc[] })[];
  standards: ListedDoc[];
  explorations: ListedDoc[];
  ditched: ListedDoc[];
  prompts: ListedDoc[];
  /** The address of the design canvas that the design standard names. */
  artifact?: string;
}

/** One open prompt or exploration, with the fields of `msg prompt --json` or `msg exploration --json` that the page shows. */
export interface OpenRunnable {
  number: string;
  title: string;
  /** The full path of its document. */
  doc: string;
  state: 'not-started' | 'in-progress' | 'parked';
  /** The command that runs it. A parked one has none. */
  do: string | null;
}

/**
 * `docs` is missing when the project's files cannot be read. `prompts` or `explorations` holds why when they could
 * not be read, and is missing with no `project.yml`. The highest number comes first.
 */
export type Project = {
  name: string;
  docs?: ProjectDocs;
  prompts?: OpenRunnable[] | Failure;
  explorations?: OpenRunnable[] | Failure;
} & ({ items: OpenItem[] } | { failure: Failure });

/** What `home.yml` records of who the home works as. */
export interface Account {
  gitName?: string;
  email?: string;
  github?: string;
}

/** What the server answers. `homes` are the names for the drop-down. */
export type HomeAnswer = { homes: string[] } & (
  | {
      state: 'read';
      home: string;
      readAt: string;
      git: GitStatus;
      /** Why the home could not be fetched. */
      fetchFailure?: string;
      /** By name, A to Z. */
      projects: Project[];
      msgVersion: string;
      account: Account;
    }
  /** `lookedIn` has homes, and not the `home` asked for. */
  | { state: 'missing'; home: string; lookedIn: string }
  /** `lookedIn` has no home. */
  | { state: 'none'; lookedIn: string }
);
