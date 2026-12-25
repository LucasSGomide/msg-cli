// The engine's parser, not a second one: the CLI and the vendored engine must
// never disagree about what a manifest says.
import { parseSimpleYaml } from '../../templates/scripts/roadmap-sync.mjs';
import { AREAS, type AreaSlug } from './areas';
import { isHarness, type Harness } from './harness';

export const MANIFEST = 'project.yml';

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
