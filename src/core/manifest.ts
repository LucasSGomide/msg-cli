// The engine's parser, not a second one: the CLI and the vendored engine must
// never disagree about what a manifest says.
import { parseSimpleYaml } from '../../templates/scripts/roadmap-sync.mjs';
import { AREAS, AREA_SLUGS, type AreaSlug } from './areas';
import { isHarness, type Harness } from './harness';

export const MANIFEST = 'project.yml';

/** The name to tell a user to `npx`, when the running version is the wrong one. */
export const PACKAGE = '@lucas-gomide/msg-cli';

export const STRUCTURE: ReadonlyArray<readonly [string, string]> = [
  ['roadmap', 'docs/roadmap/'],
  ['tasks', 'docs/tasks/'],
  ['explorations', 'docs/explorations/'],
  ['ditched', 'docs/ditched/'],
];

/**
 * The single append-only log of user needs and functional requirements. Not a
 * rule doc — it's tracked content, so it lives as its own top-level key rather
 * than under `areas`.
 */
export const REQUIREMENTS_FILE = 'docs/requirements.md';

/**
 * The top-level keys a manifest is expected to carry, and the value to heal in
 * when one is absent. Declared once so a key added later heals without new code.
 *
 * `msg_version` is deliberately not here. `readRecordedVersion` treats a missing
 * `msg_version` as a mismatch on purpose — the templates that wrote the
 * workspace are unknown — and healing replaces none of them, so stamping the
 * running version would forge that provenance. `msg update` may write it: a file
 * it kept does not match the running templates, and `uninstall` leaves what does
 * not match.
 *
 * Nothing under `structure:` or `areas:` is healed either: a trimmed manifest
 * may be deliberate, and filling it would turn healing into an opinion about
 * someone's project.
 */
export const EXPECTED_TOP_LEVEL_KEYS: ReadonlyArray<readonly [string, string]> = [
  ['requirementsFile', REQUIREMENTS_FILE],
];

const HEADER = `# Project manifest. The msg-roadmap skills read this and nothing else about
# where things live — which is what makes them portable.
#
# Every entry under \`areas\` points at the doc holding that area's rules. The
# key is also the bold bullet prefix a roadmap item's Key Areas section must
# use, so adding an area here adds it to the planning vocabulary.
#
# \`requirementsFile\` is different: it's a single append-only log of user needs
# and functional requirements, not a rule doc.`;

export function renderManifest(
  areas: readonly AreaSlug[],
  version: string,
  harnesses: readonly Harness[] = ['claude'],
): string {
  const lines = [
    HEADER,
    '',
    `msg_version: ${version}`,
    `harnesses: [${harnesses.join(', ')}]`,
    '',
    'structure:',
  ];
  for (const [key, value] of STRUCTURE) lines.push(`  ${key}: ${value}`);
  lines.push('', 'areas:');
  for (const slug of areas) {
    const area = AREAS[slug];
    lines.push(`  ${area.label}: ${area.doc}`);
  }
  lines.push('', `requirementsFile: ${REQUIREMENTS_FILE}`);
  return `${lines.join('\n')}\n`;
}

/**
 * Read the harness without reserialising the hand-edited manifest. Manifests
 * written before this field existed are Claude projects by definition.
 */
export function readRecordedHarness(manifest: string): Harness {
  const harnesses = readRecordedHarnesses(manifest);
  if (harnesses.length !== 1) {
    throw new Error(`${MANIFEST} records multiple harnesses; use readRecordedHarnesses instead`);
  }
  return harnesses[0]!;
}

/** Read all installed harnesses. The former singular field remains supported. */
export function readRecordedHarnesses(manifest: string): Harness[] {
  const parsed = parse(manifest);
  const plural = parsed.get('harnesses');
  if (plural !== undefined) {
    const values = Array.isArray(plural)
      ? plural
      : typeof plural === 'string'
        ? plural.split(',').map((value) => value.trim())
        : [];
    if (values.length > 0 && values.every((value) => isHarness(value))) {
      return [...new Set(values)] as Harness[];
    }
    throw new Error(
      `${MANIFEST} records unknown harnesses '${String(plural)}'. Known: claude, codex`,
    );
  }
  const value = parsed.get('harness');
  if (value === undefined || value === null || value === '') return ['claude'];
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (isHarness(trimmed)) return [trimmed];
  }
  throw new Error(`${MANIFEST} records unknown harness '${String(value)}'. Known: claude, codex`);
}

/** Update or add only the harness list, leaving all other manifest text intact. */
export function replaceRecordedHarnesses(manifest: string, harnesses: readonly Harness[]): string {
  const line = `harnesses: [${harnesses.join(', ')}]`;
  if (/^harnesses:.*$/m.test(manifest)) return manifest.replace(/^harnesses:.*$/m, line);
  return manifest.replace(/^(msg_version:.*\n)/m, `$1${line}\n`);
}

/**
 * Set `msg_version`, textually. Only the value changes; a manifest without the
 * line gets one before its first top-level key.
 */
export function setRecordedVersion(manifest: string, version: string): string {
  const line = /^msg_version:([ \t]*)((?!#)\S+(?:[ \t]+(?!#)\S+)*)?/m;
  if (line.test(manifest)) {
    return manifest.replace(line, (_match, space: string, value: string | undefined) =>
      value === undefined
        ? `msg_version: ${version}${space}`
        : `msg_version:${space || ' '}${version}`,
    );
  }

  const at = /^[^\s#]/m.exec(manifest)?.index ?? manifest.length;
  const eol = manifest.includes('\r\n') ? '\r\n' : '\n';
  return `${manifest.slice(0, at)}msg_version: ${version}${eol}${manifest.slice(at)}`;
}

/** Whether `recorded` is a later release than `running`. A non-version never is. */
export function isNewerVersion(recorded: string, running: string): boolean {
  const [a, b] = [versionNumbers(recorded), versionNumbers(running)];
  if (a === null || b === null) return false;
  const index = a.findIndex((part, i) => part !== b[i]);
  return index >= 0 && a[index]! > b[index]!;
}

/** The three numbers of a version, without any pre-release tag; null when it is not one. */
export function versionNumbers(version: string): number[] | null {
  const match = /^(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/.exec(version);
  return match ? match.slice(1).map(Number) : null;
}

/**
 * Append one area under the existing `areas:` block, textually. Never a
 * re-serialise: the manifest is hand-edited and carries comments explaining
 * what each area means, and round-tripping it through a parser would drop them.
 *
 * Returns null when the label is already present, so the caller can report a
 * no-op rather than writing an identical file.
 */
export function addAreaLine(manifest: string, slug: AreaSlug): string | null {
  const area = AREAS[slug];
  const entry = `  ${area.label}: ${area.doc}`;

  if (new RegExp(`^\\s+${escapeRegExp(area.label)}:`, 'm').test(manifest)) return null;

  const lines = manifest.split('\n');
  const end = endOfAreasBlock(manifest, lines);
  if (end === null) {
    throw new Error(`${MANIFEST}: no \`areas:\` block to add to`);
  }

  lines.splice(end, 0, entry);
  return lines.join('\n');
}

/**
 * Append one absent top-level key, textually — the same reasoning as
 * `addAreaLine`: the manifest is hand-edited and carries comments explaining
 * what each area means, so it is never round-tripped through a parser. Nothing
 * already in the file is re-serialised, reordered or removed.
 *
 * The key lands after the `areas:` block, which is where `renderManifest` puts
 * the top-level keys it writes after `areas`.
 *
 * Returns null when there is nothing to do — the key is already present, or the
 * manifest has no `areas:` block to anchor the append to and so is not one of
 * ours to heal. Either way the caller reports a no-op rather than writing an
 * identical file.
 */
export function addTopLevelKey(manifest: string, key: string, value: string): string | null {
  if (new RegExp(`^${escapeRegExp(key)}:`, 'm').test(manifest)) return null;

  const lines = manifest.split('\n');
  const end = endOfAreasBlock(manifest, lines);
  if (end === null) return null;

  // Exactly one line is added, right where the block ends — no blank line is
  // introduced, so whatever spacing and trailing content the manifest already
  // had comes through untouched.
  lines.splice(end, 0, `${key}: ${value}`);
  return lines.join('\n');
}

/**
 * The line index just past the last entry of the `areas:` block, or null when
 * there is no such block. Indented non-blank lines belong to it, and a blank
 * run at the end belongs to whatever follows.
 */
function endOfAreasBlock(manifest: string, lines: readonly string[]): number | null {
  const match = /^areas:[^\n]*$/m.exec(manifest);
  if (!match) return null;

  const start = manifest.slice(0, match.index).split('\n').length; // 0-based index after `areas:`
  let end = start;
  for (let i = start; i < lines.length; i += 1) {
    const line = lines[i]!;
    if (/^[ \t]/.test(line) && line.trim() !== '') end = i + 1;
    else if (line.trim() !== '') break;
  }
  return end;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parse(manifest: string): Map<string, unknown> {
  return parseSimpleYaml(manifest.replace(/\r\n?/g, '\n')) as Map<string, unknown>;
}

export interface RecordedVersion {
  /** null when the manifest predates the field, or carries it empty. */
  readonly recorded: string | null;
  readonly matches: boolean;
}

/**
 * Identity is path plus byte-identical content, and that comparison is only
 * sound against the templates that actually wrote the workspace — so a caller
 * that is about to delete something has to know the versions agree first.
 *
 * A manifest with no `msg_version` is a mismatch rather than a pass: it was
 * written before the field existed and its templates are unknown.
 */
export function readRecordedVersion(manifest: string, running: string): RecordedVersion {
  const value = parse(manifest).get('msg_version');
  const recorded = typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
  return { recorded, matches: recorded !== null && recorded === running };
}

export function versionMismatchMessage(recorded: string | null): string {
  if (recorded === null) {
    return `error: ${MANIFEST} records no msg_version — the templates that wrote this workspace are unknown, so nothing can be removed safely`;
  }
  return `error: this workspace was scaffolded by ${recorded} — run \`npx ${PACKAGE}@${recorded} uninstall\` instead`;
}

/**
 * The areas a workspace actually installed, read back off its `areas:` block by
 * doc path rather than by label — the label is prose a user could have retyped,
 * the path is what everything else keys on.
 */
export function manifestAreas(manifest: string): AreaSlug[] {
  const areas = parse(manifest).get('areas');
  if (!(areas instanceof Map)) return [];
  const docs = new Set((areas as Map<string, string>).values());
  return AREA_SLUGS.filter((slug) => docs.has(AREAS[slug].doc));
}
