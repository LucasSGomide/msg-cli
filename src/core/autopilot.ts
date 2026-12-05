// The engine's parser, not a second one: the CLI and the vendored engine must
// never disagree about what a manifest says.
import { parseSimpleYaml } from '../../templates/scripts/roadmap-sync.mjs';
import { HARNESSES, isHarness, type Harness } from './harness';
import { DEFAULT_TIER_MODELS, TIERS, isTier, type Tier } from './tiers';

/**
 * The optional `autopilot` block of `project.yml`: what `msg-autopilot` reads
 * for the choices a command can make, so no prompt has to make them.
 *
 * The block is hand-written and optional. Nothing writes it, reformats it or
 * adds it to a manifest; a project without one gets every default below.
 *
 * The engine's YAML subset holds one level of nesting, so the block is flat:
 *
 *     autopilot:
 *       claude.heavy: opus
 *       codex.light: low
 *       checks: [npm test, npm run typecheck]
 *       ending: fast-forward
 *       manualChecks: task-files
 */
export const AUTOPILOT_KEY = 'autopilot';

/**
 * How a run ends. `leave-branches` leaves the stack of item branches unmerged;
 * `fast-forward` moves the target branch to the last one, fast-forward only.
 * Neither pushes.
 */
export const ENDINGS = ['leave-branches', 'fast-forward'] as const;
export type Ending = (typeof ENDINGS)[number];

/**
 * Where checks that need a person go. `report` keeps them out of every task
 * file, in the run log and the final report; `task-files` keeps today's
 * `(manual)` boxes.
 */
export const MANUAL_CHECKS = ['report', 'task-files'] as const;
export type ManualChecks = (typeof MANUAL_CHECKS)[number];

export const DEFAULT_ENDING: Ending = 'leave-branches';
export const DEFAULT_MANUAL_CHECKS: ManualChecks = 'report';

export interface AutopilotSettings {
  readonly models: Readonly<Record<Harness, Readonly<Record<Tier, string>>>>;
  /** Commands that must pass before a task is committed, in the order given. */
  readonly checks: readonly string[];
  readonly ending: Ending;
  readonly manualChecks: ManualChecks;
}

export type AutopilotRead =
  | {
      readonly ok: true;
      /** False when the manifest has no `autopilot` block at all. */
      readonly present: boolean;
      readonly settings: AutopilotSettings;
      /** The keys the block set; every other setting is a default. */
      readonly set: ReadonlySet<string>;
    }
  | { readonly ok: false; readonly errors: readonly string[] };

export const DEFAULT_AUTOPILOT: AutopilotSettings = {
  models: DEFAULT_TIER_MODELS,
  checks: [],
  ending: DEFAULT_ENDING,
  manualChecks: DEFAULT_MANUAL_CHECKS,
};

/**
 * Read the block without reserialising the manifest. An unreadable block is a
 * list of errors, never a silent fallback to the defaults: a typo in a model
 * name or an ending must not quietly run a different run.
 */
export function readAutopilot(manifest: string): AutopilotRead {
  const parsed = parseSimpleYaml(manifest.replace(/\r\n?/g, '\n')) as Map<string, unknown>;
  const raw = parsed.get(AUTOPILOT_KEY);
  if (raw === undefined) {
    return { ok: true, present: false, settings: DEFAULT_AUTOPILOT, set: new Set() };
  }
  if (!(raw instanceof Map)) {
    return { ok: false, errors: [`\`${AUTOPILOT_KEY}\` must be a block of \`key: value\` lines`] };
  }

  const errors: string[] = [];
  const models = Object.fromEntries(
    HARNESSES.map((harness) => [harness, { ...DEFAULT_TIER_MODELS[harness] }]),
  ) as Record<Harness, Record<Tier, string>>;
  let checks: readonly string[] = DEFAULT_AUTOPILOT.checks;
  let ending: Ending = DEFAULT_ENDING;
  let manualChecks: ManualChecks = DEFAULT_MANUAL_CHECKS;

  for (const [key, value] of raw as Map<string, string>) {
    const where = `${AUTOPILOT_KEY}.${key}`;
    if (value.trim() === '') {
      errors.push(`${where} has no value`);
      continue;
    }

    const dot = key.indexOf('.');
    if (dot !== -1) {
      const harness = key.slice(0, dot);
      const tier = key.slice(dot + 1);
      if (!isHarness(harness)) {
        errors.push(`${where}: unknown harness '${harness}'. Known: ${HARNESSES.join(', ')}`);
      } else if (!isTier(tier)) {
        errors.push(`${where}: unknown tier '${tier}'. Known: ${TIERS.join(', ')}`);
      } else {
        models[harness][tier] = value.trim();
      }
      continue;
    }

    switch (key) {
      case 'checks': {
        const list = parseCommandList(value);
        if (list === null) {
          errors.push(`${where} must be a list like [npm test, "npm run lint"]`);
        } else {
          checks = list;
        }
        break;
      }
      case 'ending':
        if ((ENDINGS as readonly string[]).includes(value.trim())) {
          ending = value.trim() as Ending;
        } else {
          errors.push(`${where}: unknown ending '${value}'. Known: ${ENDINGS.join(', ')}`);
        }
        break;
      case 'manualChecks':
        if ((MANUAL_CHECKS as readonly string[]).includes(value.trim())) {
          manualChecks = value.trim() as ManualChecks;
        } else {
          errors.push(`${where}: unknown value '${value}'. Known: ${MANUAL_CHECKS.join(', ')}`);
        }
        break;
      default:
        errors.push(`${where}: unknown key. Known: <harness>.<tier>, checks, ending, manualChecks`);
    }
  }

  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    present: true,
    settings: { models, checks, ending, manualChecks },
    set: new Set((raw as Map<string, string>).keys()),
  };
}

/**
 * `[npm test, "node -e 'a, b'"]` → two commands. The engine leaves a nested
 * flow list as one string, so it is split here: on commas outside quotes, each
 * item trimmed and unquoted. A bare value with no brackets is one command.
 * Returns null for an unbalanced quote or bracket.
 */
export function parseCommandList(value: string): string[] | null {
  const text = value.trim();
  if (!text.startsWith('[')) return text.endsWith(']') ? null : [text];
  if (!text.endsWith(']')) return null;

  const items: string[] = [];
  let current = '';
  let quote: string | null = null;
  for (const char of text.slice(1, -1)) {
    if (quote) {
      if (char === quote) quote = null;
      else current += char;
    } else if (char === '"' || char === "'") {
      quote = char;
    } else if (char === ',') {
      items.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  if (quote) return null;
  items.push(current.trim());
  return items.filter((item) => item !== '');
}
