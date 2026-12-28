// The engine's parser, not a second one: the CLI and the vendored engine must
// never disagree about what a manifest says.
import { parseSimpleYaml } from '../../templates/scripts/roadmap-sync.mjs';
import { buildBlock } from './build-config';
import { STANDARD_DOCS, STANDARDS, type Database, type Parts } from './standards';

export const MANIFEST = 'project.yml';

export const STRUCTURE: ReadonlyArray<readonly [string, string]> = [
  ['roadmap', 'docs/roadmap/'],
  ['tasks', 'docs/tasks/'],
];

/** How a project came to be: on msg's standards, on its own, or around a repository that existed. */
export type Start = 'opinionated' | 'empty' | 'linked';

/** What the `project` block records. Only an opinionated start has a region and stages. */
export interface ProjectRecord {
  readonly start: Start;
  readonly parts: Parts;
  readonly auth: boolean;
  readonly database: Database;
  readonly region?: string;
  readonly stages?: readonly string[];
}

export interface ManifestOptions {
  readonly version: string;
  /** The branch work lands on. */
  readonly target: string;
  readonly project: ProjectRecord;
}

const HEADER =
  '# The manifest of a msg project. msg and its skills read where things are from here.';

export function renderManifest({ version, target, project }: ManifestOptions): string {
  const lines = [HEADER, '', `msg_version: ${version}`, `target: ${target}`, '', 'structure:'];
  for (const [key, value] of STRUCTURE) lines.push(`  ${key}: ${value}`);
  lines.push('', 'standards:');
  for (const name of STANDARDS) lines.push(`  ${name}: ${STANDARD_DOCS[name]}`);
  lines.push(
    '',
    'project:',
    `  start: ${project.start}`,
    `  parts: ${project.parts}`,
    `  auth: ${project.auth ? 'yes' : 'no'}`,
    `  database: ${project.database}`,
  );
  if (project.region !== undefined) lines.push(`  region: ${project.region}`);
  if (project.stages !== undefined) lines.push(`  stages: ${project.stages.join(', ')}`);
  // Only an opinionated start is built on msg's standards, which name its commands.
  lines.push('', ...buildBlock(project.start === 'opinionated'));
  return `${lines.join('\n')}\n`;
}

/** The branch work lands on, when the manifest names one. */
export function readTarget(manifest: string): string | undefined {
  const value = parse(manifest).get('target');
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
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
