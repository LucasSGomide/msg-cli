export const HARNESSES = ['claude', 'codex'] as const;
export type Harness = (typeof HARNESSES)[number];

export function isHarness(value: string): value is Harness {
  return (HARNESSES as readonly string[]).includes(value);
}

/**
 * How much model a task needs. `msg task new` writes one onto every task, and
 * `msg build` names the model of that tier for the agent that builds the task.
 * A task file with no tier is `standard`.
 */
export const TIERS = ['light', 'standard', 'heavy'] as const;
export type Tier = (typeof TIERS)[number];

export const DEFAULT_TIER: Tier = 'standard';

export function isTier(value: string): value is Tier {
  return (TIERS as readonly string[]).includes(value);
}

/** One tier up, and `heavy` stays `heavy`: the escalation a failed attempt earns. */
export function tierAbove(tier: Tier): Tier {
  return TIERS[Math.min(TIERS.indexOf(tier) + 1, TIERS.length - 1)]!;
}

/**
 * The one place a tier's default model lives.
 *
 * Claude Code takes the aliases for its small, middle and large model, so a
 * default never goes stale when a model's version moves on.
 *
 * Codex names models by release, and any name written here would go stale with
 * the next one. So a Codex tier names a reasoning effort instead, and the
 * spawned agent keeps the session's model.
 *
 * `msg build` names models for Claude Code, and a project names another model
 * for a tier in the `build` block of its `project.yml`. Nothing reads the Codex
 * row yet: it waits for a build that runs there.
 */
export const DEFAULT_TIER_MODELS: Readonly<Record<Harness, Readonly<Record<Tier, string>>>> = {
  claude: { light: 'haiku', standard: 'sonnet', heavy: 'opus' },
  codex: { light: 'low', standard: 'medium', heavy: 'high' },
};
