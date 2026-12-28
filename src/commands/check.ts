import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// The engine's parser, not a second one: the CLI and the vendored engine must
// never disagree about what a manifest says.
import { parseSimpleYaml } from '../../templates/scripts/roadmap-sync.mjs';
import { BUILD_KEY, BUILD_KEYS, OLD_KEY, readBuildConfig } from '../core/build-config';
import { MANIFEST, readRecordedVersion, readTarget } from '../core/manifest';
import { TIERS } from '../core/tiers';
import { readVersion } from '../version';

export interface CheckResult {
  readonly code: 0 | 1;
  readonly out: string[];
  readonly err: string[];
}

/**
 * Every path named in project.yml must exist. That is the drift that happens.
 * The report ends with what `msg build` will run with.
 */
export function check(root: string): CheckResult {
  const out: string[] = [];
  const err: string[] = [];
  const manifest = join(root, MANIFEST);

  const text = readFileSync(manifest, 'utf8');
  const raw = parseSimpleYaml(text.replace(/\r\n?/g, '\n')) as Map<string, unknown>;

  const { recorded } = readRecordedVersion(text, readVersion());
  out.push(`  msg_version -> ${recorded ?? 'not recorded'}`);
  out.push(`  target -> ${readTarget(text) ?? 'not recorded'}`);

  const blockOf = (name: string): Map<string, string> => {
    const entries = raw.get(name);
    return entries instanceof Map ? entries : new Map();
  };
  const missing: string[] = [];
  // `areas` is what a manifest held before the four standards docs. It is still read.
  for (const block of ['structure', 'standards', 'areas']) {
    for (const [key, value] of blockOf(block)) {
      const ok = existsSync(join(root, value));
      out.push(`  ${block}.${key} -> ${value}  ${ok ? 'ok' : 'MISSING'}`);
      if (!ok) missing.push(`${block}.${key} -> ${value}`);
    }
  }
  if (raw.get('areas') instanceof Map && !(raw.get('standards') instanceof Map)) {
    out.push(
      '  note: this project holds the old rule docs — /msg:improve brings it to the four standards docs',
    );
  }

  const requirementsFile = raw.get('requirementsFile');
  if (typeof requirementsFile === 'string' && requirementsFile.trim() !== '') {
    const ok = existsSync(join(root, requirementsFile));
    out.push(`  requirementsFile -> ${requirementsFile}  ${ok ? 'ok' : 'MISSING'}`);
    if (!ok) missing.push(`requirementsFile -> ${requirementsFile}`);
  }

  for (const [key, value] of blockOf('project')) out.push(`  project.${key} -> ${value}`);

  const build = reportBuild(text);
  out.push(...build.lines);

  if (missing.length) err.push(`\n${missing.length} path(s) in ${MANIFEST} point at nothing.`);
  if (build.unread.length) {
    err.push(
      `error: the ${BUILD_KEY} block of ${MANIFEST} holds a key msg does not read: ${build.unread.join(', ')} — msg reads ${BUILD_KEYS.join(', ')}`,
    );
  }
  if (build.problems.length) err.push(`error: ${build.problems.join(' · ')}`);
  if (err.length) return { code: 1, out, err };

  out.push(`  ${MANIFEST} is consistent`);
  return { code: 0, out, err };
}

/**
 * What `msg build` will run with, each value marked when it is a default. A key
 * of the block that msg does not read is most often a typing mistake, and a
 * mistake in `test` would quietly leave the tests of a task unchecked: so it is
 * named, and the check fails. So does a command that cannot be run as it is
 * written. The block of the old name is read as it was, and a note says to
 * rename it.
 */
function reportBuild(text: string): {
  lines: string[];
  unread: readonly string[];
  problems: readonly string[];
} {
  const { source, checks, test, models, set, ignored, problems } = readBuildConfig(text);
  const mark = (key: string) => (set.has(key) ? '' : ' (default)');
  // The old block held keys the build never had. Only a key of `build` can be a mistake.
  const unread = source === BUILD_KEY ? ignored : [];
  const lines = [
    `  ${BUILD_KEY}.checks -> ${checks.length ? checks.join(' · ') : 'none — set it before the first build'}`,
    `  ${BUILD_KEY}.test -> ${test ?? 'none — without it msg cannot check that a test fails before its change'}`,
    ...TIERS.map((tier) => `  ${BUILD_KEY}.${tier} -> ${models[tier]}${mark(tier)}`),
    ...unread.map((key) => `  ${BUILD_KEY}.${key} -> not read, msg knows no key of that name`),
  ];
  if (source === OLD_KEY) {
    lines.push(
      `  note: ${OLD_KEY} is the old name of the block ${BUILD_KEY} — rename it. ${BUILD_KEY} takes the keys ${BUILD_KEYS.join(', ')}`,
    );
  }
  return { lines, unread, problems };
}
