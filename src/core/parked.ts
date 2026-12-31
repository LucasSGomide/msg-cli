// The cleanup of the prompts, explorations and items that stayed parked too long. The git
// history of the home is the only record of the day a document was parked.

import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  rmdirSync,
  statSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';

import {
  checkboxState,
  loadConfig,
  loadRoadmap,
  readText,
  splitLines,
} from '../../templates/scripts/roadmap-sync.mjs';
import { dayOf, now } from './clock';
import { readAgainIfGone, unlessGone } from './fs';
import { git, mustGit } from './git';
import { commitInHome } from './home-commit';
import { readCommittingHome } from './homes';
import { listItems, numbered, readItemOf, type Config } from './item';
import { checkReadable } from './planning';
import type { Project } from './projects';
import { listRunDocs, readRunDoc, type RunKind } from './run-state';
import { readState } from './state';
import { changesOf, runGit } from './tree';

const RUN_KINDS: readonly RunKind[] = ['prompt', 'exploration'];
/** How many days a document of each kind may stay parked. */
const DAYS = { prompt: 30, exploration: 30, item: 90 };
const DAY_MS = 24 * 60 * 60 * 1000;

/** A document that is parked. Each path is as git names it, from the root of the home. */
interface Parked {
  readonly kind: keyof typeof DAYS;
  readonly number: string;
  readonly title: string;
  /** The file that says it is parked. */
  readonly path: string;
  /** What is deleted: that file, or the folder of an item and then its task folder. */
  readonly roots: readonly string[];
  readonly files: readonly string[];
  /** Every folder that is deleted, each before the one it is in. */
  readonly folders: readonly string[];
}

interface Due extends Parked {
  /** The day it was parked. */
  readonly since: string;
}

export interface Deleted {
  /** The commit of the home that holds the deletion. */
  readonly commit: string;
  readonly docs: readonly Pick<Parked, 'kind' | 'number' | 'title'>[];
}

/** A file as it was before it was deleted. */
interface Taken {
  readonly file: string;
  /** What it held. Of a link, the path it leads to. */
  readonly bytes: Buffer;
  readonly mode: number;
  readonly isLink: boolean;
}

/**
 * Deletes what stayed parked too long in a project, in one commit of the home. When it
 * throws, each file is there as it was. Undefined when this call made no commit.
 */
export function deleteParked(project: Project): Deleted | undefined {
  const { home } = project;
  const due = readAgainIfGone(() => dueDocs(project));
  if (due.length === 0) return undefined;

  const identity = readCommittingHome(home);
  const docs: Due[] = [];
  const roots: string[] = [];
  const taken: Taken[] = [];
  try {
    for (const doc of due) {
      const [first, ...others] = doc.files;
      // Another session deletes the same documents: it goes on with the rest, and says so.
      if (!take(home, first!, taken)) break;
      docs.push(doc);
      roots.push(...doc.roots);
      for (const file of others) take(home, file, taken);
      for (const folder of doc.folders) rmdirSync(join(home, folder));
    }
    const lines = docs.map(
      ({ kind, number, title, since }) => `${kind} ${number} — ${title}, parked since ${since}`,
    );
    const message = ['docs: delete what stayed parked too long', '', ...lines].join('\n');
    if (!commitInHome(home, roots, message, identity)) return undefined;
  } catch (error) {
    // Another session may have committed the same deletion a moment before.
    const left = taken.filter(({ file }) => {
      const { code, stdout } = git(home, ['ls-tree', 'HEAD', '--', file]);
      return code !== 0 || stdout !== '';
    });
    for (const { file, bytes, mode, isLink } of left) {
      const path = join(home, file);
      if (existsSync(path)) continue;
      mkdirSync(dirname(path), { recursive: true });
      if (isLink) symlinkSync(bytes, path);
      else writeFileSync(path, bytes, { mode });
    }
    if (taken.length > 0 && left.length === 0) return undefined;
    throw error;
  }
  // The last commit of these paths, also when another one was made since.
  const commit = mustGit(home, [
    'log',
    '-1',
    '--no-show-signature',
    '--format=%h',
    'HEAD',
    '--',
    ...roots,
  ]);
  return { commit, docs };
}

/** Deletes a file and adds what it was to `taken`. Of two sessions, only one gets it. */
function take(home: string, file: string, taken: Taken[]): boolean {
  const path = join(home, file);
  const was = unlessGone(() => {
    const stat = lstatSync(path);
    const isLink = stat.isSymbolicLink();
    const bytes = isLink ? readlinkSync(path, 'buffer') : readFileSync(path);
    unlinkSync(path);
    return { file, bytes, mode: stat.mode, isLink };
  });
  if (was === undefined) return false;
  taken.push(was);
  return true;
}

/** What the cleanup deletes. Git is asked nothing when no document may go. */
function dueDocs({ home, folder }: Project): Due[] {
  const cfg = loadConfig(folder);
  const today = Date.parse(dayOf(now()));
  const old = [...parkedRunDocs(home, cfg), ...parkedItems(home, cfg)].flatMap((doc) => {
    const since = parkedSince(home, doc.path);
    const tooLong = since !== undefined && today - Date.parse(since) > DAYS[doc.kind] * DAY_MS;
    return tooLong ? [{ ...doc, since }] : [];
  });
  if (old.length === 0) return [];

  const changed = changesOf(home).map(({ path }) => path);
  const roots = old.flatMap((doc) => doc.roots);
  const tracked = mustGit(home, ['ls-files', '-v', '-z', '--', ...roots]).split('\0');
  const due = old.filter((doc) => {
    const isPart = (path: string) =>
      doc.roots.some((root) => path === root || path.startsWith(`${root}/`));
    // `H` is a file git reports the changes of. It has another letter once git was told not to.
    const files = new Set(doc.files.map((file) => `H ${file}`));
    const known = tracked.filter((line) => isPart(line.slice(2)));
    const isCommitted =
      !changed.some(isPart) &&
      known.length === files.size &&
      known.every((line) => files.has(line));
    return isCommitted && !isBuilt(home, doc);
  });
  if (due.length === 0) return [];

  // An item that cannot be read may depend on one of them.
  checkReadable(cfg);
  for (const item of listItems(cfg)) readItemOf(cfg, item);
  return due;
}

const inHome = (home: string, path: string) => relative(home, path).split(sep).join('/');

/** The prompts and the explorations that may go once they are parked too long. */
function parkedRunDocs(home: string, cfg: Config): Parked[] {
  return RUN_KINDS.flatMap((kind) => {
    const docs = listRunDocs(cfg, kind);
    // The highest number stays, so that no new document is given a number that was used.
    const highest = docs.at(-1)?.number;
    return docs
      .filter(({ state, number }) => state === 'parked' && number !== highest)
      .map(({ number, title, path: file }) => {
        const path = inHome(home, file);
        return { kind, number, title, path, roots: [path], files: [path], folders: [] };
      });
  });
}

/** The items that may go once they are parked too long. One that cannot be read is left out. */
function parkedItems(home: string, cfg: Config): Parked[] {
  const items = loadRoadmap(cfg, [], { items: new Set(), tasks: new Set() });
  const refs = listItems(cfg);
  const highest = refs.at(-1)?.number;
  return refs.flatMap((ref) => {
    const item = items.get(Number(ref.number));
    if (item?.slug !== ref.slug || item.status !== 'parked' || ref.number === highest) return [];
    const others = [...items.values()].filter((other) => other !== item);
    const deps = others.flatMap((other) => other.deps).join();
    // Every number in it counts, also when it is written as `#03` or as a link.
    const needed = deps.match(/\d+/g) ?? [];
    if (needed.map(Number).includes(item.number)) return [];

    // By its number, as the engine finds it: its name may not be the one of the item.
    const tasks = numbered(cfg.tasks)
      .filter(({ number }) => number === item.number)
      .map(({ name }) => join(cfg.tasks, name))
      .filter((path) => statSync(path, { throwIfNoEntry: false })?.isDirectory());
    const roots = [ref.folder, ...tasks];
    const all = roots.flatMap(walk);
    const pathsOf = (isFolder: boolean) =>
      all.filter((entry) => entry.isFolder === isFolder).map(({ path }) => inHome(home, path));
    return [
      {
        kind: 'item' as const,
        number: ref.number,
        title: readItemOf(cfg, ref).title,
        path: inHome(home, ref.doc),
        roots: roots.map((root) => inHome(home, root)),
        files: pathsOf(false),
        folders: pathsOf(true).reverse(),
      },
    ];
  });
}

/** A path, then all that is below it. A link is no folder, wherever it leads. */
function walk(path: string): { path: string; isFolder: boolean }[] {
  const isFolder = lstatSync(path).isDirectory();
  const below = isFolder ? readdirSync(path).flatMap((name) => walk(join(path, name))) : [];
  return [{ path, isFolder }, ...below];
}

/** Whether a part of an item was built: a box of a task is ticked, or its state has one accepted. */
function isBuilt(home: string, { kind, roots, files }: Parked): boolean {
  if (kind !== 'item') return false;
  const [folder, ...tasks] = roots;
  // Each as text: one that is no task to msg does not hide the ticked box of another.
  const texts = files
    .filter((file) => tasks.includes(dirname(file)) && file.endsWith('.md'))
    .map((file) => readText(join(home, file)));
  if (texts.flatMap(splitLines).some((line) => checkboxState(line) === 'x')) return true;
  const known = Object.values(readState(join(home, folder!))?.build?.tasks ?? {});
  return known.some(({ status }) => status === 'accepted');
}

/**
 * The day of the commit since which a document is parked without a break. Undefined
 * when no commit parked it, or a later one took it up.
 */
function parkedSince(home: string, path: string): string | undefined {
  const isParked = (commit?: string): boolean => {
    const { code, out } = runGit(home, ['cat-file', 'blob', `${commit}:${path}`]);
    return code === 0 && readRunDoc(path, path, out.toString()).state === 'parked';
  };
  // The commits that changed it, newest first, each with its time and its parents. Left
  // to itself, git follows one side of a merge and misses what the other side did.
  const all = ['--simplify-merges', '--date-order', '--parents', '--timestamp'];
  const moved = mustGit(home, ['rev-list', ...all, 'HEAD', '--', path])
    .split('\n')
    .map((line) => line.split(' '))
    .find(([, commit, ...parents]) => isParked(commit) !== parents.some(isParked));
  if (moved === undefined || !isParked(moved[1])) return undefined;
  return dayOf(new Date(Number(moved[0]) * 1000).toISOString());
}
