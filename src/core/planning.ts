// What `msg item new`, `msg task new`, `msg next` and `msg done` share: each works
// on the planning docs of the project it is run in.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { DocError, loadConfig, run } from '../../templates/scripts/roadmap-sync.mjs';
import { UsageError } from './errors';
import { Refusal } from './git';
import { commitInHome } from './home-commit';
import type { Committer } from './homes';
import { ITEM_DOC, pad, slugOf, type Config, type ItemRef } from './item';
import { withProject, type Project } from './projects';

/** What a command hands back to the command line. A refusal is code 1 with one `error:` line. */
export interface Outcome {
  readonly code: 0 | 1;
  readonly out: string[];
  readonly err: string[];
}

/**
 * Runs `use` with the project `root` belongs to and where its planning folders
 * are. A refusal thrown inside, and a doc the engine cannot read, end the command
 * with code 1 and one `error:` line.
 */
export function inProject(root: string, use: (project: Project, cfg: Config) => Outcome): Outcome {
  return withProject(root, (project) => {
    try {
      return use(project, loadConfig(project.folder));
    } catch (error) {
      // A refusal reaches `withProject`. The engine's own error has no `error:` yet.
      if (error instanceof DocError) throw new Refusal(`error: ${error.message}`);
      // A folder or a file the system would not let msg read or write.
      if (error instanceof Error && 'syscall' in error) {
        throw new Refusal(`error: ${error.message}`);
      }
      throw error;
    }
  });
}

/** The refusal of what a gate finds problems with: each on its own line, then how many there are. */
export function notReady(what: string, problems: readonly string[]): Refusal {
  const count = problems.length === 1 ? '1 problem' : `${problems.length} problems`;
  const lines = problems.map((problem) => `  problem  ${problem}`);
  return new Refusal(`error: ${what} — ${count}`, undefined, lines);
}

/**
 * Why the docs of a project cannot be read, when that is what an error says: the
 * engine's own, or a refusal. A command that lists never fails on one: it says so
 * in a line. Undefined for any other error.
 */
export function unreadableDocs(error: unknown): string | undefined {
  if (error instanceof DocError) return error.message;
  if (error instanceof Refusal) return error.message.replace(/^error: /, '');
  return undefined;
}

/**
 * Refuses when the engine cannot read the project's docs. A command asks before
 * it writes, so that the tables can be made again from what it wrote.
 */
export function checkReadable(cfg: Config): void {
  refuseUnreadable(run(cfg, true));
}

/**
 * Makes every table and status again from the docs, and returns the files it
 * wrote. Problems the engine lists do not stop it.
 */
export function syncTables(cfg: Config): string[] {
  return filesNamed(cfg, run(cfg, false), '  wrote   ');
}

/** The files a sync would write now: the ones that no longer match the docs. */
function staleFiles(cfg: Config): string[] {
  return filesNamed(cfg, run(cfg, true), '  stale   ');
}

/**
 * The files the engine names in the lines that start with `mark`, as absolute
 * paths: it prints each as the project's root names it.
 */
function filesNamed(cfg: Config, result: ReturnType<typeof run>, mark: string): string[] {
  refuseUnreadable(result);
  return result.out
    .filter((line) => line.startsWith(mark))
    .map((line) => resolve(cfg.root, line.slice(mark.length)));
}

/**
 * The engine says it could not read the docs with one `error:` line, whatever
 * code it ends with. What it lists as stale or as a problem is no such line.
 */
function refuseUnreadable({ err }: { readonly err: readonly string[] }): void {
  const error = err.find((line) => line.startsWith('error: '));
  if (error !== undefined) throw new Refusal(error);
}

/**
 * Makes the tables again and commits an item in its home: its folder, its task
 * folder, the tables, and every other file the engine wrote in this run, which
 * may be the document or the task table of another item whose status it derived
 * again. A step that changes another file names it in `also`. Nothing else that
 * is changed in the home goes in.
 *
 * When the engine cannot read the docs or git refuses the commit, what the
 * engine wrote is put back as it was and the refusal goes on: the caller takes
 * back what it wrote itself, so that a refusal leaves nothing behind.
 */
export function syncAndCommit(
  project: Project,
  cfg: Config,
  item: ItemRef,
  message: string,
  identity: Committer,
  also: readonly string[] = [],
): void {
  const before = staleFiles(cfg).map((path) => [path, readFileSync(path)] as const);
  try {
    const wrote = syncTables(cfg);
    const tables = [cfg.roadmap, cfg.tasks, cfg.explorations, cfg.ditched]
      .map((folder) => join(folder, ITEM_DOC))
      .filter((table) => existsSync(table));
    const paths = [item.folder, item.tasks, ...tables, ...wrote, ...also];
    commitInHome(project.home, paths, message, identity);
  } catch (error) {
    for (const [path, bytes] of before) writeFileSync(path, bytes);
    throw error;
  }
}

/** One of the values a flag takes, or undefined when the flag was left out. Another is wrong arguments. */
export function oneOf<T extends string>(
  flag: string,
  value: string | undefined,
  known: readonly T[],
): T | undefined {
  if (value === undefined || known.includes(value as T)) return value as T | undefined;
  throw new UsageError(`unknown ${flag} '${value}'. Known: ${known.join(', ')}`);
}

/** `01, 2` as `['01', '02']`. What is not a list of numbers is wrong arguments. */
export function numbersOf(flag: string, value: string | undefined): string[] {
  if (value === undefined) return [];
  const parts = value.split(',').map((part) => part.trim());
  if (!parts.every((part) => /^\d+$/.test(part))) {
    throw new UsageError(`--${flag} takes numbers separated by commas, such as 01,02`);
  }
  return [...new Set(parts.map((part) => pad(Number(part))))];
}

/** The number of an item or a task, as a command was given it. */
export function numberOf(what: string, value: string): string {
  if (!/^\d+$/.test(value))
    throw new UsageError(`${what} is a number, such as 03, not \`${value}\``);
  return pad(Number(value));
}

/** A title as it is written into a document: one line, with something a folder can be named after. */
export function titleOf(what: string, value: string): string {
  const title = value.trim();
  if (/[\r\n]/.test(title)) throw new UsageError(`the title of ${what} is one line`);
  // The folder is named after the title, in the letters a to z and the digits.
  if (slugOf(title) === '') {
    throw new UsageError(`the title of ${what} needs a letter from a to z or a digit`);
  }
  if (title.includes('|')) {
    throw new UsageError(`the title of ${what} cannot hold |: it would add a cell to the tables`);
  }
  return title;
}
