import { isTier, type Tier } from './tiers';

/**
 * What a role may touch, in words no harness owns. Each adapter turns it into
 * whatever its harness can enforce — a tool list where there is one, nothing
 * where there is not, in which case the role's own text is the only limit.
 *
 * - `read` — read files and run commands; edit nothing.
 * - `docs` — edit documents; the orchestrator rejects a code change.
 * - `edit` — edit anything inside the task's scope.
 */
export const ROLE_ACCESS = ['read', 'docs', 'edit'] as const;
export type RoleAccess = (typeof ROLE_ACCESS)[number];

export interface Role {
  readonly name: string;
  readonly description: string;
  readonly access: RoleAccess;
  /** The tier a definition defaults to; the orchestrator names one at every spawn anyway. */
  readonly tier: Tier;
  /** The brief, everything after the frontmatter. */
  readonly body: string;
}

/**
 * Read a canonical role from `templates/agents/`. The frontmatter is the four
 * keys above and nothing else, one `key: value` per line — the role files are
 * ours, so anything else is a template bug and throws rather than being lost.
 */
export function parseRole(text: string): Role {
  const source = text.replace(/\r\n?/g, '\n');
  const match = /^---\n([\s\S]*?)\n---\n/.exec(source);
  if (!match) throw new Error('role template has no frontmatter');

  const fields = new Map<string, string>();
  for (const line of match[1]!.split('\n')) {
    const colon = line.indexOf(':');
    if (colon === -1) throw new Error(`role frontmatter line is not \`key: value\`: ${line}`);
    fields.set(line.slice(0, colon).trim(), line.slice(colon + 1).trim());
  }

  const unknown = [...fields.keys()].filter(
    (key) => !['name', 'description', 'access', 'tier'].includes(key),
  );
  if (unknown.length) throw new Error(`role frontmatter has unknown keys: ${unknown.join(', ')}`);

  const name = fields.get('name') ?? '';
  const description = fields.get('description') ?? '';
  const access = fields.get('access') ?? '';
  const tier = fields.get('tier') ?? '';
  if (!/^msg-[a-z0-9-]+$/.test(name)) throw new Error(`role name '${name}' is not msg-*`);
  if (description === '') throw new Error(`role ${name} has no description`);
  if (!(ROLE_ACCESS as readonly string[]).includes(access)) {
    throw new Error(`role ${name} has unknown access '${access}'`);
  }
  if (!isTier(tier)) throw new Error(`role ${name} has unknown tier '${tier}'`);

  return {
    name,
    description,
    access: access as RoleAccess,
    tier,
    body: source.slice(match[0].length).replace(/^\n+/, ''),
  };
}
