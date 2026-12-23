import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { normalise, type Outcome } from './classify';
import { markersFor, type ScaffoldEntry } from './description';
import { hashText, type Fingerprint, type PartFingerprint } from './released';

export interface StripResult {
  readonly outcome: Outcome;
  /** What the file should hold afterwards. Unchanged for anything but `strip`. */
  readonly content: string;
}

/**
 * The inverse of `createOrAppend`. Project instructions and `Makefile` are appended to
 * files the project already owns, so this is the one place removal edits rather
 * than deletes — and the block's extent is exactly its marker pair, never a
 * guess. A missing marker means the user edited our block into something we
 * cannot measure, which is how a Makefile loses a target.
 */
export function stripBlock(
  content: string,
  block: string,
  markers: readonly [string, string],
): StripResult {
  const [START, END] = markers;
  const unchanged = { outcome: 'kept-modified' as const, content };

  const startIdx = content.indexOf(START);
  if (startIdx === -1) return unchanged;

  // Searching from the start marker means an end marker that only appears
  // before it reads as missing, which is what it is.
  const endIdx = content.indexOf(END, startIdx + START.length);
  if (endIdx === -1) return unchanged;

  let from = content.lastIndexOf('\n', startIdx) + 1;
  const lineEnd = content.indexOf('\n', endIdx + END.length);
  const to = lineEnd === -1 ? content.length : lineEnd + 1;

  if (trimEndNewlines(content.slice(from, to)) !== trimEndNewlines(leading(block).body)) {
    // Intact markers, different text between them: the user edited inside our
    // block, so the whole file is theirs.
    return unchanged;
  }

  // The template's own leading newlines are part of the block — without taking
  // them back, undoing an append leaves the blank line it introduced behind.
  for (let n = leading(block).newlines; n > 0 && from > 0 && content[from - 1] === '\n'; n -= 1) {
    from -= 1;
  }

  const remaining = content.slice(0, from) + content.slice(to);
  if (remaining.trim() === '') return { outcome: 'remove', content: '' };
  return { outcome: 'strip', content: remaining };
}

/** Classify an appended-block entry against the file on disk. */
export function classifyBlock(
  root: string,
  entry: Extract<ScaffoldEntry, { kind: 'appended' }>,
): StripResult {
  const path = join(root, entry.path);
  if (!existsSync(path)) return { outcome: 'absent', content: '' };

  const content = readFileSync(path, 'utf8');
  // Only `strip` writes, and only it needs the computed content back.
  const result = stripBlock(normalise(content), entry.candidates[0], markersFor(entry.path));
  return result.outcome === 'strip' ? result : { outcome: result.outcome, content };
}

export type SectionResult =
  | { readonly state: 'updated'; readonly content: string }
  | { readonly state: 'current' | 'edited' | 'absent' };

/**
 * Bring msg's section of a file to the text of `current`, when the section is an
 * unedited released version. `released` has to hold the version of `current` too:
 * it tells which part of that text is the list of areas.
 */
export function replaceSection(
  content: string,
  markers: readonly [string, string],
  current: string,
  released: readonly Fingerprint[],
): SectionResult {
  const from = content.indexOf(markers[0]);
  if (from === -1) return { state: 'absent' };

  const section = sectionAt(content, from, markers);
  const ours = section && splitSection(section, released);
  const currentSection = sectionAt(current, current.indexOf(markers[0]), markers);
  const target = currentSection && splitSection(currentSection, released);
  if (!section || !ours || !target) return { state: 'edited' };

  if (normalise(ours.before) === target.before && normalise(ours.after) === target.after) {
    return { state: 'current' };
  }
  const lineEnding = /\r\n?|\n/.exec(section)?.[0] ?? '\n';
  const render = (text: string): string => text.replaceAll('\n', lineEnding);
  return {
    state: 'updated',
    content:
      content.slice(0, from) +
      render(target.before) +
      ours.between +
      render(target.after) +
      content.slice(from + section.length),
  };
}

/** The text from the start marker at `from` to the next end marker, both included. */
function sectionAt(
  content: string,
  from: number,
  [START, END]: readonly [string, string],
): string | null {
  const to = content.indexOf(END, from + START.length);
  return to === -1 ? null : content.slice(from, to + END.length);
}

interface SectionParts {
  readonly before: string;
  /** The project's areas and what its owner wrote after them. */
  readonly between: string;
  readonly after: string;
}

/** The parts of a section that is a released version, or null when it is none. */
function splitSection(section: string, released: readonly Fingerprint[]): SectionParts | null {
  // Lengths are recorded over normalised text, where a CRLF is one character.
  const chars = section.match(/\r\n|[^]/g) ?? [];
  const matches = (text: string, part: PartFingerprint): boolean => hashText(text) === part.sha256;

  const candidates = released.flatMap((version): SectionParts[] => {
    if (typeof version === 'string') {
      return hashText(section) === version ? [{ before: section, between: '', after: '' }] : [];
    }
    const afterStart = chars.length - version.after.length;
    if (afterStart < version.before.length) return [];
    const before = chars.slice(0, version.before.length).join('');
    const after = chars.slice(afterStart).join('');
    if (!matches(before, version.before) || !matches(after, version.after)) return [];
    return [{ before, between: chars.slice(version.before.length, afterStart).join(''), after }];
  });

  // One version's part can end with the whole part of another. The longer match
  // is the right one: the shorter would take msg's own text for the owner's.
  return candidates.sort((a, b) => a.between.length - b.between.length)[0] ?? null;
}

function leading(block: string): { newlines: number; body: string } {
  const match = /^\n*/.exec(block)![0];
  return { newlines: match.length, body: block.slice(match.length) };
}

function trimEndNewlines(text: string): string {
  return text.replace(/\n+$/, '');
}
