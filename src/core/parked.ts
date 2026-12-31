// The cleanup of the prompts and explorations that stayed parked too long. The git
// history of the home is the only record of the day a document was parked.

import { existsSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { relative, sep } from 'node:path';

import { loadConfig } from '../../templates/scripts/roadmap-sync.mjs';
import { dayOf, now } from './clock';
import { unlessGone } from './fs';
import { git, mustGit } from './git';
import { commitInHome } from './home-commit';
import { readCommittingHome } from './homes';
import type { Project } from './projects';
import { listRunDocs, readRunDoc, type RunDoc, type RunKind } from './run-state';
import { changesOf, runGit } from './tree';

const KINDS: readonly RunKind[] = ['prompt', 'exploration'];
/** How many days a document may stay parked. */
const DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

interface Due extends RunDoc {
  readonly kind: RunKind;
  /** Its path as git names it, from the root of the home. */
  readonly inHome: string;
  /** The day it was parked. */
  readonly since: string;
}

export interface Deleted {
  /** The commit of the home that holds the deletion. */
  readonly commit: string;
  readonly docs: readonly (RunDoc & { readonly kind: RunKind })[];
}

interface Taken extends Due {
  readonly bytes: Buffer;
  readonly mode: number;
}

/**
 * Deletes the prompts and explorations of a project that stayed parked too long, in
 * one commit of the home. When it throws, each of them is there as it was. Undefined
 * when this call made no commit.
 */
export function deleteParked(project: Project): Deleted | undefined {
  const { home } = project;
  const due = dueDocs(project);
  if (due.length === 0) return undefined;

  const identity = readCommittingHome(home);
  const taken: Taken[] = [];
  try {
    for (const doc of due) {
      const file = take(doc.path);
      // Another session deletes the same documents: it goes on with the rest, and says so.
      if (file === undefined) break;
      taken.push({ ...doc, ...file });
    }
    const lines = taken.map(
      ({ kind, number, title, since }) => `${kind} ${number} — ${title}, parked since ${since}`,
    );
    const message = ['docs: delete what stayed parked too long', '', ...lines].join('\n');
    const paths = taken.map(({ path }) => path);
    if (!commitInHome(home, paths, message, identity)) return undefined;
  } catch (error) {
    // Another session may have committed the same deletion a moment before.
    const left = taken.filter(({ inHome }) => {
      const { code, stdout } = git(home, ['ls-tree', 'HEAD', '--', inHome]);
      return code !== 0 || stdout !== '';
    });
    for (const { path, bytes, mode } of left) {
      if (!existsSync(path)) writeFileSync(path, bytes, { mode });
    }
    if (taken.length > 0 && left.length === 0) return undefined;
    throw error;
  }
  // The last commit of these paths, also when another one was made since.
  const inHome = taken.map((doc) => doc.inHome);
  const commit = mustGit(home, [
    'log',
    '-1',
    '--no-show-signature',
    '--format=%h',
    'HEAD',
    '--',
    ...inHome,
  ]);
  return { commit, docs: taken };
}

/** Deletes a file and returns what it was. Of two sessions, only one gets it. */
function take(path: string): { bytes: Buffer; mode: number } | undefined {
  return unlessGone(() => {
    const file = { bytes: readFileSync(path), mode: statSync(path).mode };
    unlinkSync(path);
    return file;
  });
}

/** What the cleanup deletes. Git is asked nothing when no document may go. */
function dueDocs({ home, folder }: Project): Due[] {
  const cfg = loadConfig(folder);
  const today = Date.parse(dayOf(now()));
  const due = KINDS.flatMap((kind) => {
    const docs = listRunDocs(cfg, kind);
    // The highest number stays, so that no new document is given a number that was used.
    const highest = docs.at(-1)?.number;
    return docs
      .filter(({ state, number }) => state === 'parked' && number !== highest)
      .flatMap((doc) => {
        const inHome = relative(home, doc.path).split(sep).join('/');
        const since = parkedSince(home, inHome);
        const tooLong = since !== undefined && today - Date.parse(since) > DAYS * DAY_MS;
        return tooLong ? [{ ...doc, kind, inHome, since }] : [];
      });
  });
  if (due.length === 0) return [];

  const changed = new Set(changesOf(home).map(({ path }) => path));
  // `H` is a file git reports the changes of. It has another letter once git was told not to.
  const files = due.map(({ inHome }) => inHome);
  const reported = new Set(mustGit(home, ['ls-files', '-v', '-z', '--', ...files]).split('\0'));
  return due.filter(({ inHome }) => !changed.has(inHome) && reported.has(`H ${inHome}`));
}

/**
 * The day of the commit since which a document is parked without a break. Undefined
 * when no commit parked it, or a later one took it up.
 */
function parkedSince(home: string, inHome: string): string | undefined {
  const isParked = (commit?: string): boolean => {
    const { code, out } = runGit(home, ['cat-file', 'blob', `${commit}:${inHome}`]);
    return code === 0 && readRunDoc(inHome, inHome, out.toString()).state === 'parked';
  };
  // The commits that changed it, newest first, each with its time and its parents. Left
  // to itself, git follows one side of a merge and misses what the other side did.
  const all = ['--simplify-merges', '--date-order', '--parents', '--timestamp'];
  const moved = mustGit(home, ['rev-list', ...all, 'HEAD', '--', inHome])
    .split('\n')
    .map((line) => line.split(' '))
    .find(([, commit, ...parents]) => isParked(commit) !== parents.some(isParked));
  if (moved === undefined || !isParked(moved[1])) return undefined;
  return dayOf(new Date(Number(moved[0]) * 1000).toISOString());
}
