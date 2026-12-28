// What a project tells `msg build`, in the `build` block of its `project.yml`: the
// commands that must pass, the command that runs test files, and a model for each tier.
// The block is written here, for a new project, and read here. Nothing else does either.

// The engine's parser, not a second one: the CLI and the vendored engine must
// never disagree about what a manifest says.
import { parseSimpleYaml } from '../../templates/scripts/roadmap-sync.mjs';
import { DEFAULT_TIER_MODELS, isTier, TIERS, type Tier } from './tiers';

export const BUILD_KEY = 'build';
/** The block a manifest held before `build`. It is read only when there is no `build`. */
export const OLD_KEY = 'autopilot';
/** The keys of the block, in the order msg writes them. */
export const BUILD_KEYS = ['checks', 'test', ...TIERS] as const;
/** How the old block names the model of a tier: `claude.heavy`. */
const OLD_TIER = /^claude\.(.+)$/;

export interface BuildConfig {
  /** The block the values come from. `none` when the manifest holds neither. */
  readonly source: typeof BUILD_KEY | typeof OLD_KEY | 'none';
  /** The commands that must pass before a task is accepted, in the order they run. */
  readonly checks: readonly string[];
  /** The command that runs the test files it is given. Without it no red check runs. */
  readonly test?: string;
  /** The model an agent of each tier runs on, for Claude Code. */
  readonly models: Readonly<Record<Tier, string>>;
  /** What the block set, of `checks`, `test` and the three tiers. Every other value is a default. */
  readonly set: ReadonlySet<string>;
  /** The keys the block holds that msg does not read, as written. */
  readonly ignored: readonly string[];
  /** Why a command of the block cannot be run as it is written, one sentence each. */
  readonly problems: readonly string[];
}

/**
 * Reads the `build` block of a manifest. A block with no key under it sets
 * nothing, and is still the block: the old one is read only when `build` is not
 * written at all.
 */
export function readBuildConfig(manifest: string): BuildConfig {
  const parsed = parseSimpleYaml(manifest.replace(/\r\n?/g, '\n')) as Map<string, unknown>;
  const source = parsed.has(BUILD_KEY) ? BUILD_KEY : parsed.has(OLD_KEY) ? OLD_KEY : 'none';
  const block = source === 'none' ? undefined : parsed.get(source);

  const models = { ...DEFAULT_TIER_MODELS.claude };
  const set = new Set<string>();
  const ignored: string[] = [];
  const problems: string[] = [];
  let checks: string[] = [];
  let test: string | undefined;

  for (const [written, value] of block instanceof Map ? (block as Map<string, string>) : []) {
    const key = source === OLD_KEY ? (OLD_TIER.exec(written)?.[1] ?? written) : written;
    const text = value.trim();
    const known = key === 'checks' || (key === 'test' && source === BUILD_KEY) || isTier(key);
    if (!known) ignored.push(written);
    if (!known || text === '') continue;
    if (key === 'checks') checks = commandsOf(text);
    else if (key === 'test') test = text;
    else if (isTier(key)) models[key] = text;
    set.add(key);

    if (isTier(key)) continue;
    if (key === 'checks' && text.startsWith('[') !== text.endsWith(']')) {
      problems.push(
        `${source}.checks has a bracket at one end only — write the commands with a comma between them, and no brackets`,
      );
    } else if (split(text).open) {
      problems.push(
        `${source}.${key} has a quote that is never closed: ${text} — close it, and leave out a # after a space: it starts a comment`,
      );
    }
  }
  return { source, checks, test, models, set, ignored, problems };
}

/**
 * The checks and the test command of a project built on msg's standards: the
 * root scripts its stack doc names as the checks, in the order it lists them, and
 * the command it gives to run one test file.
 */
const STANDARD_CHECKS = [
  'pnpm typecheck',
  'pnpm lint',
  'pnpm format:check',
  'pnpm test',
  'pnpm build',
];
const STANDARD_TEST = 'pnpm vitest run';

/** What `msg new` and `msg link` say when the block they wrote names no check. */
export const NO_CHECKS_YET = `${BUILD_KEY}.checks is empty — set it before the first build`;

/**
 * The lines of the `build` block of a new manifest. A project that starts on
 * msg's standards gets the commands those name. msg knows the commands of no
 * other project, so that block has no key, and a comment says what to write.
 */
export function buildBlock(standard: boolean): string[] {
  const keys = [
    '# checks: the commands that must pass before a task is accepted.',
    '# test: the command that runs the test files it is given.',
  ];
  if (!standard) {
    return [
      '# What msg build runs. Nothing is set yet. Write lines like these under build,',
      '# each two spaces in, with the commands of this project:',
      '#   checks: npm run typecheck, npm test',
      '#   test: npx vitest run',
      ...keys,
      '# msg build refuses until checks names a command.',
      `${BUILD_KEY}:`,
    ];
  }
  return [
    '# What msg build runs.',
    ...keys,
    '# light, standard, heavy: the model an agent of that tier runs on.',
    `${BUILD_KEY}:`,
    `  checks: ${STANDARD_CHECKS.join(', ')}`,
    `  test: ${STANDARD_TEST}`,
    ...TIERS.map((tier) => `  ${tier}: ${DEFAULT_TIER_MODELS.claude[tier]}`),
  ];
}

/**
 * `pnpm typecheck, pnpm lint` as two commands. The old block wrote a list in
 * brackets, with a command in quotes when it held a comma. The brackets, and a
 * pair of quotes around a whole command, are no part of a command.
 */
function commandsOf(value: string): string[] {
  const listed = value.startsWith('[') && value.endsWith(']');
  return split(listed ? value.slice(1, -1) : value)
    .parts.map((command) => command.trim().replace(/^(["'])((?:(?!\1).)*)\1$/, '$2'))
    .filter((command) => command !== '');
}

/**
 * A value split on each comma that is not inside quotes, with quotes read as a
 * shell reads them. `open` when the last one is never closed: no shell runs that.
 */
function split(value: string): { parts: string[]; open: boolean } {
  const parts: string[] = [];
  let part = '';
  let quote: string | undefined;
  for (let at = 0; at < value.length; at += 1) {
    const char = value[at]!;
    if (char === '\\' && quote !== "'") {
      // The character after a backslash means itself.
      part += value.slice(at, at + 2);
      at += 1;
    } else if (char === ',' && quote === undefined) {
      parts.push(part);
      part = '';
    } else {
      if (quote === undefined && (char === '"' || char === "'")) quote = char;
      else if (char === quote) quote = undefined;
      part += char;
    }
  }
  return { parts: [...parts, part], open: quote !== undefined };
}
