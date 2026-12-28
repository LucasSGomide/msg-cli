// What code checks before it records a step. One function per gate: each returns
// the problems it finds, and none means the step may be recorded. A problem is one
// plain sentence that names the file and says what is wrong with it.

import { readFileSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';

import { readText } from '../../templates/scripts/roadmap-sync.mjs';
import {
  DESIGN_FILE,
  listItems,
  sectionOf,
  TASK_KINDS,
  TASK_SECTIONS,
  type Config,
  type ItemDoc,
  type TaskDoc,
} from './item';
import { citedIds, ruleIds } from './standards';
import type { ItemState } from './state';
import { TIERS } from './tiers';

/** A file a gate reads: where it is, and what a problem calls it. */
export interface GateFile {
  readonly path: string;
  readonly file: string;
}

/** What a project holds that an item may point at. */
export interface Known {
  /** The ids of the rules its standards docs define: `A-12`. */
  readonly rules: ReadonlySet<string>;
  /** The numbers of its roadmap items: `03`. */
  readonly items: ReadonlySet<string>;
}

/** The tasks of one item, as the tasks gate is handed them. */
export interface TaskFolder {
  /** What a problem calls the folder. */
  readonly file: string;
  readonly tasks: readonly TaskDoc[];
  /** Whether what is asked about is still to be built: then no criterion of it is ticked. */
  readonly planning: boolean;
}

const hasText = (doc: ItemDoc | TaskDoc, title: string) =>
  (sectionOf(doc, title)?.text ?? '') !== '';

/** The values that appear more than once, each once. */
function repeated(values: readonly string[]): string[] {
  return [...new Set(values.filter((value, index) => values.indexOf(value) !== index))];
}

// ------------------------------------------------------------------------ idea

/** The item says what is wrong today and for whom, and every requirement serves a user need. */
export function ideaGate(item: ItemDoc): string[] {
  const { file, needs, requirements } = item;
  const problems: string[] = [];

  if (!hasText(item, 'Problem')) problems.push(`${file} has no text under ## Problem`);
  if (needs.length === 0) {
    problems.push(`${file} has no user need: write one under ## User needs, as \`- **UN1** …\``);
  }
  if (requirements.length === 0) {
    problems.push(
      `${file} has no requirement: write one under ## Requirements, as \`- **FR1** (UN1) …\``,
    );
  }
  for (const { section, line } of item.strays) {
    problems.push(
      section === 'User needs'
        ? `${file} line ${line} is a list item that is no user need: one starts \`- **UN1** \``
        : `${file} line ${line} is a list item that is no requirement: one starts \`- **FR1** (UN1) \``,
    );
  }
  for (const id of repeated(needs.map((need) => need.id))) {
    problems.push(`${file} has two user needs with the id ${id}`);
  }
  for (const id of repeated(requirements.map((requirement) => requirement.id))) {
    problems.push(`${file} has two requirements with the id ${id}`);
  }

  const needIds = new Set(needs.map((need) => need.id));
  for (const requirement of requirements) {
    const where = `${file} line ${requirement.line}: ${requirement.id}`;
    if (requirement.needs.length === 0) {
      problems.push(`${where} names no user need: write the ones it serves after its id, as (UN1)`);
    }
    for (const need of requirement.needs) {
      if (!needIds.has(need)) problems.push(`${where} names ${need}, which is no user need`);
    }
  }
  const named = new Set(requirements.flatMap((requirement) => requirement.needs));
  for (const need of needs) {
    if (!named.has(need.id)) {
      problems.push(`${file} line ${need.line}: no requirement names ${need.id}`);
    }
  }

  if (sectionOf(item, 'Out of scope') === undefined) {
    problems.push(`${file} has no ## Out of scope section: add it, even to say there is none`);
  }
  return problems;
}

// ------------------------------------------------------------------------ design

/** The size a design page may have, in bytes. */
export const DESIGN_LIMIT = 300 * 1024;

const NO_DESIGN_SECTION = "has no ## Design section: add it, msg writes the design's line there";

/** The page of an item's design, where it is whether or not it is there. */
export function designPage(cfg: Config, folder: string): GateFile {
  const path = join(folder, DESIGN_FILE);
  return { path, file: cfg.rel(path) };
}

export const isFile = (path: string) =>
  statSync(path, { throwIfNoEntry: false })?.isFile() === true;

const FORBIDDEN_ELEMENT = /<(script|iframe|object|embed)(?![\w-])/gi;
// A tag, with each value read as a browser reads it. A value in quotes is read
// whole, so that a `>` inside one does not end the tag, and the quotes count only
// right after the `=`. A value with none runs to white space or `>`, and a quote
// inside it is part of it: `alt=it's` neither opens a quoted run nor ends the tag.
const TAG = /<([a-zA-Z][^\s/>]*)((?:=\s*(?:"[^"]*"|'[^']*'|[^\s>]*)|[^>])*)/g;
const ATTRIBUTE = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
const OUTSIDE = /^\s*(?:https?:|\/\/)/i;

/**
 * What a design page may not hold, found in its text: a page is one static file
 * that runs nothing and loads nothing from another place.
 */
export function designProblems(html: string, file: string): string[] {
  const problems: string[] = [];
  if (!/^\s*<!doctype html>/i.test(html)) {
    problems.push(`${file} does not start with <!doctype html>`);
  }
  if (!/<title[\s>]/i.test(html)) problems.push(`${file} has no <title>`);

  const elements = new Set(
    [...html.matchAll(FORBIDDEN_ELEMENT)].map((match) => match[1]!.toLowerCase()),
  );
  for (const element of elements) {
    problems.push(`${file} holds a <${element}>, and a design page holds none`);
  }
  if (/javascript:/i.test(html)) {
    problems.push(`${file} holds a javascript: address, and a design page runs no script`);
  }

  const handlers = new Set<string>();
  const loaded = new Set<string>();
  let refresh = false;
  for (const [, name, inside] of html.matchAll(TAG)) {
    const tag = name!.toLowerCase();
    for (const [, written, double, single, bare] of inside!.matchAll(ATTRIBUTE)) {
      const attribute = written!.toLowerCase();
      const value = double ?? single ?? bare ?? '';
      if (/^on[a-z]+$/.test(attribute)) handlers.add(attribute);
      if (
        tag === 'meta' &&
        attribute === 'http-equiv' &&
        value.trim().toLowerCase() === 'refresh'
      ) {
        refresh = true;
      }
      const loads = attribute === 'src' || (tag === 'link' && attribute === 'href');
      if (loads && OUTSIDE.test(value)) loaded.add(value.trim());
    }
  }
  for (const handler of handlers) {
    problems.push(`${file} holds the attribute ${handler}, and a design page runs no script`);
  }
  if (refresh) {
    problems.push(
      `${file} holds a <meta http-equiv="refresh">, and a design page stays where it is`,
    );
  }
  for (const address of loaded) {
    problems.push(`${file} loads ${address}, and a design page loads nothing from another place`);
  }
  return problems;
}

/**
 * The item has a Design section for the line code writes, and its page may be
 * shown. An item with no screen passes `undefined` for the page.
 */
export function designGate(item: ItemDoc, page: GateFile | undefined): string[] {
  const problems: string[] = [];
  if (sectionOf(item, 'Design') === undefined) problems.push(`${item.file} ${NO_DESIGN_SECTION}`);
  if (page === undefined) return problems;

  if (!isFile(page.path)) {
    return [
      ...problems,
      `${page.file} does not exist: write the page there, or record the design with --none "<reason>" when the item has no screen`,
    ];
  }
  const { size } = statSync(page.path);
  if (size > DESIGN_LIMIT) {
    // A page that large is not read: one problem says all there is to say.
    const limit = DESIGN_LIMIT / 1024;
    return [
      ...problems,
      `${page.file} is ${Math.ceil(size / 1024)} KB, and a design page is at most ${limit} KB`,
    ];
  }
  return [...problems, ...designProblems(readFileSync(page.path, 'utf8'), page.file)];
}

// ------------------------------------------------------------------------ validate

/**
 * There is a page to show: the design is recorded and is not `none`. The page is
 * held to the design gate again, since what is stamped is the page as it is now.
 */
export function validateGate(item: ItemDoc, state: ItemState, page: GateFile): string[] {
  const { design } = state.steps;
  if (design === undefined) {
    return [
      `${page.file} is not recorded as the design: record it with msg done ${state.item} design`,
    ];
  }
  if (design.none !== undefined) {
    return [
      `${page.file} is not the design of item ${state.item}: its design is none, so there is no page to validate`,
    ];
  }
  return designGate(item, page);
}

// ------------------------------------------------------------------------ item

/** The rules a project's standards docs define, and the numbers of its items. */
export function knownTo(cfg: Config): Known {
  const rules = new Set<string>();
  // `areas` is what a manifest held before the four standards docs. It is still read.
  for (const { block, value } of cfg.manifestPaths) {
    if (block !== 'standards' && block !== 'areas') continue;
    const path = join(cfg.root, value);
    if (!isFile(path)) continue;
    for (const id of ruleIds(readText(path))) rules.add(id);
  }
  return { rules, items: new Set(listItems(cfg).map((item) => item.number)) };
}

/** One problem for each rule a document cites and no standards doc defines. */
export function undefinedRules(file: string, text: string, known: Known): string[] {
  return citedIds(text)
    .filter((id) => !known.rules.has(id))
    .map((id) => `${file} cites ${id}, which no standards doc defines`);
}

/** The idea gate, and: the item names the rules it follows and the work, and points at what exists. */
export function itemGate(item: ItemDoc, known: Known): string[] {
  const { file } = item;
  const problems = ideaGate(item);

  const rules = hasText(item, 'Rules');
  if (!rules) problems.push(`${file} has no text under ## Rules`);
  if (!hasText(item, 'Work')) problems.push(`${file} has no text under ## Work`);

  problems.push(...undefinedRules(file, item.text, known));
  if (rules && known.rules.size > 0 && citedIds(sectionOf(item, 'Rules')!.text).length === 0) {
    problems.push(`${file} names no rule under ## Rules: cite the ones it follows by id, as A-12`);
  }

  for (const dep of item.deps) {
    if (!/^\d+$/.test(dep)) problems.push(`${file} depends on ${dep}, which is no item number`);
    else if (Number(dep) === Number(item.number)) problems.push(`${file} depends on itself`);
    else if (!known.items.has(dep.padStart(2, '0'))) {
      problems.push(`${file} depends on ${dep}, and there is no item ${dep}`);
    }
  }
  return problems;
}

// ------------------------------------------------------------------------ tasks

/** The item gate, and: each task has the shape of a task, and every requirement is proved. */
export function tasksGate(item: ItemDoc, known: Known, folder: TaskFolder): string[] {
  const problems = itemGate(item, known);
  const { tasks } = folder;
  if (tasks.length === 0) {
    return [
      ...problems,
      `${folder.file} holds no task: add one with msg task new ${item.number} "<title>"`,
    ];
  }

  const numbers = new Map<string, TaskDoc>();
  for (const task of tasks) {
    const other = numbers.get(task.number);
    if (other === undefined) numbers.set(task.number, task);
    else problems.push(`${task.file} has the number ${task.number}, and so has ${other.file}`);
  }

  for (const task of tasks) problems.push(...taskProblems(item, folder, task));
  problems.push(...cycles(tasks, numbers));

  const proved = new Set(tasks.flatMap((task) => task.criteria.flatMap((one) => one.requirements)));
  for (const requirement of item.requirements) {
    if (!proved.has(requirement.id)) {
      problems.push(`${item.file}: no criterion of a task proves ${requirement.id}`);
    }
  }
  return problems;
}

/** What is wrong with one task of a folder, read on its own. `msg build` asks before it starts one. */
export function taskProblems(item: ItemDoc, folder: TaskFolder, task: TaskDoc): string[] {
  const numbers = new Set(folder.tasks.map(({ number }) => number));
  const requirements = new Set(item.requirements.map((requirement) => requirement.id));
  return [
    ...headerProblems(task, numbers),
    ...shapeProblems(task),
    ...criteriaProblems(task, requirements, folder.planning),
  ];
}

function headerProblems(task: TaskDoc, numbers: ReadonlySet<string>): string[] {
  const { file } = task;
  const problems: string[] = [];
  const named = /^\d+/.exec(basename(task.path))?.[0];
  if (named !== undefined && Number(named) !== Number(task.number)) {
    problems.push(`${file} is titled ${task.number}, and its file name starts with ${named}`);
  }
  if (!(TIERS as readonly string[]).includes(task.tier)) {
    problems.push(`${file} has the tier ${task.tier}: a tier is ${TIERS.join(', ')}`);
  }
  if (!(TASK_KINDS as readonly string[]).includes(task.kind)) {
    problems.push(`${file} has the kind ${task.kind}: a kind is ${TASK_KINDS.join(', ')}`);
  }
  for (const dep of task.deps) {
    if (/^\d+$/.test(dep) && Number(dep) === Number(task.number)) {
      problems.push(`${file} depends on itself`);
    } else if (!/^\d+$/.test(dep) || !numbers.has(dep.padStart(2, '0'))) {
      problems.push(`${file} depends on ${dep}, which is no task of its folder`);
    }
  }
  return problems;
}

function shapeProblems(task: TaskDoc): string[] {
  const { file } = task;
  const problems: string[] = [];
  const titles = task.sections.map((section) => section.title);
  if (titles.join('\n') !== TASK_SECTIONS.join('\n')) {
    problems.push(
      `${file} holds the sections ${titles.join(', ') || 'none'}: a task holds ${TASK_SECTIONS.join(', ')}, in that order, and no other`,
    );
  }
  for (const title of ['Context', 'References']) {
    if (sectionOf(task, title) !== undefined && !hasText(task, title)) {
      problems.push(`${file} has no text under ## ${title}`);
    }
  }
  // The engine counts every checkbox of a task, so one that is no criterion would never be ticked.
  for (const line of task.strayBoxes) {
    problems.push(
      `${file} line ${line} is a checkbox outside ## Acceptance criteria: in a task only a criterion is a checkbox`,
    );
  }
  return problems;
}

function criteriaProblems(
  task: TaskDoc,
  requirements: ReadonlySet<string>,
  planning: boolean,
): string[] {
  const { file } = task;
  if (sectionOf(task, 'Acceptance criteria') !== undefined && task.criteria.length === 0) {
    return [`${file} has no criterion: write each as a checkbox under ## Acceptance criteria`];
  }
  const problems: string[] = [];
  // What broke once is kept from breaking again by the test that would have caught it.
  if (task.kind === 'fix' && task.criteria.every((criterion) => criterion.read)) {
    problems.push(
      `${file} is a fix and has no criterion a test proves: write one with no (read), for what was wrong`,
    );
  }
  for (const criterion of task.criteria) {
    const where = `${file} line ${criterion.line}`;
    if (planning && criterion.ticked) {
      problems.push(`${where} is ticked, and what it says is not built yet`);
    }
    // A fix may have a criterion that proves no requirement: it repairs what was built.
    if (criterion.requirements.length === 0 && task.kind !== 'fix') {
      problems.push(
        `${where} names no requirement: a criterion starts with the ones it proves, as (FR1)`,
      );
    }
    for (const id of criterion.requirements) {
      if (!requirements.has(id)) problems.push(`${where} names ${id}, which is no requirement`);
    }
  }
  return problems;
}

/** One problem for each circle of tasks that depend on each other. */
function cycles(tasks: readonly TaskDoc[], numbers: ReadonlyMap<string, TaskDoc>): string[] {
  const depsOf = (task: TaskDoc) =>
    task.deps
      .map((dep) => dep.padStart(2, '0'))
      // A task that depends on itself is reported as that.
      .filter((dep) => dep !== task.number && numbers.has(dep));
  const problems: string[] = [];
  const reported = new Set<string>();

  /** The way from `number` back to `start`, when there is one. */
  const wayBack = (start: string, number: string, seen: Set<string>): string[] | undefined => {
    for (const dep of depsOf(numbers.get(number)!)) {
      if (dep === start) return [number];
      if (seen.has(dep)) continue;
      seen.add(dep);
      const way = wayBack(start, dep, seen);
      if (way !== undefined) return [number, ...way];
    }
    return undefined;
  };

  for (const task of tasks) {
    if (reported.has(task.number) || numbers.get(task.number) !== task) continue;
    const circle = wayBack(task.number, task.number, new Set([task.number]));
    if (circle === undefined) continue;
    for (const number of circle) reported.add(number);
    problems.push(
      `${task.file} depends on itself through other tasks: ${[...circle, task.number].join(' → ')}`,
    );
  }
  return problems;
}

// ------------------------------------------------------------------------ problem

/** The document of a hotfix says what is broken, why, and what repairs it, and its task may be built. */
export function hotfixGate(item: ItemDoc, folder: TaskFolder): string[] {
  const problems = ['Problem', 'Cause', 'Fix']
    .filter((title) => !hasText(item, title))
    .map((title) => `${item.file} has no text under ## ${title}`);
  if (folder.tasks.length === 0) problems.push(`${folder.file} holds no task`);
  for (const task of folder.tasks) {
    if (task.kind !== 'fix') {
      problems.push(`${task.file} has the kind ${task.kind}: the task of a hotfix is a fix`);
    }
    problems.push(...taskProblems(item, folder, task));
  }
  return problems;
}

// ------------------------------------------------------------------------ review

/** The tasks gate again: a review may have changed the tasks. */
export function reviewGate(item: ItemDoc, known: Known, folder: TaskFolder): string[] {
  return tasksGate(item, known, folder);
}
