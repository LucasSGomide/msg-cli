// What a verifier reports, and what code makes of it. Code takes a verdict only in
// one shape, and decides from it alone whether the task is rejected.

import { citedIds } from './standards';
import { FINDING_KINDS, type CriterionVerdict, type Finding, type Verdict } from './state';

export interface VerdictRead {
  /** The verdict as code took it. Undefined when it is refused. */
  readonly verdict?: Verdict;
  /** Why the verdict is refused, one sentence each. None when it is taken. */
  readonly problems: readonly string[];
  /** What code changed while taking it: a finding that became an extra. */
  readonly moved: readonly string[];
}

type Fields = Record<string, unknown>;

const isObject = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const textOf = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const VERDICTS = ['met', 'not met'] as const;
const KINDS = FINDING_KINDS.join(', ');

/**
 * Reads a verdict. `criteria` is how many criteria the task has, and `cited` the
 * rule ids the task or the item names. A finding against any other rule cannot
 * reject the task: it becomes an extra.
 */
export function readVerdict(
  text: string,
  criteria: number,
  cited: ReadonlySet<string>,
): VerdictRead {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return refused(['the verdict is not JSON: send one JSON object, and nothing around it']);
  }
  if (!isObject(value)) return refused(['the verdict is not a JSON object']);

  const problems: string[] = [];
  const moved: string[] = [];
  const extras = listOf(value.extras, 'extras', problems).flatMap((extra, index) => {
    if (textOf(extra) !== '') return [textOf(extra)];
    problems.push(`extra ${index + 1} is not a line of text`);
    return [];
  });

  const judged = judgedCriteria(value.criteria, criteria, problems);
  const findings: Finding[] = [];
  listOf(value.findings, 'findings', problems).forEach((entry, index) => {
    const finding = findingOf(entry, `finding ${index + 1}`, cited, problems);
    if (finding === undefined) return;
    if (finding.rule === undefined || cited.has(finding.rule)) return void findings.push(finding);
    extras.push(
      `${finding.where} ${finding.what} (it was a finding against ${finding.rule}, a rule that neither the task nor the item cites)`,
    );
    moved.push(
      `finding ${index + 1} names ${finding.rule}, which neither the task nor the item cites: it is now an extra`,
    );
  });

  if (problems.length > 0) return refused(problems);
  return { verdict: { criteria: judged, findings, extras }, problems, moved };
}

function refused(problems: readonly string[]): VerdictRead {
  return { problems, moved: [] };
}

/** A list of the verdict, which may be left out. Anything else is a problem. */
function listOf(value: unknown, name: string, problems: string[]): unknown[] {
  if (value === undefined || value === null) return [];
  if (Array.isArray(value)) return value;
  problems.push(`${name} is not a list`);
  return [];
}

/** One verdict for each criterion of the task, in the order of the task. */
function judgedCriteria(value: unknown, count: number, problems: string[]): CriterionVerdict[] {
  if (!Array.isArray(value)) {
    problems.push(`criteria is not a list: it holds one entry for each of the ${count} criteria`);
    return [];
  }
  const judged = new Map<number, CriterionVerdict>();
  value.forEach((entry: unknown, index) => {
    const fields = isObject(entry) ? entry : {};
    const n = fields.n;
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > count) {
      problems.push(
        `entry ${index + 1} of criteria has the number ${JSON.stringify(n) ?? 'none'}: the task has the criteria 1 to ${count}`,
      );
      return;
    }
    if (judged.has(n)) return void problems.push(`criterion ${n} is judged twice`);
    const verdict = VERDICTS.find((known) => known === fields.verdict);
    const evidence = textOf(fields.evidence);
    if (verdict === undefined) {
      problems.push(`criterion ${n} has no verdict that is \`met\` or \`not met\``);
    }
    if (evidence === '')
      problems.push(`criterion ${n} has no evidence: say what you saw, and where`);
    judged.set(n, { n, verdict: verdict ?? 'not met', evidence });
  });
  for (let n = 1; n <= count; n += 1) {
    if (!judged.has(n)) problems.push(`criterion ${n} has no verdict`);
  }
  return [...judged.values()].sort((a, b) => a.n - b.n);
}

function findingOf(
  entry: unknown,
  name: string,
  cited: ReadonlySet<string>,
  problems: string[],
): Finding | undefined {
  const fields = isObject(entry) ? entry : {};
  const kind = FINDING_KINDS.find((known) => known === fields.kind);
  const where = textOf(fields.where);
  const what = textOf(fields.what);
  const named = textOf(fields.rule);
  // `Rule A-12` and `a-12: …` name A-12. Of two ids, the one that can reject is meant.
  const ids = citedIds(named.toUpperCase());
  const rule = ids.find((id) => cited.has(id)) ?? ids[0];
  const before = problems.length;
  if (kind === undefined) {
    problems.push(
      `${name} has a kind that is not one of ${KINDS}: anything else you would change is an extra`,
    );
  }
  if (where === '' || what === '')
    problems.push(`${name} does not say where it is and what is wrong`);
  if (kind === 'rule' && rule === undefined) {
    problems.push(
      named === ''
        ? `${name} is of the kind rule and names no rule: add "rule": "<its id>"`
        : `${name} names the rule "${named}", which holds no id: write the id, as "A-12"`,
    );
  }
  if (kind === undefined || problems.length > before) return undefined;
  return kind === 'rule' ? { kind, where, what, rule } : { kind, where, what };
}

/**
 * Why a verdict rejects its task, one line each: a criterion that is not met, and
 * a finding. None means the task is accepted. Nothing else rejects.
 */
export function failingLines(verdict: Verdict): string[] {
  return [
    ...verdict.criteria
      .filter((criterion) => criterion.verdict === 'not met')
      .map((criterion) => `criterion ${criterion.n} is not met: ${criterion.evidence}`),
    ...verdict.findings.map((finding) => {
      const kind = finding.rule === undefined ? finding.kind : `rule ${finding.rule}`;
      return `${kind} at ${finding.where}: ${finding.what}`;
    }),
  ];
}
