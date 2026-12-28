// An improve run: one pass over the documents of a project. Its file is all there is
// to it: what was found, what of it is settled, and whether the run is closed.

import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { checkboxState, readText, splitLines } from '../../templates/scripts/roadmap-sync.mjs';
import type { Config } from './item';
import { render } from './standards';
import { readProjectTemplate } from './templates';

/** Where a run is written, in the project folder. The next run replaces it. */
export const IMPROVE_FILE = 'docs/improve.md';

/** What a finding can be. It is the word its line starts with. */
const KINDS = ['duplicate', 'contradiction', 'stale', 'unclear', 'code disagrees', 'migrate'];

export interface ImproveFinding {
  /** Its line, counted from 1. */
  readonly line: number;
  /** What it says, with the lines that go on below it. */
  readonly text: string;
  readonly ticked: boolean;
  /** Neither ticked nor left with a reason. */
  readonly open: boolean;
}

export interface ImproveRun {
  readonly path: string;
  /** What a message calls the file. */
  readonly file: string;
  /** The day it was started. Undefined when the file is none that msg wrote. */
  readonly started?: string;
  readonly closed: boolean;
  readonly findings: readonly ImproveFinding[];
  /** The lines that were meant as a finding and are none, so that nothing counts them. */
  readonly strays: readonly number[];
}

const HEADER = /^\*\*Started:\*\* *([^\s·]+).*$/m;
const CLOSED = /\*\*Closed:\*\*/;
const LEFT = /\(left:\s*[^\s)]/;
// What was meant as a finding, on a line the engine reads no box in. The word of a kind
// tells it anywhere. Under Findings a list item at the start of its line does too, and so
// does a box behind another mark or none. An indented item is a note of the finding above.
const NAMED = new RegExp(
  `^\\s*(?:[-*+]|\\d+[.)])\\s+(?:\\[.?\\]\\s*)?(?:${KINDS.join('|')}):`,
  'i',
);
const LISTED = /^(?:[-*+]|\d+[.)])\s|^[\s>]*(?:[-*+]|\d+[.)])?\s*\[[ x]*\]/i;

/** The file of a project's last run, as it is now. Undefined when there is none. */
export function readRun(cfg: Config): ImproveRun | undefined {
  const path = join(cfg.root, IMPROVE_FILE);
  if (!existsSync(path)) return undefined;

  const text = readText(path);
  const header = HEADER.exec(text);
  const lines = splitLines(text);
  const heading = lines.indexOf('## Findings');
  const strays: number[] = [];
  const findings: ImproveFinding[] = [];
  lines.forEach((written, index) => {
    const box = checkboxState(written);
    if (box === null) {
      if (NAMED.test(written) || (index > heading && LISTED.test(written))) strays.push(index + 1);
      return;
    }
    // A long finding goes on over the lines below it, up to a blank one or the next box.
    const below = lines.slice(index + 1);
    const end = below.findIndex((line) => line.trim() === '' || checkboxState(line) !== null);
    const said = [written, ...below.slice(0, end === -1 ? undefined : end)]
      .map((line) => line.trim())
      .join(' ')
      .replace(/^-\s+\[.\]\s*/, '');
    const ticked = box === 'x';
    findings.push({ line: index + 1, text: said, ticked, open: !ticked && !LEFT.test(said) });
  });
  return {
    path,
    file: cfg.rel(path),
    started: header?.[1],
    closed: CLOSED.test(header?.[0] ?? ''),
    findings,
    strays,
  };
}

/** The run that is open in a project, when one is. */
export function openRun(cfg: Config): ImproveRun | undefined {
  const run = readRun(cfg);
  return run?.started === undefined || run.closed ? undefined : run;
}

export function newRunDoc(date: string): string {
  return render(readProjectTemplate('improve.md'), new Set(), { date });
}

/** The text of a run's file with the day it was closed on its header line. */
export function closedOn(text: string, date: string): string {
  return text.replace(HEADER, (line) => `${line.trimEnd()} · **Closed:** ${date}`);
}

/** How far a run is: `3 of 7 findings open`. */
export function runProgress({ findings }: ImproveRun): string {
  if (findings.length === 0) return 'no finding yet';
  const open = findings.filter((finding) => finding.open).length;
  return `${open} of ${findings.length} finding${findings.length === 1 ? '' : 's'} open`;
}

/** The skill that goes on with a run. Only the person starts it. */
export const IMPROVE_SKILL = '/msg:improve';

/** The open run of a project as the line that lists it, or no line. */
export function improveLines(cfg: Config): string[] {
  const run = openRun(cfg);
  return run === undefined ? [] : [['improve', runProgress(run), IMPROVE_SKILL].join('  ·  ')];
}
