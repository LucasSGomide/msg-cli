import { readStandardStub, readStandardTemplate } from './templates';

/** The four standards docs every project has, in the order they are written. */
export const STANDARDS = ['naming', 'architecture', 'stack', 'design'] as const;
export type Standard = (typeof STANDARDS)[number];

export const STANDARD_DOCS: Record<Standard, string> = {
  naming: 'docs/naming.md',
  architecture: 'docs/architecture.md',
  stack: 'docs/stack.md',
  design: 'docs/design.md',
};

export type Parts = 'api' | 'web' | 'both' | 'none';
export type Database = 'neon' | 'dynamodb' | 'none';

export interface Choices {
  readonly parts: Parts;
  readonly auth: boolean;
  readonly database: Database;
  /** The project's name. */
  readonly app: string;
  readonly region: string;
  readonly stages: readonly string[];
}

const FLAGS = ['api', 'web', 'auth', 'neon', 'dynamodb', 'db'];

const WHEN = /^\s*<!-- when: (.+?) -->\s*$/;
const END = /^\s*<!-- end -->\s*$/;
const PLACEHOLDER = /\{\{([\w-]+)\}\}/g;
const RULE = /^- \*\*([NASD]-\d+)\*\* /gm;
const CITED = /\b[NASD]-\d+\b/g;

/** The flags a template's blocks are judged by: api, web, auth, neon, dynamodb, db. */
export function flagsOf(choices: Choices): ReadonlySet<string> {
  const flags = new Set<string>();
  if (choices.parts === 'api' || choices.parts === 'both') flags.add('api');
  if (choices.parts === 'web' || choices.parts === 'both') flags.add('web');
  if (choices.auth) flags.add('auth');
  if (choices.database !== 'none') flags.add(choices.database).add('db');
  return flags;
}

/** What each placeholder of a template stands for. */
export function valuesOf(choices: Choices): Record<string, string> {
  return {
    app: choices.app,
    region: choices.region,
    stages: prose(choices.stages),
    stage_list: choices.stages.map((stage) => `\`${stage}\``).join(', '),
  };
}

/** "dev", "dev and production", "dev, staging and production". */
function prose(words: readonly string[]): string {
  if (words.length < 2) return words.join('');
  return `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;
}

/** Keeps the blocks whose condition holds and fills the placeholders. */
export function render(
  template: string,
  flags: ReadonlySet<string>,
  values: Readonly<Record<string, string>>,
): string {
  const kept: string[] = [];
  /** One entry per open block: the line that opened it, and whether it is kept. */
  const open: { line: number; holds: boolean }[] = [];

  template.split('\n').forEach((text, index) => {
    const line = index + 1;
    const condition = WHEN.exec(text)?.[1];
    if (condition !== undefined) {
      open.push({ line, holds: holds(condition, flags, line) });
    } else if (END.test(text)) {
      if (open.pop() === undefined) throw new Error(`line ${line}: this end closes no block`);
    } else if (open.every((block) => block.holds)) {
      kept.push(fill(text, values, line));
    }
  });

  const unclosed = open.at(-1);
  if (unclosed) throw new Error(`line ${unclosed.line}: this block is never closed`);

  return `${kept
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/\n+$/, '')}\n`;
}

/** Whether every term holds. A term is `flag`, `!flag`, or alternatives joined by `|`. */
function holds(condition: string, flags: ReadonlySet<string>, line: number): boolean {
  const terms = condition.split(/\s+/).filter((term) => term !== '');
  if (terms.length === 0) throw new Error(`line ${line}: this block has no condition`);

  // Every term is read, so that an unknown flag is found even after a term that fails.
  const results = terms.map((term) => {
    const alternatives = term.split('|').map((alternative) => {
      const off = alternative.startsWith('!');
      const flag = off ? alternative.slice(1) : alternative;
      if (!FLAGS.includes(flag)) {
        throw new Error(`line ${line}: unknown flag \`${flag}\`. Known: ${FLAGS.join(', ')}`);
      }
      return flags.has(flag) !== off;
    });
    return alternatives.some(Boolean);
  });
  return results.every(Boolean);
}

function fill(text: string, values: Readonly<Record<string, string>>, line: number): string {
  return text.replace(PLACEHOLDER, (_, name: string) => {
    if (!Object.hasOwn(values, name)) {
      throw new Error(`line ${line}: unknown placeholder \`{{${name}}}\``);
    }
    return values[name]!;
  });
}

/** The ids of the rules a doc defines, in order: lines starting `- **A-12** `. */
export function ruleIds(text: string): string[] {
  return [...text.matchAll(RULE)].map((match) => match[1]!);
}

/** Every rule id a text names, definitions included, each once. */
export function citedIds(text: string): string[] {
  return [...new Set(text.match(CITED) ?? [])];
}

/** The four docs of an opinionated start, by name. */
export function renderStandards(choices: Choices): Record<Standard, string> {
  const flags = flagsOf(choices);
  const values = valuesOf(choices);
  return each((name) => {
    try {
      return render(readStandardTemplate(name), flags, values);
    } catch (error) {
      throw new Error(
        `the template of ${name}.md cannot be rendered — ${(error as Error).message}`,
      );
    }
  });
}

/** The four stubs of an empty or linked start. */
export function stubStandards(): Record<Standard, string> {
  return each(readStandardStub);
}

function each(body: (name: Standard) => string): Record<Standard, string> {
  return Object.fromEntries(STANDARDS.map((name) => [name, body(name)])) as Record<
    Standard,
    string
  >;
}
