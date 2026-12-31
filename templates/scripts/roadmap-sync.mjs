#!/usr/bin/env node
/**
 * Derive the status of each roadmap item from the docs of its tasks, and write it
 * in the header of the item's document.
 *
 * Nothing in markdown computes. This is what makes the derived state real:
 *
 * - a task's status is the count of its ticked acceptance criteria
 * - a roadmap item's status is its tasks' statuses, once it has tasks. Two
 *   statuses are never derived: `planning`, which `msg` flips when the planning
 *   steps are done, and `parked`, which a person writes
 *
 * A roadmap item is a folder, not a file. It lives at `docs/roadmap/NN-slug/` and
 * its `README.md` is the document this reads and rewrites. Anything else in that
 * folder — `state.json`, `design.html`, a contract, diagrams — is not the
 * engine's: it never reads it, never validates it, never rewrites it and never
 * deletes it.
 *
 * A task folder is history and stays for good. Nothing here asks for one to be
 * removed. A header field the engine has no use for is read past without a
 * problem, which is what happens to the `Estimate`, `Landed` and `Merged` of a
 * header written before.
 *
 * What it never does: tick a checkbox, edit a task file, delete a task folder, or
 * touch hand-written prose.
 *
 * It works on a project folder in a home, and reads every path from the
 * `project.yml` at that folder's root.
 *
 *     msg sync
 *
 * Zero non-builtin imports, by rule.
 */

import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const DASH = '—';

/**
 * The states of every document that gets executed: a roadmap item, a prompt, an
 * exploration. `src/core/run-state.ts` holds the moves between them for the last two.
 */
export const RUN_STATES = /** @type {const} */ (['not-started', 'in-progress', 'parked', 'done']);

/** The statuses of a roadmap item, which is planned before it can start. @type {string[]} */
export const STATUSES = ['planning', ...RUN_STATES];

const TITLE_RE = /^#\s+(\d+)\s+[—-]\s+(.*)$/;
const FIELD_RE = /\*\*(?<key>[A-Za-z ]+):\*\*\s*(?<value>[^·\n]*)/g;
const CHECKBOX_RE = /^\s*-\s+\[( |x)\]/i;

const DEFAULT_STRUCTURE = {
  roadmap: 'docs/roadmap/',
  tasks: 'docs/tasks/',
  explorations: 'docs/explorations/',
  ditched: 'docs/ditched/',
};

export class DocError extends Error {}

// --------------------------------------------------------------------------- io

/**
 * Read a file with newlines normalised, matching Python's universal-newline text
 * mode. Without this a CRLF checkout leaks a trailing `\r` into every parsed
 * title and field value.
 *
 * @param {string} path
 * @returns {string}
 */
export function readText(path) {
  return readFileSync(path, 'utf8').replace(/\r\n?/g, '\n');
}

/**
 * Split on newlines the way Python's `str.splitlines()` does: no trailing empty
 * element when the text ends in a newline.
 *
 * @param {string} text
 * @returns {string[]}
 */
export function splitLines(text) {
  if (text === '') return [];
  const lines = text.split('\n');
  if (lines[lines.length - 1] === '') lines.pop();
  return lines;
}

/**
 * Names in a directory matching a predicate, sorted by code unit — never
 * `localeCompare`, which reorders digits and punctuation. readdir order is
 * filesystem-dependent, so an unsorted listing is a silent nondeterminism bug.
 *
 * @param {string} dir
 * @param {(name: string) => boolean} predicate
 * @returns {string[]}
 */
function listSorted(dir, predicate) {
  if (!existsSync(dir) || !statSync(dir).isDirectory()) return [];
  return readdirSync(dir).filter(predicate).sort();
}

/** Matches the glob `[0-9]*.md`. @param {string} name */
const isNumberedDoc = (name) => /^[0-9].*\.md$/.test(name);

/** Matches the glob `[0-9]*-*`. @param {string} name */
const isNumberedFolder = (name) => /^[0-9]/.test(name) && name.indexOf('-', 1) !== -1;

// --------------------------------------------------------------------------- project.yml

/**
 * Nearest ancestor holding project.yml, else the repo root, else the start dir.
 *
 * @param {string} start
 * @returns {string}
 */
export function findRoot(start) {
  const chain = [];
  for (let dir = resolve(start); ; dir = dirname(dir)) {
    chain.push(dir);
    if (dirname(dir) === dir) break;
  }
  for (const dir of chain) if (existsSync(join(dir, 'project.yml'))) return dir;
  for (const dir of chain) if (existsSync(join(dir, '.git'))) return dir;
  return resolve(start);
}

/**
 * A deliberately tiny YAML subset: scalars, one level of nesting, flow lists.
 *
 * project.yml is a manifest, not a program. Supporting the whole language would
 * mean a dependency, and the schema msg writes never needs one.
 *
 * Returns Maps rather than objects because integer-like object keys reorder in
 * JS, and the areas block is rendered back out in the order it was written.
 *
 * @param {string} text
 * @returns {Map<string, string | string[] | Map<string, string>>}
 */
export function parseSimpleYaml(text) {
  /** @type {Map<string, string | string[] | Map<string, string>>} */
  const root = new Map();
  /** @type {Map<string, string> | null} */
  let current = null;

  // Only a pair around the whole value: `sh -c "npm test"` ends with a quote of its own.
  const unquote = (/** @type {string} */ v) => v.replace(/^(['"])((?:(?!\1).)*)\1$/, '$2');

  for (const raw of splitLines(text)) {
    const line = (raw.includes(' #') ? raw.slice(0, raw.indexOf(' #')) : raw).replace(/\s+$/, '');
    if (line.trim() === '' || line.trimStart().startsWith('#')) continue;

    const indented = line[0] === ' ' || line[0] === '\t';
    const trimmed = line.trim();
    // Only the first colon separates; a value may contain more.
    const colon = trimmed.indexOf(':');
    const key = (colon === -1 ? trimmed : trimmed.slice(0, colon)).trim();
    const value = (colon === -1 ? '' : trimmed.slice(colon + 1)).trim();

    if (indented && current !== null) {
      current.set(key, unquote(value));
      continue;
    }

    if (value === '') {
      current = new Map();
      root.set(key, current);
    } else if (value.startsWith('[') && value.endsWith(']')) {
      root.set(
        key,
        value
          .slice(1, -1)
          .split(',')
          .map((v) => unquote(v.trim()))
          .filter((v) => v !== ''),
      );
      current = null;
    } else {
      root.set(key, unquote(value));
      current = null;
    }
  }

  return root;
}

/**
 * @typedef {object} Config
 * @property {string} root
 * @property {string} roadmap
 * @property {string} tasks
 * @property {string} explorations
 * @property {string} ditched
 * @property {Array<{ block: string, key: string, value: string }>} manifestPaths
 * @property {(path: string) => string} rel
 */

/**
 * @param {string} [startDir]
 * @returns {Config}
 */
export function loadConfig(startDir) {
  const start = startDir ?? dirname(fileURLToPath(import.meta.url));
  const root = findRoot(start);

  /** @type {Map<string, unknown>} */
  let raw = new Map();
  const manifest = join(root, 'project.yml');
  if (existsSync(manifest)) raw = parseSimpleYaml(readText(manifest));

  const block = (/** @type {string} */ name) => {
    const value = raw.get(name);
    return value instanceof Map ? value : new Map();
  };
  const structure = block('structure');

  const folder = (/** @type {'roadmap'|'tasks'|'explorations'|'ditched'} */ name) =>
    join(root, String(structure.get(name) || DEFAULT_STRUCTURE[name]).replace(/\/+$/, ''));

  /** @type {Array<{ block: string, key: string, value: string }>} */
  const manifestPaths = [];
  if (existsSync(manifest)) {
    // `areas` is what a manifest held before the four standards docs. It is still read.
    for (const name of ['structure', 'standards', 'areas']) {
      for (const [key, value] of block(name)) manifestPaths.push({ block: name, key, value });
    }
    const requirementsFile = raw.get('requirementsFile');
    if (typeof requirementsFile === 'string' && requirementsFile.trim() !== '') {
      manifestPaths.push({ block: 'requirementsFile', key: '', value: requirementsFile });
    }
  }

  return {
    root,
    roadmap: folder('roadmap'),
    tasks: folder('tasks'),
    explorations: folder('explorations'),
    ditched: folder('ditched'),
    manifestPaths,
    rel(path) {
      const r = relative(root, path);
      return (r.startsWith('..') ? path : r).split('\\').join('/');
    },
  };
}

// --------------------------------------------------------------------------- parsing

/**
 * @typedef {object} Header
 * @property {number} number
 * @property {string} title
 * @property {Map<string, string>} fields
 * @property {string} text
 */

/**
 * Return the number, title, header fields and body of a numbered doc.
 *
 * `label` is what an error message calls the doc. It defaults to the file's own
 * name, which is right for a task or an exploration. A roadmap item's doc is
 * always named `README.md`, so a caller there passes the item folder's name
 * instead — otherwise every broken roadmap doc would just report `README.md`.
 *
 * @param {string} path
 * @param {string} [label]
 * @returns {Header}
 */
export function parseHeader(path, label) {
  const text = readText(path);
  const lines = splitLines(text);
  const name = label ?? basename(path);
  if (lines.length === 0) throw new DocError(`${name}: empty`);

  const titleMatch = TITLE_RE.exec(lines[0]);
  if (!titleMatch) throw new DocError(`${name}: first line is not \`# NN — Title\``);
  const number = Number(titleMatch[1]);
  const title = titleMatch[2].trim();

  const headerLine = lines.slice(1, 6).find((line) => line.startsWith('**'));
  if (headerLine === undefined) throw new DocError(`${name}: no \`**Key:** value\` metadata header`);

  /** @type {Map<string, string>} */
  const fields = new Map();
  // matchAll rather than a loop over .exec: a module-level /g regex leaks
  // lastIndex between calls.
  for (const m of headerLine.matchAll(FIELD_RE)) {
    const groups = m.groups;
    if (groups) fields.set(groups.key.trim(), groups.value.trim());
  }
  return { number, title, fields, text };
}

/**
 * `01, 02` -> ['01', '02']; an em dash or blank -> []. Kept as written.
 *
 * @param {string} raw
 * @returns {string[]}
 */
export function parseDeps(raw) {
  if (!raw || raw.trim() === DASH || raw.trim() === '-' || raw.trim() === '') return [];
  return raw
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part !== '');
}

/** @param {number} n */
const pad = (n) => String(n).padStart(2, '0');

/** @param {string} s */
const isDigits = (s) => /^[0-9]+$/.test(s);

/**
 * @typedef {object} Task
 * @property {number} number
 * @property {string} path
 * @property {number} ticked
 * @property {number} total
 */

/**
 * @typedef {object} RoadmapItem
 * @property {number} number
 * @property {string} slug
 * @property {string} path
 * @property {string} status
 * @property {string[]} deps
 * @property {string} text
 * @property {Task[]} tasks
 */

/** @param {RoadmapItem | Task} x */
export const key = (x) => pad(x.number);

/** @param {RoadmapItem} item */
export const depNumbers = (item) => item.deps.filter(isDigits).map(Number);

/** @param {Task} task */
export function taskStatus(task) {
  if (task.total && task.ticked === task.total) return 'done';
  return task.ticked ? 'in-progress' : 'not-started';
}

/**
 * What a load left out, for a caller that goes on past a document it cannot read.
 * Without one, a load stops there.
 *
 * @typedef {object} LeftOut
 * @property {Set<number>} items  the number of each item that is not in the list
 * @property {Set<number>} tasks  the number of each item with a task that is not in the list
 */

/** The number a folder starts with. @param {string} name */
const folderNumber = (name) => Number(name.slice(0, name.indexOf('-')));

/**
 * The problem of a document that cannot be read. Any other error goes on.
 *
 * @param {unknown} error
 * @param {string} label
 * @returns {string}
 */
function unreadable(error, label) {
  if (error instanceof DocError) return error.message;
  // The system would not let it be read, and its message may not say which one.
  if (error instanceof Error && 'syscall' in error) return `${label}: ${error.message}`;
  throw error;
}

/**
 * A roadmap item is the folder `docs/roadmap/NN-slug/`; its document is the
 * `README.md` inside it. We list the numbered folders, not files, and read each
 * folder's `README.md`. `item.slug` is the folder name; `item.path` is the path
 * to that `README.md`.
 *
 * Two things that used to be impossible are now just problems, not crashes:
 * a numbered folder with no `README.md`, and a leftover single file
 * `docs/roadmap/NN-slug.md` from before the folder layout. The second one says
 * where to move it. Staying silent about either is how a repository ends up half
 * migrated.
 *
 * @param {Config} cfg
 * @param {string[]} problems
 * @param {LeftOut} [leftOut]
 * @returns {Map<number, RoadmapItem>}
 */
export function loadRoadmap(cfg, problems, leftOut) {
  /** @type {Map<number, RoadmapItem>} */
  const items = new Map();
  const roadmapRel = cfg.rel(cfg.roadmap);

  for (const name of listSorted(cfg.roadmap, isNumberedFolder)) {
    const folder = join(cfg.roadmap, name);
    // `isNumberedFolder` also matches a name like `01-old.md`. Skip anything that
    // is not a directory here; the leftover-file check below reports those.
    if (!statSync(folder).isDirectory()) continue;

    const path = join(folder, 'README.md');
    if (!existsSync(path)) {
      problems.push(
        `${roadmapRel}/${name}: no README.md inside — that file is the item's document`,
      );
      leftOut?.items.add(folderNumber(name));
      continue;
    }

    const label = leftOut ? cfg.rel(path) : name;
    // A title may carry another number than its folder, and a dependency means the title's.
    const numbers = [folderNumber(name)];
    try {
      const { number, fields, text } = parseHeader(path, label);
      numbers.push(number);
      const status = (fields.get('Status') ?? '').trim();
      if (!STATUSES.includes(status)) {
        throw new DocError(`${label}: status '${status}' not one of ${STATUSES.join(', ')}`);
      }
      const existing = items.get(number);
      if (existing) {
        throw new DocError(`${label}: number ${pad(number)} is already taken by ${existing.slug}/`);
      }
      items.set(number, {
        number,
        slug: name,
        path,
        status,
        deps: parseDeps(fields.get('Depends on') ?? ''),
        text,
        tasks: [],
      });
    } catch (error) {
      if (leftOut === undefined) throw error;
      problems.push(unreadable(error, label));
      for (const number of numbers) leftOut.items.add(number);
    }
  }

  // A file `docs/roadmap/NN-slug.md` is the old layout. Do not try to parse it
  // and do not ignore it — tell the user where it has to move.
  for (const name of listSorted(cfg.roadmap, isNumberedDoc)) {
    const slug = name.replace(/\.md$/, '');
    problems.push(
      `${roadmapRel}/${name}: a roadmap item is a folder now — move it to ${slug}/README.md`,
    );
    leftOut?.items.add(folderNumber(name));
  }

  return items;
}

/**
 * @param {string} line
 * @returns {string | null} 'x' when ticked, ' ' when open, null for any other line
 */
export function checkboxState(line) {
  const m = CHECKBOX_RE.exec(line);
  return m === null ? null : m[1].toLowerCase();
}

/**
 * @param {Config} cfg
 * @param {Map<number, RoadmapItem>} items
 * @param {string[]} problems
 * @param {LeftOut} [leftOut]  what `loadRoadmap` left out: a task folder of one is passed over
 */
export function loadTasks(cfg, items, problems, leftOut) {
  const tasksRel = cfg.rel(cfg.tasks);
  for (const folderName of listSorted(cfg.tasks, isNumberedFolder)) {
    const folder = join(cfg.tasks, folderName);
    if (!statSync(folder).isDirectory()) continue;

    const number = folderNumber(folderName);
    const item = items.get(number);
    if (leftOut?.items.has(number) && folderName !== item?.slug) continue;
    if (item === undefined) {
      problems.push(`${tasksRel}/${folderName}: no roadmap doc ${pad(number)}`);
      continue;
    }
    if (folderName !== item.slug) {
      problems.push(
        `${tasksRel}/${folderName}: folder should be named ${item.slug} after its roadmap doc`,
      );
    }

    for (const name of listSorted(folder, isNumberedDoc)) {
      const path = join(folder, name);
      let header;
      try {
        header = parseHeader(path, leftOut && cfg.rel(path));
      } catch (error) {
        if (leftOut === undefined) throw error;
        problems.push(unreadable(error, cfg.rel(path)));
        leftOut.tasks.add(number);
        continue;
      }
      const { number: taskNumber, text } = header;
      const marker = '## Acceptance criteria';
      const at = text.indexOf(marker);
      if (at === -1) {
        problems.push(`${tasksRel}/${folderName}/${name}: no acceptance criteria`);
        continue;
      }
      // indexOf + slice, never split: `split` has no maxsplit and would shatter a
      // doc that names the heading twice.
      const boxes = splitLines(text.slice(at + marker.length))
        .map((line) => checkboxState(line))
        .filter((state) => state !== null);

      item.tasks.push({
        number: taskNumber,
        path,
        ticked: boxes.filter((b) => b === 'x').length,
        total: boxes.length,
      });
    }
    item.tasks.sort((a, b) => a.number - b.number);
  }
}

// --------------------------------------------------------------------------- derivation

// Statuses the tasks never overwrite. `parked` is a person's decision. `planning`
// lasts until `msg` records the last planning step, and the tasks of an item are
// written before that: deriving from them would end the planning too early.
const KEPT_STATUSES = ['planning', 'parked'];

/**
 * The checkboxes of an item's tasks win over the roadmap doc's stored status,
 * unless that status is one of the kept ones.
 *
 * @param {Map<number, RoadmapItem>} items
 * @returns {string[]}
 */
export function deriveStatuses(items) {
  /** @type {string[]} */
  const changes = [];
  for (const item of items.values()) {
    if (item.tasks.length === 0) continue;
    if (KEPT_STATUSES.includes(item.status)) continue;
    const ticked = item.tasks.reduce((sum, t) => sum + t.ticked, 0);
    const total = item.tasks.reduce((sum, t) => sum + t.total, 0);
    const derived = total && ticked === total ? 'done' : ticked ? 'in-progress' : 'not-started';
    if (derived !== item.status) {
      changes.push(`roadmap ${key(item)} ${item.status} -> ${derived}`);
      item.status = derived;
      item.text = replaceField(item.text, 'Status', derived);
    }
  }
  return changes;
}

/**
 * Replace the first `**Key:** value` in the text, preserving the trailing space
 * that separates it from the next `·` field.
 *
 * @param {string} text
 * @param {string} keyName
 * @param {string} value
 * @returns {string}
 */
export function replaceField(text, keyName, value) {
  const escaped = keyName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // No /g: first occurrence only, matching Python's count=1. A function
  // replacement keeps `$&` and `$1` inside `value` literal.
  return text.replace(
    new RegExp(`(\\*\\*${escaped}:\\*\\*\\s*)([^·\\n]*)`),
    (_match, prefix, old) => (old.endsWith(' ') ? `${prefix}${value} ` : `${prefix}${value}`),
  );
}

/**
 * @param {Map<number, RoadmapItem>} items
 * @param {string[]} problems
 * @param {(item: RoadmapItem) => string} nameOf  what a problem calls an item
 */
export function validate(items, problems, nameOf) {
  for (const item of items.values()) {
    for (const dep of item.deps) {
      if (!isDigits(dep)) {
        problems.push(`${nameOf(item)}: dependency '${dep}' is not a number`);
      } else if (!items.has(Number(dep))) {
        problems.push(`${nameOf(item)}: depends on ${dep}, which does not exist`);
      } else if (Number(dep) === item.number) {
        problems.push(`${nameOf(item)}: depends on itself`);
      }
    }
    if (item.status === 'done') {
      const openDeps = depNumbers(item).filter((d) => {
        const dep = items.get(d);
        return dep !== undefined && dep.status !== 'done';
      });
      if (openDeps.length) {
        problems.push(
          `${nameOf(item)}: done, but ${openDeps.map(pad).join(', ')} is not`,
        );
      }
    }
  }
}

// --------------------------------------------------------------------------- driver

/**
 * What `run` writes, without writing it: the items whose status is not the one their
 * tasks give, each with the new status in its `text`, and a line for each change. A
 * document that cannot be read is a `DocError`.
 *
 * @param {Config} cfg
 * @returns {{ items: RoadmapItem[], changes: string[] }}
 */
export function staleItems(cfg) {
  if (!existsSync(cfg.roadmap) || !statSync(cfg.roadmap).isDirectory()) {
    throw new DocError(
      `${cfg.rel(cfg.roadmap)}/ does not exist — create the folder or correct structure.roadmap in project.yml`,
    );
  }
  const items = loadRoadmap(cfg, []);
  loadTasks(cfg, items, []);
  const changes = deriveStatuses(items);
  return {
    items: [...items.values()].filter((item) => item.text !== readText(item.path)),
    changes,
  };
}

/**
 * Write the status of each item that its tasks give, and return the lines that say so.
 *
 * @param {Config} cfg
 * @returns {string[]}
 */
export function run(cfg) {
  const { items, changes } = staleItems(cfg);
  for (const item of items) writeFileSync(item.path, item.text, 'utf8');
  if (items.length === 0) return ['  nothing to do — every status already matches the tasks'];
  return [
    ...changes.map((line) => `  status  ${line}`),
    ...items.map((item) => `  wrote   ${cfg.rel(item.path)}`),
  ];
}

/** @returns {number} */
function main() {
  try {
    for (const line of run(loadConfig())) process.stdout.write(`${line}\n`);
    return 0;
  } catch (error) {
    if (!(error instanceof DocError)) throw error;
    process.stderr.write(`error: ${error.message}\n`);
    return 2;
  }
}

// Run only as a script, never on import — a top-level side effect would make
// every pure function above untestable.
//
// The filename check is not redundant. The CLI imports `parseSimpleYaml` from
// this file so the two can never disagree about a manifest, and its bundler
// inlines this module into its own entry point. There `import.meta.url` and
// `argv[1]` are the same file, so the URL comparison alone is true and the
// engine would hijack every CLI invocation. Only a file still named
// roadmap-sync.mjs is allowed to self-execute: the golden tests still run it as
// a script.
const entry = process.argv[1];
const isVendoredScript = import.meta.url.endsWith('/roadmap-sync.mjs');
if (isVendoredScript && entry !== undefined && import.meta.url === pathToFileURL(entry).href) {
  process.exitCode = main();
}
