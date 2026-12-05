import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// The engine's parser, not a second one: the CLI and the vendored engine must
// never disagree about what a manifest says.
import { parseSimpleYaml } from '../../templates/scripts/roadmap-sync.mjs';
import { readAutopilot } from '../core/autopilot';
import { getHarness, type Harness } from '../core/harness';
import { MANIFEST, readRecordedHarnesses, readRecordedVersion } from '../core/manifest';
import { ROLES } from '../core/templates';
import { TIERS } from '../core/tiers';
import { readVersion } from '../version';

export interface CheckResult {
  readonly code: 0 | 1;
  readonly out: string[];
  readonly err: string[];
}

/** Every path named in project.yml must exist. That is the drift that happens. */
export function check(root: string): CheckResult {
  const out: string[] = [];
  const err: string[] = [];
  const manifest = join(root, MANIFEST);

  if (!existsSync(manifest)) {
    err.push(`error: no ${MANIFEST} — run \`msg init\``);
    return { code: 1, out, err };
  }

  const text = readFileSync(manifest, 'utf8');
  const raw = parseSimpleYaml(text.replace(/\r\n?/g, '\n')) as Map<string, unknown>;

  // Printed before anything else because `uninstall` refuses on a version
  // mismatch, and this is how a user finds the version to run without opening
  // the manifest.
  const { recorded } = readRecordedVersion(text, readVersion());
  out.push(`  msg_version -> ${recorded ?? 'not recorded'}`);

  const missing: string[] = [];
  for (const block of ['structure', 'areas']) {
    const entries = raw.get(block);
    if (!(entries instanceof Map)) continue;
    for (const [key, value] of entries as Map<string, string>) {
      const ok = existsSync(join(root, value));
      out.push(`  ${block}.${key} -> ${value}  ${ok ? 'ok' : 'MISSING'}`);
      if (!ok) missing.push(`${block}.${key} -> ${value}`);
    }
  }

  const requirementsFile = raw.get('requirementsFile');
  if (typeof requirementsFile === 'string' && requirementsFile.trim() !== '') {
    const ok = existsSync(join(root, requirementsFile));
    out.push(`  requirementsFile -> ${requirementsFile}  ${ok ? 'ok' : 'MISSING'}`);
    if (!ok) missing.push(`requirementsFile -> ${requirementsFile}`);
  }

  // The role agents are not manifest paths, but msg-autopilot spawns them by
  // name, so one gone missing breaks a run as surely as a missing doc.
  let harnesses: ReturnType<typeof readRecordedHarnesses> = [];
  try {
    harnesses = readRecordedHarnesses(text);
  } catch (error) {
    err.push(`error: ${(error as Error).message}`);
    return { code: 1, out, err };
  }
  const missingAgents: string[] = [];
  for (const harness of harnesses) {
    for (const role of ROLES) {
      const path = getHarness(harness).agentPath(role);
      const ok = existsSync(join(root, path));
      out.push(`  agents.${role} -> ${path}  ${ok ? 'ok' : 'MISSING'}`);
      if (!ok) missingAgents.push(path);
    }
  }

  const autopilot = reportAutopilot(text, harnesses);
  out.push(...autopilot.lines);

  if (missing.length || missingAgents.length || autopilot.errors.length) {
    if (autopilot.errors.length) {
      err.push(`\nthe \`autopilot\` block in ${MANIFEST} cannot be read:`);
      for (const error of autopilot.errors) err.push(`  ${error}`);
    }
    if (missing.length) err.push(`\n${missing.length} path(s) in ${MANIFEST} point at nothing.`);
    if (missingAgents.length) {
      err.push(
        `\n${missingAgents.length} role agent(s) are missing — run \`msg init\` to restore them.`,
      );
    }
    return { code: 1, out, err };
  }

  out.push(`  ${MANIFEST} is consistent`);
  return { code: 0, out, err };
}

/**
 * The settings `msg-autopilot` will run with, for the harnesses this project
 * records, each marked when it is a default. A block that cannot be read fails
 * the check rather than falling back: a typo must not quietly change a run.
 */
function reportAutopilot(
  text: string,
  harnesses: readonly Harness[],
): { lines: string[]; errors: readonly string[] } {
  const read = readAutopilot(text);
  if (!read.ok) return { lines: ['  autopilot -> UNREADABLE'], errors: read.errors };

  const { settings, set } = read;
  const mark = (key: string) => (set.has(key) ? '' : ' (default)');
  const lines = [`  autopilot -> ${read.present ? 'set' : 'not set, defaults apply'}`];
  for (const harness of harnesses) {
    for (const tier of TIERS) {
      const key = `${harness}.${tier}`;
      lines.push(`  autopilot.${key} -> ${settings.models[harness][tier]}${mark(key)}`);
    }
  }
  lines.push(
    `  autopilot.checks -> ${settings.checks.length ? settings.checks.join(' · ') : 'none'}${mark('checks')}`,
    `  autopilot.ending -> ${settings.ending}${mark('ending')}`,
    `  autopilot.manualChecks -> ${settings.manualChecks}${mark('manualChecks')}`,
  );
  return { lines, errors: [] };
}
