import { AREAS, type AreaSlug } from './areas';
import {
  mergeHookConfiguration,
  stripHookConfiguration,
  type HookDefinition,
  type MergeResult,
  type StripResult,
} from './hookConfig';
import { parseRole, type Role, type RoleAccess } from './roles';
import {
  ACCEPTANCE_GATE_SRC,
  BRANCH_GUARD_POST_SRC,
  BRANCH_GUARD_PRE_SRC,
  RETIRE_BREAKDOWN_SRC,
  readProjectTemplate,
} from './templates';
import { DEFAULT_TIER_MODELS, TIERS } from './tiers';

export const HARNESSES = ['claude', 'codex'] as const;
export type Harness = (typeof HARNESSES)[number];

export function isHarness(value: string): value is Harness {
  return (HARNESSES as readonly string[]).includes(value);
}

/** Parse the comma-separated form accepted by --harness, retaining canonical order. */
export function parseHarnesses(value: string): Harness[] | null {
  const chosen = value
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter((entry) => entry !== '');
  if (chosen.length === 0 || chosen.some((entry) => !isHarness(entry))) return null;
  return HARNESSES.filter((harness) => chosen.includes(harness));
}

export function sameHarnesses(left: readonly Harness[], right: readonly Harness[]): boolean {
  return left.length === right.length && left.every((harness) => right.includes(harness));
}

export interface HarnessHook {
  readonly filename: string;
  readonly source: string;
}

export interface HarnessAdapter {
  readonly name: Harness;
  readonly instructionsPath: string;
  readonly skillDirectory: string;
  readonly hookDirectory: string;
  readonly hookConfigPath: string;
  /** Where a project sub-agent definition lands in this harness. */
  readonly agentDirectory: string;
  readonly hooks: readonly HarnessHook[];
  readonly hookDefinitions: readonly HookDefinition[];
  readonly pruneDirectories: readonly string[];
  readonly skillPruneDirectories: readonly string[];
  readonly gitignore: {
    readonly skills: readonly string[];
    readonly hooks: readonly string[];
    readonly agents: readonly string[];
  };
  skillReference(skill: string): string;
  /** The installed path of one role agent, from its name. */
  agentPath(role: string): string;
  /** Turn a canonical role from `templates/agents/` into this harness's native definition. */
  renderAgent(source: string): string;
  renderText(text: string): string;
  /**
   * `renderText`, plus the `{{tier-models}}` placeholder a skill uses to show
   * this harness's tier defaults and how a spawn chooses a model — so the
   * skill's table can never drift from `DEFAULT_TIER_MODELS`.
   */
  renderSkill(text: string): string;
  renderInstructions(areas: readonly AreaSlug[]): string;
  mergeHookConfig(existing: string | null): MergeResult;
  stripHookConfig(existing: string): StripResult;
}

const HOOKS: readonly HarnessHook[] = [
  { filename: 'branch-guard-pre.sh', source: BRANCH_GUARD_PRE_SRC },
  { filename: 'branch-guard-post.sh', source: BRANCH_GUARD_POST_SRC },
  { filename: 'acceptance-criteria-gate.sh', source: ACCEPTANCE_GATE_SRC },
  { filename: 'retire-breakdown-post.sh', source: RETIRE_BREAKDOWN_SRC },
];

const CLAUDE_DEFINITIONS: readonly HookDefinition[] = [
  {
    event: 'PreToolUse',
    matcher: 'Write|Edit|MultiEdit',
    command: '"$CLAUDE_PROJECT_DIR/.claude/hooks/branch-guard-pre.sh"',
  },
  {
    event: 'PostToolUse',
    matcher: 'Bash',
    command: '"$CLAUDE_PROJECT_DIR/.claude/hooks/branch-guard-post.sh"',
  },
  {
    event: 'PostToolUse',
    matcher: 'Bash',
    command: '"$CLAUDE_PROJECT_DIR/.claude/hooks/retire-breakdown-post.sh"',
  },
  {
    event: 'PreToolUse',
    matcher: 'Bash',
    command: '"$CLAUDE_PROJECT_DIR/.claude/hooks/acceptance-criteria-gate.sh"',
  },
];

const codexCommand = (filename: string): string =>
  `"$(git rev-parse --show-toplevel)/.codex/hooks/${filename}"`;

const CODEX_DEFINITIONS: readonly HookDefinition[] = [
  {
    event: 'PreToolUse',
    matcher: 'Edit|Write',
    command: codexCommand('branch-guard-pre.sh'),
  },
  {
    event: 'PostToolUse',
    matcher: 'Bash',
    command: codexCommand('branch-guard-post.sh'),
  },
  {
    event: 'PostToolUse',
    matcher: 'Bash',
    command: codexCommand('retire-breakdown-post.sh'),
  },
  {
    event: 'PreToolUse',
    matcher: 'Bash',
    command: codexCommand('acceptance-criteria-gate.sh'),
  },
];

/**
 * Claude Code limits a sub-agent with a tool list, and leaving the agent tool
 * out of every list stops a role from starting agents of its own. Bash stays in
 * the read-only list because a verifier has to run the tests — the
 * orchestrator's check that the tree is unchanged afterwards is what holds it to
 * read-only.
 */
const CLAUDE_TOOLS: Readonly<Record<RoleAccess, string>> = {
  read: 'Read, Grep, Glob, Bash',
  docs: 'Read, Grep, Glob, Bash, Edit, Write, Skill',
  edit: 'Read, Grep, Glob, Bash, Edit, Write, Skill, WebFetch, WebSearch',
};

/** A Markdown file with YAML frontmatter under `.claude/agents/`; the body is the system prompt. */
function renderClaudeAgent(role: Role, body: string): string {
  return [
    '---',
    `name: ${role.name}`,
    `description: ${role.description}`,
    `tools: ${CLAUDE_TOOLS[role.access]}`,
    `model: ${DEFAULT_TIER_MODELS.claude[role.tier]}`,
    '---',
    '',
    body,
  ].join('\n');
}

/**
 * A TOML file under `.codex/agents/`. Codex has no per-agent tool list — a
 * custom agent inherits the parent's sandbox and cannot replace it — so the
 * role's own text is its only limit, and the orchestrator checks the diff.
 *
 * The brief goes in a literal multi-line string, which needs no escaping and
 * can hold anything but its own delimiter.
 */
function renderCodexAgent(role: Role, body: string): string {
  if (body.includes("'''"))
    throw new Error(`role ${role.name} holds ''' and cannot render as TOML`);
  return [
    `name = ${JSON.stringify(role.name)}`,
    `description = ${JSON.stringify(role.description)}`,
    `model_reasoning_effort = ${JSON.stringify(DEFAULT_TIER_MODELS.codex[role.tier])}`,
    `developer_instructions = '''`,
    `${body.replace(/\n+$/, '')}`,
    `'''`,
    '',
  ].join('\n');
}

function tierModelsTable(harness: Harness, note: string): string {
  const rows = TIERS.map((tier) => `| \`${tier}\` | \`${DEFAULT_TIER_MODELS[harness][tier]}\` |`);
  return ['| Tier | Default in this harness |', '| --- | --- |', ...rows, '', note].join('\n');
}

function areasTable(areas: readonly AreaSlug[]): string {
  return areas.map((slug) => `- **${AREAS[slug].label}** — \`${AREAS[slug].doc}\``).join('\n');
}

function adapter(options: {
  readonly name: Harness;
  readonly instructionsPath: string;
  readonly skillDirectory: string;
  readonly hookDirectory: string;
  readonly hookConfigPath: string;
  readonly agentDirectory: string;
  readonly agentExtension: string;
  readonly agentFormat: (role: Role, body: string) => string;
  readonly spawnModelNote: string;
  readonly definitions: readonly HookDefinition[];
  readonly pruneDirectories: readonly string[];
  readonly skillPruneDirectories: readonly string[];
}): HarnessAdapter {
  const renderText = (text: string): string => {
    if (options.name === 'claude') return text;
    return text
      .replaceAll('root="${CLAUDE_PROJECT_DIR:-${cwd:-.}}"', 'root="${cwd:-.}"')
      .replaceAll('.claude/settings.json', '.codex/hooks.json')
      .replaceAll('.claude/hooks/', '.codex/hooks/')
      .replaceAll('.claude/skills/', '.agents/skills/')
      .replaceAll('.claude/agents/', '.codex/agents/')
      .replaceAll('CLAUDE.md', 'AGENTS.md')
      .replaceAll('AskUserQuestion', 'request_user_input')
      .replaceAll('/tmp/claude-branch-guard', '/tmp/codex-branch-guard')
      .replace(/(?<![A-Za-z0-9._-])\/(msg-[a-z0-9-]+)/g, (_match, skill: string) => `$${skill}`);
  };

  return {
    name: options.name,
    instructionsPath: options.instructionsPath,
    skillDirectory: options.skillDirectory,
    hookDirectory: options.hookDirectory,
    hookConfigPath: options.hookConfigPath,
    agentDirectory: options.agentDirectory,
    hooks: HOOKS,
    hookDefinitions: options.definitions,
    pruneDirectories: options.pruneDirectories,
    skillPruneDirectories: options.skillPruneDirectories,
    gitignore: {
      skills: [`${options.skillDirectory}/msg-*`],
      hooks: HOOKS.map((hook) => `${options.hookDirectory}/${hook.filename}`),
      agents: [`${options.agentDirectory}/msg-*`],
    },
    skillReference: (skill) => `${options.name === 'claude' ? '/' : '$'}${skill}`,
    agentPath: (role) => `${options.agentDirectory}/${role}${options.agentExtension}`,
    renderAgent: (source) => {
      const role = parseRole(source);
      return options.agentFormat(role, renderText(role.body));
    },
    renderText,
    renderSkill: (text) =>
      renderText(text).replaceAll(
        '{{tier-models}}',
        tierModelsTable(options.name, options.spawnModelNote),
      ),
    renderInstructions: (areas) =>
      renderText(readProjectTemplate('claude-block.md').replace('{{areas}}', areasTable(areas))),
    mergeHookConfig: (existing) => mergeHookConfiguration(existing, options.definitions),
    stripHookConfig: (existing) => stripHookConfiguration(existing, options.definitions),
  };
}

export const HARNESS_REGISTRY: Readonly<Record<Harness, HarnessAdapter>> = {
  claude: adapter({
    name: 'claude',
    instructionsPath: 'CLAUDE.md',
    skillDirectory: '.claude/skills',
    hookDirectory: '.claude/hooks',
    hookConfigPath: '.claude/settings.json',
    agentDirectory: '.claude/agents',
    agentExtension: '.md',
    agentFormat: renderClaudeAgent,
    spawnModelNote:
      "Pass the tier's value as the `model` of the spawn. Claude Code takes an alias there (`haiku`, `sonnet`, `opus`), not a full model id, so write aliases in `project.yml`.",
    definitions: CLAUDE_DEFINITIONS,
    pruneDirectories: ['.claude/skills', '.claude/hooks', '.claude/agents', '.claude'],
    skillPruneDirectories: ['.claude/skills', '.claude'],
  }),
  codex: adapter({
    name: 'codex',
    instructionsPath: 'AGENTS.md',
    skillDirectory: '.agents/skills',
    hookDirectory: '.codex/hooks',
    hookConfigPath: '.codex/hooks.json',
    agentDirectory: '.codex/agents',
    agentExtension: '.toml',
    agentFormat: renderCodexAgent,
    spawnModelNote:
      "Pass the tier's value with the spawn: as `reasoning_effort` when it is an effort level (`low`, `medium`, `high`, `xhigh`), otherwise as `model`. The defaults are efforts, so the agent keeps the session's model.",
    definitions: CODEX_DEFINITIONS,
    pruneDirectories: ['.agents/skills', '.agents', '.codex/hooks', '.codex/agents', '.codex'],
    skillPruneDirectories: ['.agents/skills', '.agents'],
  }),
};

export function getHarness(name: Harness): HarnessAdapter {
  return HARNESS_REGISTRY[name];
}
