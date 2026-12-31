import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

// The engine's parser, not a second one: the CLI and the vendored engine must
// never disagree about what a manifest says.
import {
  DEFAULT_STRUCTURE,
  loadConfig,
  parseSimpleYaml,
} from '../../templates/scripts/roadmap-sync.mjs';
import { BUILD_KEY, BUILD_KEYS, OLD_KEY, readBuildConfig } from '../core/build-config';
import { isFile } from '../core/gates';
import { originWarning } from '../core/github';
import { isHome } from '../core/homes';
import { checkItems } from '../core/items-check';
import { MANIFEST, readRecordedVersion, readTarget } from '../core/manifest';
import { readLocal } from '../core/projects';
import { stateProblems } from '../core/run-state';
import { checkStandards } from '../core/standards-check';
import { TIERS } from '../core/tiers';
import { readVersion } from '../version';

export interface CheckResult {
  readonly code: 0 | 1;
  readonly out: string[];
  readonly err: string[];
}

export interface CheckFlags {
  /** Print the problems and the notes as JSON, and nothing else. */
  readonly json?: boolean;
}

/** What a check found. A problem fails it, a note does not. */
export interface Inspection {
  /** What the manifest says, one line for each thing it names. */
  readonly report: string[];
  readonly problems: string[];
  readonly notes: string[];
}

/**
 * `msg check`: every path named in project.yml exists, `msg build` can run what it
 * is told to, the standards docs hold together, and so do the items and their tasks.
 */
export function check(root: string, { json = false }: CheckFlags = {}): CheckResult {
  const { report, problems, notes } = inspect(root);
  const out = json
    ? JSON.stringify({ problems, notes }, null, 2).split('\n')
    : [
        ...report,
        ...notes.map((note) => `  note: ${note}`),
        ...problems.map((problem) => `  problem  ${problem}`),
        ...(problems.length > 0 ? [] : [`  ${MANIFEST} is consistent`]),
      ];
  if (problems.length === 0) return { code: 0, out, err: [] };
  const count = problems.length === 1 ? '1 problem' : `${problems.length} problems`;
  return { code: 1, out, err: [`error: msg check finds ${count}`] };
}

export function inspect(root: string): Inspection {
  const text = readFileSync(join(root, MANIFEST), 'utf8');
  const raw = parseSimpleYaml(text.replace(/\r\n?/g, '\n')) as Map<string, unknown>;
  const problems: string[] = [];
  const notes: string[] = [];

  const { recorded } = readRecordedVersion(text, readVersion());
  const report = [
    `  msg_version -> ${recorded ?? 'not recorded'}`,
    `  target -> ${readTarget(text) ?? 'not recorded'}`,
  ];

  const blockOf = (name: string): Map<string, string> => {
    const entries = raw.get(name);
    return entries instanceof Map ? entries : new Map();
  };
  const path = (name: string, value: string, file = false) => {
    const ok = file ? isFile(join(root, value)) : existsSync(join(root, value));
    report.push(`  ${name} -> ${value}  ${ok ? 'ok' : 'MISSING'}`);
    if (ok) return;
    const there = file ? 'no file' : 'nothing';
    problems.push(`${MANIFEST} names ${value || 'nothing'} as ${name}, and ${there} is there`);
  };
  // A folder that is not there holds nothing yet. Under another name than the default
  // one it may be a typing mistake, and msg would then give the same numbers out again.
  const defaults = new Map<string, string>(Object.entries(DEFAULT_STRUCTURE));
  const trimmed = (value?: string) => value?.replace(/\/+$/, '');
  for (const [key, value] of blockOf('structure')) {
    const ok = existsSync(join(root, value));
    report.push(`  structure.${key} -> ${value}  ${ok ? 'ok' : 'none yet'}`);
    if (!ok && trimmed(value) !== trimmed(defaults.get(key))) {
      notes.push(`${MANIFEST} names ${value} as structure.${key}, and it is not there`);
    }
  }
  // `areas` is what a manifest held before the four standards docs. It is still read.
  for (const block of ['standards', 'areas']) {
    for (const [key, value] of blockOf(block)) {
      path(`${block}.${key}`, value, block === 'standards');
    }
  }
  if (raw.get('areas') instanceof Map && !(raw.get('standards') instanceof Map)) {
    notes.push(
      'this project holds the old rule docs — /msg:improve brings it to the four standards docs',
    );
  }

  const requirementsFile = raw.get('requirementsFile');
  if (typeof requirementsFile === 'string' && requirementsFile.trim() !== '') {
    path('requirementsFile', requirementsFile);
  }

  for (const [key, value] of blockOf('project')) report.push(`  project.${key} -> ${value}`);

  const build = inspectBuild(text);
  const cfg = loadConfig(root);
  const items = checkItems(cfg);
  const standards = checkStandards(cfg, items.items);
  return {
    report: [...report, ...build.report],
    problems: [
      ...problems,
      ...build.problems,
      ...stateProblems(cfg),
      ...standards.problems,
      ...items.problems,
    ],
    notes: [...notes, ...build.notes, ...standards.notes, ...originNotes(root)],
  };
}

/** A note and not a problem: a session can sign in as the right account all the same. */
function originNotes(folder: string): string[] {
  const home = dirname(folder);
  const repository = isHome(home) && readLocal(home)?.projects?.[basename(folder)]?.path;
  if (typeof repository !== 'string' || !existsSync(repository)) return [];
  const warning = originWarning(home, repository);
  return warning === undefined ? [] : [warning];
}

/**
 * What `msg build` will run with, each value marked when it is a default. A key
 * of the block that msg does not read is most often a typing mistake, and a
 * mistake in `test` would quietly leave the tests of a task unchecked: so it is
 * a problem. So is a command that cannot be run as it is written. The block of the
 * old name is read as it was, and a note says to rename it.
 */
function inspectBuild(text: string): Inspection {
  const { source, checks, test, models, set, ignored, problems } = readBuildConfig(text);
  const mark = (key: string) => (set.has(key) ? '' : ' (default)');
  // The old block held keys the build never had. Only a key of `build` can be a mistake.
  const unread = source === BUILD_KEY ? ignored : [];
  return {
    report: [
      `  ${BUILD_KEY}.checks -> ${checks.length ? checks.join(' · ') : 'none — set it before the first build'}`,
      `  ${BUILD_KEY}.test -> ${test ?? 'none — without it msg cannot check that a test fails before its change'}`,
      ...TIERS.map((tier) => `  ${BUILD_KEY}.${tier} -> ${models[tier]}${mark(tier)}`),
      ...unread.map((key) => `  ${BUILD_KEY}.${key} -> not read, msg knows no key of that name`),
    ],
    problems: [
      ...unread.map(
        (key) =>
          `${MANIFEST} holds ${BUILD_KEY}.${key}, which msg does not read: the keys of ${BUILD_KEY} are ${BUILD_KEYS.join(', ')}`,
      ),
      ...problems,
    ],
    notes:
      source === OLD_KEY
        ? [
            `${OLD_KEY} is the old name of the block ${BUILD_KEY} — rename it. ${BUILD_KEY} takes the keys ${BUILD_KEYS.join(', ')}`,
          ]
        : [],
  };
}
