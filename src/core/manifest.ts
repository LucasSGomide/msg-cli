// The engine's parser, not a second one: the CLI and the vendored engine must
// never disagree about what a manifest says.
import { parseSimpleYaml } from '../../templates/scripts/roadmap-sync.mjs';
import { AREAS, type AreaSlug } from './areas';
import { isHarness, type Harness } from './tiers';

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

const HEADER = `# Project manifest. The msg-roadmap skills read this and nothing else about
# where things live — which is what makes them portable.
#
# Every entry under \`areas\` points at the doc holding that area's rules. The
# key is also the bold bullet prefix a roadmap item's Key Areas section must
# use, so adding an area here adds it to the planning vocabulary.
#
# \`requirementsFile\` is different: it's a single append-only log of user needs
# and functional requirements, not a rule doc.`;

export function renderManifest(areas: readonly AreaSlug[], version: string): string {
  const lines = [HEADER, '', `msg_version: ${version}`, '', 'structure:'];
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
