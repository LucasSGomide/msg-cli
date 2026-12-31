// What a roadmap item and a task are on disk: where each is, what its document
// holds, and the numbers and names msg hands out for new ones.

import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative } from 'node:path';

// The engine's readers, not second ones: the CLI and the engine must never
// disagree about what a header or a checkbox says.
import {
  checkboxState,
  DASH,
  loadConfig,
  loadRoadmap,
  parseDeps,
  parseHeader,
  splitLines,
} from '../../templates/scripts/roadmap-sync.mjs';
import { dayOf } from './clock';
import { Refusal } from './git';
import { render } from './standards';
import { DEFAULT_KIND, readState, type DesignRecord, type ValidateRecord } from './state';
import { readProjectTemplate } from './templates';
import { DEFAULT_TIER } from './tiers';

/** Where a project keeps its planning folders, as the engine reads it from `project.yml`. */
export type Config = ReturnType<typeof loadConfig>;

export const ITEM_DOC = 'README.md';
export const DESIGN_FILE = 'design.html';

/** What a task is. A task whose header names none is `code`. */
export const TASK_KINDS = ['code', 'docs', 'fix'] as const;
export type TaskKind = (typeof TASK_KINDS)[number];
export const DEFAULT_TASK_KIND: TaskKind = 'code';

/** The sections of a task, in the order a task holds them. */
export const TASK_SECTIONS = ['Context', 'Acceptance criteria', 'References'] as const;

// ------------------------------------------------------------------------ sections

/** One `## ` section of a document. */
export interface Section {
  readonly title: string;
  /** The line its heading is on, counted from 1. */
  readonly line: number;
  /** The lines below the heading, as written. */
  readonly lines: readonly string[];
  /** Those lines as one text, without the blank lines around it. */
  readonly text: string;
}

// One space after the `##`, as the engine looks for a heading.
const HEADING = /^## (\S.*?)\s*$/;
const FENCE = /^\s*(```|~~~)/;

/** The `## ` sections of a text, in order. A heading inside a code block is not one. */
export function sectionsOf(text: string): Section[] {
  const sections: { title: string; line: number; lines: string[] }[] = [];
  let fenced = false;
  splitLines(text).forEach((line, index) => {
    if (FENCE.test(line)) fenced = !fenced;
    const title = fenced ? undefined : HEADING.exec(line)?.[1];
    if (title !== undefined) sections.push({ title, line: index + 1, lines: [] });
    else sections.at(-1)?.lines.push(line);
  });
  return sections.map((section) => ({ ...section, text: section.lines.join('\n').trim() }));
}

/** The first section of a document with that title. */
export function sectionOf(
  doc: { readonly sections: readonly Section[] },
  title: string,
): Section | undefined {
  return doc.sections.find((section) => section.title === title);
}

// ------------------------------------------------------------------------ an item

export interface UserNeed {
  /** Local to the item: `UN1`. */
  readonly id: string;
  readonly line: number;
}

export interface Requirement {
  /** Local to the item: `FR1`. */
  readonly id: string;
  /** The user needs it names, as written. */
  readonly needs: readonly string[];
  readonly line: number;
}

/** The sections of an item where every list item has an id. */
const STRICT_SECTIONS = ['User needs', 'Requirements'] as const;

/** A list item under User needs or Requirements that is neither. */
export interface Stray {
  readonly section: (typeof STRICT_SECTIONS)[number];
  readonly line: number;
}

export interface ItemDoc {
  readonly path: string;
  /** What a problem calls the file. */
  readonly file: string;
  /** As its title writes it, two digits at least: `03`. */
  readonly number: string;
  readonly title: string;
  /** As the header writes it, `feature` when it names none. */
  readonly kind: string;
  readonly deps: readonly string[];
  readonly status: string;
  readonly text: string;
  readonly sections: readonly Section[];
  readonly needs: readonly UserNeed[];
  readonly requirements: readonly Requirement[];
  readonly strays: readonly Stray[];
}

const NEED = /^- \*\*(UN\d+)\*\*(?=\s|$)/;
const REQUIREMENT = /^- \*\*(FR\d+)\*\*(?:\s+\(\s*(UN\d+(?:\s*,\s*UN\d+)*)\s*\))?(?=\s|$)/;
// Any list item that starts its line, and an indented one that opens with an id:
// neither is read as a user need or a requirement, so neither may pass for one.
// An indented item with no id is a note below the one above it.
const LIST_ITEM = /^(?:[-*+]|\d+[.)])\s|^\s+(?:[-*+]|\d+[.)])\s+\*\*(?:UN|FR)\d/;

/**
 * Reads an item's document. `file` is what a problem calls it, its path when left
 * out. A first line or a header the engine cannot read throws the engine's `DocError`.
 */
export function readItem(path: string, file: string = path): ItemDoc {
  const { number, title, fields, text } = parseHeader(path, basename(dirname(path)));
  const sections = sectionsOf(text);
  const needs: UserNeed[] = [];
  const requirements: Requirement[] = [];
  const strays: Stray[] = [];

  for (const { title: heading, line: at, lines } of sections) {
    const section = STRICT_SECTIONS.find((strict) => strict === heading);
    if (section === undefined) continue;
    lines.forEach((written, index) => {
      const line = at + index + 1;
      const need = section === 'User needs' ? NEED.exec(written) : null;
      const requirement = section === 'Requirements' ? REQUIREMENT.exec(written) : null;
      if (need) needs.push({ id: need[1]!, line });
      else if (requirement) {
        requirements.push({ id: requirement[1]!, needs: ids(requirement[2]), line });
      } else if (LIST_ITEM.test(written)) strays.push({ section, line });
    });
  }

  return {
    path,
    file,
    number: pad(number),
    title,
    kind: fields.get('Kind')?.trim() || DEFAULT_KIND,
    deps: parseDeps(fields.get('Depends on') ?? ''),
    status: (fields.get('Status') ?? '').trim(),
    text,
    sections,
    needs,
    requirements,
    strays,
  };
}

/** `UN1, UN3` as a list. */
function ids(list: string | undefined): string[] {
  return (list ?? '').split(',').flatMap((id) => (id.trim() === '' ? [] : [id.trim()]));
}

const DESIGN_LINE = /^\*\*Design:\*\*/;

/**
 * The `**Design:**` line of an item, as its state has it: the page or the reason
 * for none, the artifact when there is one, and who validated the page and when.
 */
export function designLine(design: DesignRecord, validate?: ValidateRecord): string {
  if (design.none !== undefined) return `**Design:** none. ${design.none}`;
  const parts = [`**Design:** [${design.file}](${design.file})`];
  if (design.artifact !== undefined) parts.push(`**Artifact:** ${design.artifact}`);
  if (validate !== undefined) {
    parts.push(`**Validated:** ${dayOf(validate.done)} by ${validate.by}`);
  }
  return parts.join(' · ');
}

/**
 * The text with `line` as the `**Design:**` line of its Design section: in place
 * of the one that is there, else as the section's first line. Undefined when the
 * text has no Design section.
 */
export function setDesignLine(text: string, line: string): string | undefined {
  const section = sectionsOf(text).find(({ title }) => title === 'Design');
  if (section === undefined) return undefined;

  const lines = text.split('\n');
  const body = section.lines;
  const at = body.findIndex((written) => DESIGN_LINE.test(written));
  if (at !== -1) {
    lines[section.line + at] = line;
    return lines.join('\n');
  }

  const blank = body.findIndex((written) => written.trim() !== '');
  const rest = blank === -1 ? [] : body.slice(blank);
  // An empty section that another follows keeps one blank line before that heading.
  const last = section.line + body.length === splitLines(text).length;
  const below = rest.length > 0 ? ['', ...rest] : last ? [] : [''];
  lines.splice(section.line, body.length, '', line, ...below);
  return lines.join('\n');
}

// The line alone, or with text after its colon. Without a colon, `After the build`
// opens a sentence like any other.
const AFTER_THE_BUILD =
  /^(?:#{3,6}\s+)?(?:\*\*)?After the build(?:\*\*)?(?:\s*|:(?:\*\*)?\s*(.*))$/i;
const BULLET = /^\s*(?:[-*+]|\d+[.)])\s+/;

/**
 * What an item leaves for a person once it is built: what ends its Work section,
 * from the line `After the build:` to the next heading. Each item of a list is one
 * thing, and so is each paragraph. None when the item names nothing.
 */
export function afterTheBuild(doc: ItemDoc): string[] {
  const lines = sectionOf(doc, 'Work')?.lines ?? [];
  const at = lines.findIndex((line) => AFTER_THE_BUILD.test(line.trim()));
  if (at === -1) return [];

  const left: string[] = [];
  /** Whether the line above belongs to the last thing, so that this one may go on with it. */
  let open = false;
  for (const line of [AFTER_THE_BUILD.exec(lines[at]!.trim())![1] ?? '', ...lines.slice(at + 1)]) {
    if (/^#{3,6}\s/.test(line)) break;
    const text = line.trim();
    // A line that is indented below a bullet belongs to it, also after a blank line.
    if (text === '') open = false;
    else if (BULLET.test(line)) left.push(line.replace(BULLET, '').trim());
    else if (left.length > 0 && (open || /^\s/.test(line))) left.push(`${left.pop()} ${text}`);
    else left.push(text);
    open = text !== '';
  }
  return left;
}

// ------------------------------------------------------------------------ a task

export interface Criterion {
  readonly line: number;
  readonly ticked: boolean;
  /** The requirements it starts with: `(FR1, FR3)`. */
  readonly requirements: readonly string[];
  /** Checked by reading the change, where every other one is proved by a test. */
  readonly read: boolean;
}

export interface TaskDoc {
  readonly path: string;
  /** What a problem calls the file. */
  readonly file: string;
  /** As its title writes it, two digits at least: `02`. */
  readonly number: string;
  readonly title: string;
  /** As the header writes it, `standard` when it names none. */
  readonly tier: string;
  /** As the header writes it, `code` when it names none. */
  readonly kind: string;
  readonly deps: readonly string[];
  readonly text: string;
  readonly sections: readonly Section[];
  readonly criteria: readonly Criterion[];
  /** The lines of the checkboxes that are not under Acceptance criteria. */
  readonly strayBoxes: readonly number[];
}

const BOX = /^\s*-\s+\[[ xX]\]\s*/;
const PROVES = /^\(\s*(FR\d+(?:\s*,\s*FR\d+)*)\s*\)\s*/;
const READ = /^\(read\)/i;

/** Reads a task file. `file` is what a problem calls it, its path when left out. */
export function readTask(path: string, file: string = path): TaskDoc {
  const { number, title, fields, text } = parseHeader(path);
  const sections = sectionsOf(text);
  const criteria: Criterion[] = [];

  const section = sections.find(({ title }) => title === 'Acceptance criteria');
  /** Whether a line of the file, counted from 1, is under that heading. */
  const isUnderIt = (line: number) =>
    section !== undefined && line > section.line && line <= section.line + section.lines.length;
  const strayBoxes = splitLines(text).flatMap((written, index) =>
    checkboxState(written) !== null && !isUnderIt(index + 1) ? [index + 1] : [],
  );
  section?.lines.forEach((written, index) => {
    const state = checkboxState(written);
    if (state === null) return;
    const said = written.replace(BOX, '');
    const proves = PROVES.exec(said);
    criteria.push({
      line: section.line + index + 1,
      ticked: state === 'x',
      requirements: ids(proves?.[1]),
      read: READ.test(said.slice(proves?.[0].length ?? 0)),
    });
  });

  return {
    path,
    file,
    number: pad(number),
    title,
    tier: fields.get('Tier')?.trim() || DEFAULT_TIER,
    kind: fields.get('Kind')?.trim() || DEFAULT_TASK_KIND,
    deps: parseDeps(fields.get('Depends on') ?? ''),
    text,
    sections,
    criteria,
    strayBoxes,
  };
}

/**
 * The tasks of one folder, by file name. `rel` turns a path into what a problem
 * calls the file: pass the `rel` of the project's config.
 */
export function readTasks(
  folder: string,
  rel: (path: string) => string = (path) => path,
): TaskDoc[] {
  if (!statSync(folder, { throwIfNoEntry: false })?.isDirectory()) return [];
  // The files the engine takes as tasks: a name that starts with a digit and ends in `.md`.
  return readdirSync(folder)
    .filter((name) => /^[0-9].*\.md$/.test(name))
    .sort()
    .map((name) => readTask(join(folder, name), rel(join(folder, name))));
}

// ------------------------------------------------------------------------ where items are

/** Where a roadmap item is. Every path is absolute. */
export interface ItemRef {
  /** As its folder writes it, two digits at least: `03`. */
  readonly number: string;
  /** The name of its folder, and of its task folder: `03-share-a-list-by-link`. */
  readonly slug: string;
  readonly folder: string;
  /** Its document, the `README.md` of its folder. */
  readonly doc: string;
  /** Its task folder, which is there only once it has a task. */
  readonly tasks: string;
}

/** The items of a project, by number: each numbered folder of the roadmap that holds a document. */
export function listItems(cfg: Config): ItemRef[] {
  return numbered(cfg.roadmap)
    .filter(({ name }) => existsSync(join(cfg.roadmap, name, ITEM_DOC)))
    .sort((a, b) => a.number - b.number)
    .map(({ name, number }) => ({
      number: pad(number),
      slug: name,
      folder: join(cfg.roadmap, name),
      doc: join(cfg.roadmap, name, ITEM_DOC),
      tasks: join(cfg.tasks, name),
    }));
}

/** The item with that number, written with or without its zero. None is a refusal. */
export function findItem(cfg: Config, number: string): ItemRef {
  const wanted = pad(Number(number));
  const item = listItems(cfg).find((ref) => ref.number === wanted);
  if (item === undefined) {
    throw new Refusal(
      `error: there is no item ${wanted} in ${cfg.rel(cfg.roadmap)}/ — its README.md lists every item`,
    );
  }
  return item;
}

/**
 * Reads the document of an item of the project, named as the project names it. A
 * title that carries another number than the item's folder is a refusal: the
 * engine goes by the title and msg by the folder, and they must mean one item.
 */
export function readItemOf(cfg: Config, item: ItemRef): ItemDoc {
  const doc = readItem(item.doc, cfg.rel(item.doc));
  if (doc.number !== item.number) {
    throw new Refusal(
      `error: ${doc.file} is titled ${doc.number} and its folder is numbered ${item.number} — give the title the number of the folder`,
    );
  }
  return doc;
}

// ------------------------------------------------------------------------ numbers and names

/** Two digits, more when the number needs them. */
export function pad(number: number): string {
  return String(number).padStart(2, '0');
}

/** The entries of a folder whose name starts with a number and a dash, with that number. */
function numbered(folder: string): { name: string; number: number }[] {
  if (!statSync(folder, { throwIfNoEntry: false })?.isDirectory()) return [];
  return readdirSync(folder)
    .sort()
    .flatMap((name) => {
      const digits = /^(\d+)-/.exec(name)?.[1];
      return digits === undefined ? [] : [{ name, number: Number(digits) }];
    });
}

const highest = (folder: string) => Math.max(0, ...numbered(folder).map(({ number }) => number));

/**
 * The number a new item takes: one more than the highest any planning folder has
 * used, a task folder included, so that a number is never handed out twice. The
 * engine numbers an item by its title, which a hand may have given another number
 * than its folder has: that one is used too.
 */
export function nextItemNumber(cfg: Config): string {
  const folders = [cfg.roadmap, cfg.tasks, cfg.explorations, cfg.ditched];
  const titled = loadRoadmap(cfg, []).keys();
  return pad(Math.max(...folders.map(highest), ...titled) + 1);
}

/** The number a new exploration takes: they count for themselves, the ditched ideas with them. */
export function nextExplorationNumber(cfg: Config): string {
  return pad(Math.max(highest(cfg.explorations), highest(cfg.ditched)) + 1);
}

/**
 * The number a new task takes in its folder. `built` is the numbers the build of the
 * item knows: one whose file is gone still has its record there, and is not used again.
 */
export function nextTaskNumber(folder: string, built: readonly string[] = []): string {
  return pad(Math.max(highest(folder), ...built.map(Number)) + 1);
}

const SLUG_LENGTH = 50;

/**
 * A title as the name of a folder or a file: lower case, an accented letter as
 * the letter under the accent, every run of other characters one dash, and at
 * most 50 characters, cut at a dash when one is there.
 */
export function slugOf(title: string): string {
  const slug = title
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  if (slug.length <= SLUG_LENGTH || slug[SLUG_LENGTH] === '-') return slug.slice(0, SLUG_LENGTH);
  const dash = slug.lastIndexOf('-', SLUG_LENGTH);
  return slug.slice(0, dash > 0 ? dash : SLUG_LENGTH);
}

// ------------------------------------------------------------------------ new documents

/** Where a new item with that title goes: the next number, and a folder named after the title. */
export function newItemRef(cfg: Config, title: string): ItemRef {
  const number = nextItemNumber(cfg);
  const slug = `${number}-${slugOf(title)}`;
  return {
    number,
    slug,
    folder: join(cfg.roadmap, slug),
    doc: join(cfg.roadmap, slug, ITEM_DOC),
    tasks: join(cfg.tasks, slug),
  };
}

const NO_FLAGS: ReadonlySet<string> = new Set();
const list = (numbers: readonly string[]) => numbers.join(', ') || DASH;

/** The document of an item that was just opened: its title, its header, and eight empty sections. */
export function newItemDoc(item: {
  readonly number: string;
  readonly title: string;
  readonly kind: string;
  readonly deps: readonly string[];
}): string {
  return render(readProjectTemplate('item.md'), NO_FLAGS, {
    number: item.number,
    title: item.title,
    kind: item.kind,
    depends_on: list(item.deps),
  });
}

/** The document of a hotfix that was just opened: its title, its header, and four empty sections. */
export function newHotfixDoc(number: string, title: string): string {
  return render(readProjectTemplate('hotfix.md'), NO_FLAGS, { number, title });
}

/** The document of a new exploration. The question goes in as it was given. */
export function newExplorationDoc(number: string, title: string, question?: string): string {
  const doc = render(readProjectTemplate('exploration.md'), NO_FLAGS, { number, title });
  return question === undefined ? doc : `${doc}${question.replace(/[\r\n]+$/, '')}\n`;
}

/**
 * Adds a task to an item: a file with the next number, its title, its header and
 * three empty sections. The first one also makes the task folder and its table.
 * Returns the path of the file. `itemTitle` is what the folder's README carries.
 */
export function addTask(
  ref: ItemRef,
  itemTitle: string,
  task: {
    readonly title: string;
    readonly tier: string;
    readonly kind: TaskKind;
    readonly deps?: readonly string[];
  },
): string {
  mkdirSync(ref.tasks, { recursive: true });
  const readme = join(ref.tasks, ITEM_DOC);
  if (!existsSync(readme)) writeFileSync(readme, newTaskFolderDoc(ref, itemTitle));

  const built = Object.keys(readState(ref.folder)?.build?.tasks ?? {});
  const number = nextTaskNumber(ref.tasks, built);
  const path = join(ref.tasks, `${number}-${slugOf(task.title)}.md`);
  const text = render(readProjectTemplate('task.md'), NO_FLAGS, {
    number,
    title: task.title,
    tier: task.tier,
    kind: task.kind,
    depends_on: list(task.deps ?? []),
  });
  writeFileSync(path, text);
  return path;
}

/** The `README.md` of an item's task folder: the item it belongs to, and the table the engine fills. */
function newTaskFolderDoc(item: ItemRef, title: string): string {
  return render(readProjectTemplate('tasks-folder-README.md'), NO_FLAGS, {
    number: item.number,
    title,
    item: relative(item.tasks, item.doc).split('\\').join('/'),
  });
}

/** The numbers the task files of a folder carry in their names. */
export function taskNumbers(folder: string): string[] {
  return numbered(folder)
    .filter(({ name }) => name.endsWith('.md'))
    .map(({ number }) => pad(number));
}
