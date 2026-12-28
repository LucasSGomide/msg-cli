// Whether the standards docs of a project hold together: each id names one rule, and
// every id that work still to be done cites is there. `msg check` reports it.

import { join } from 'node:path';

import {
  deriveStatuses,
  loadRoadmap,
  loadTasks,
  readText,
  splitLines,
  taskStatus,
} from '../../templates/scripts/roadmap-sync.mjs';
import { isFile, knownTo, undefinedRules } from './gates';
import type { Config } from './item';
import { unreadableDocs } from './planning';
import {
  brokenRules,
  RULE_LETTERS,
  rulesOf,
  rulesPart,
  type Rule,
  type Standard,
} from './standards';

/** A standards doc is read whole before any change, so it is kept to this many lines. */
export const LONGEST_DOC = 230;

/** A document, and what a problem calls it. */
interface Doc {
  readonly file: string;
  readonly text: string;
}

/** A standards doc, with the lines of it that were meant as a rule and are none. */
interface StandardDoc extends Doc {
  readonly broken: readonly Rule[];
}

const read = (cfg: Config, path: string): Doc => ({ file: cfg.rel(path), text: readText(path) });

/** What `msg check` says of the standards docs. A manifest that names none has nothing to check. */
export function checkStandards(cfg: Config): {
  readonly problems: string[];
  readonly notes: string[];
} {
  // Two standards may share one doc, and then its rules have the letters of both.
  const letters = new Map<string, string>();
  for (const { block, key, value } of cfg.manifestPaths) {
    if (block !== 'standards') continue;
    const path = join(cfg.root, value);
    letters.set(path, (letters.get(path) ?? '') + (RULE_LETTERS[key as Standard] ?? ''));
  }
  const docs = [...letters].flatMap(([path, own]) => {
    if (!isFile(path)) return [];
    const doc = read(cfg, path);
    return [{ ...doc, broken: brokenRules(doc.text, own) }];
  });
  const problems = [...brokenLines(docs), ...definedTwice(docs)];
  // A doc that is missing is a problem of its own, and it may define what is cited.
  if (docs.length > 0 && docs.length === letters.size) problems.push(...undefinedIn(cfg, docs));

  const notes = docs.flatMap(({ file, text }) => {
    const { length } = splitLines(text.trimEnd());
    return length > LONGEST_DOC
      ? [`${file} has ${length} lines, and a standards doc is best kept to ${LONGEST_DOC}`]
      : [];
  });
  return { problems, notes };
}

function brokenLines(docs: readonly StandardDoc[]): string[] {
  return docs.flatMap(({ file, broken }) =>
    broken.map(
      ({ id, line }) =>
        `${file} line ${line} starts with ${id} and is not written as a rule: one starts \`- **A-12** \`, with the letter N, A, S or D and a number with no zero before it`,
    ),
  );
}

function definedTwice(docs: readonly Doc[]): string[] {
  const places = new Map<string, string[]>();
  for (const { file, text } of docs) {
    for (const { id, line } of rulesOf(text)) {
      places.set(id, [...(places.get(id) ?? []), `${file} line ${line}`]);
    }
  }
  return [...places]
    .filter(([, at]) => at.length > 1)
    .map(([id, at]) => `${at.join(' and ')} each define ${id}: an id names one rule`);
}

function undefinedIn(cfg: Config, docs: readonly StandardDoc[]): string[] {
  const { rules, items } = knownTo(cfg);
  // A rule msg cannot read is a problem already, and not one more for each place that cites it.
  const broken = docs.flatMap((doc) => doc.broken.flatMap(({ id }) => [id, meant(id)]));
  const known = { items, rules: new Set([...rules, ...broken]) };
  const unknown = ({ file, text }: Doc) => undefinedRules(file, text, known);

  const problems = docs.flatMap(({ file, text }) => unknown({ file, text: rulesPart(text) }));
  try {
    return [...problems, ...openDocs(cfg).flatMap(unknown)];
  } catch (error) {
    const why = unreadableDocs(error);
    if (why === undefined) throw error;
    return [...problems, `cannot read the docs — ${why}`];
  }
}

/** The id a broken one was meant to be: `S-12` for `S12`, `S 12` and `S-012`. */
const meant = (id: string) => `${id[0]}-${Number(/\d+/.exec(id)![0])}`;

/**
 * The documents of the work that is still to be done. An item that is done, and a
 * task whose boxes are all ticked, are history: they may cite a rule that was
 * removed since.
 */
function openDocs(cfg: Config): Doc[] {
  const items = loadRoadmap(cfg, []);
  loadTasks(cfg, items, []);
  deriveStatuses(items);
  return [...items.values()]
    .filter((item) => item.status !== 'done')
    .flatMap((item) => [item, ...item.tasks.filter((task) => taskStatus(task) !== 'done')])
    .map(({ path }) => read(cfg, path));
}
