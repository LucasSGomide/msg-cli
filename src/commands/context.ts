import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { loadConfig } from '../../templates/scripts/roadmap-sync.mjs';
import { UsageError } from '../core/errors';
import type { Refusal } from '../core/git';
import { findCurrentHome, readHome } from '../core/homes';
import { IMPROVE_SKILL, openRun, runProgress } from '../core/improve';
import { MANIFEST, readTarget } from '../core/manifest';
import { deleteParked } from '../core/parked';
import { unreadableDocs } from '../core/planning';
import { mainRepository, readLocal, withProject, type Project } from '../core/projects';
import { quoted } from '../core/run';
import { PROMPTS } from '../core/run-state';
import { readProjectTemplate } from '../core/templates';
import {
  buildUnderWay,
  isDue,
  openItems,
  stepLabel,
  waitingLines,
  type Next,
} from '../core/workflow';

export interface ContextOptions {
  readonly short?: boolean;
}

export interface ContextResult {
  readonly code: 0 | 1;
  readonly out: string[];
  readonly err: string[];
  readonly kind?: Refusal['kind'];
}

export function context(root: string, options: ContextOptions): ContextResult {
  return withProject(root, (project) => contextOf(project, root, options));
}

function contextOf(project: Project, root: string, options: ContextOptions): ContextResult {
  return {
    code: 0,
    out: [
      `# msg project: ${project.name}`,
      '',
      `- Project folder: ${project.folder}`,
      `- Home: ${resolve(project.home)}`,
      `- Code repository: ${codeRepository(project, resolve(root))}`,
      ...targetBranch(project.folder),
      ...githubAccount(project.home),
      '',
      '## Where things are',
      '',
      ...locations(project.folder),
      '',
      // A sub-agent is handed one task. Where the items stand is for the session that leads.
      ...(options.short ? [] : openWork(project.folder)),
      '## Commands',
      '',
      '- `msg next [NN]`: print the step that is due for an item, and the command that does it',
      '- `msg done <NN> <step>`: check a step of an item and record it',
      '- `msg status`: list the open items, each with the step it is at',
      '- `msg build <NN>`: print the one action that is due in the build of an item',
      '- `msg item new "<title>"`: open a roadmap item',
      '- `msg task new <NN> "<title>"`: add a task file to an item',
      '- `msg fix new <NN> "<title>"`: open a fix of an item that is built and has not shipped',
      '- `msg hotfix new "<title>"`: open a repair of what has shipped',
      '- `msg ship <NN>`: record that an item has shipped, once its branch reached the target branch',
      '- `msg prompt`: list the prompts that are still to run',
      '- `msg prompt <NN> <state>`: move a prompt to in-progress, done, parked or not-started; a parked one is deleted after 30 days',
      '- `msg exploration`: the same two, for the explorations',
      '- `msg exploration new "<title>"`: make a new exploration',
      '- `msg check`: check the whole project, writing nothing',
      '- `msg sync`: write the statuses of the items again, as their tasks give them',
      '- `msg where`: print the project folder',
      ...(options.short ? [] : ['', readProjectTemplate('session-context.md').trimEnd()]),
    ],
    err: [],
  };
}

/** What a Claude Code hook hands to a session, which must never fail because of msg. */
export function hookContext(root: string, event: string): ContextResult {
  if (event !== 'SessionStart' && event !== 'SubagentStart') {
    throw new UsageError(`--hook takes SessionStart or SubagentStart, not \`${event}\``);
  }

  let cleanup: Cleanup | undefined;
  let text: string;
  try {
    const { out, err, kind } = withProject(root, (project) => {
      if (event === 'SessionStart') cleanup = cleanUp(project);
      return contextOf(project, root, { short: event === 'SubagentStart' });
    });
    if (kind === 'unknown-folder') return { code: 0, out: [], err: [] };
    text = [...out, ...err].join('\n');
  } catch (error) {
    text = `error: ${error instanceof Error ? error.message : String(error)}`;
  }

  const additionalContext = cleanup === undefined ? text : `${text}\n\n${cleanup.section}`;
  const hookSpecificOutput = { hookEventName: event, additionalContext };
  const output = { systemMessage: cleanup?.message, hookSpecificOutput };
  return { code: 0, out: [JSON.stringify(output)], err: [] };
}

/** What the cleanup has to say: to the person, and in the context of the session. */
interface Cleanup {
  readonly message: string;
  readonly section: string;
}

/**
 * The cleanup at the start of a session, which starts as usual when that fails.
 * Undefined when there is nothing to say.
 */
function cleanUp(project: Project): Cleanup | undefined {
  try {
    const deleted = deleteParked(project);
    if (deleted === undefined) return undefined;
    const home = resolve(project.home);
    const message = [
      `msg deleted what stayed parked too long, in commit ${deleted.commit} of the home ${home}`,
      ...deleted.docs.map(({ kind, number, title }) => `${kind} ${number} — ${title}`),
      `To bring all of it back: git -C ${quoted(home)} revert ${deleted.commit}`,
    ].join('\n');
    return { message, section: `## Deleted at the start of this session\n\n${message}` };
  } catch (error) {
    const why = unreadableDocs(error) ?? (error instanceof Error ? error.message : String(error));
    const line = `msg could not delete what stayed parked too long: ${why.replace(/\s*\n\s*/g, ' ')}`;
    return { message: line, section: line };
  }
}

function codeRepository({ home, name }: Project, start: string): string {
  // A home is a git repository too, so from inside it the working folder says nothing.
  if (findCurrentHome(start) === undefined) return mainRepository(start)!;

  const path = readLocal(home)?.projects?.[name]?.path;
  return typeof path === 'string' ? path : 'not recorded on this machine';
}

function targetBranch(folder: string): string[] {
  const target = readTarget(readFileSync(join(folder, MANIFEST), 'utf8'));
  return target === undefined ? [] : [`- Target branch: ${target}`];
}

function githubAccount(home: string): string[] {
  const { ghAccount } = readHome(home);
  if (ghAccount === undefined) return [];
  return [
    `- GitHub account: ${ghAccount} — run \`msg gh pr\` and \`msg gh api\`, which use it, not \`gh\``,
  ];
}

/**
 * An open item in one line: the step that is due and what to run. Once its build
 * has started the line says where the build is, and why when it is stopped.
 */
function openItem(next: Next): string {
  const build = buildUnderWay(next);
  const at = build === undefined ? `the step ${next.step} is due` : stepLabel(next);
  if (next.do === null) return `- ${next.item} — ${next.title}: ${at}, but ${next.note}.`;
  const why = build?.reason ? ` Why it stopped: ${build.reason}` : '';
  return `- ${next.item} — ${next.title}: ${at}. Run ${next.do}.${why}`;
}

/**
 * The section that says where the work stands: one line for each open item, and one
 * for an open improve run, which only the person goes on with. There is none when
 * nothing is open. The items that are built and wait to ship share one line. Docs
 * msg cannot read are one line, never a failure.
 */
function openWork(folder: string): string[] {
  const cfg = loadConfig(folder);
  let lines: string[];
  try {
    const open = openItems(cfg);
    lines = [...open.filter(isDue).map(openItem), ...waitingLines(open).map((line) => `- ${line}`)];
  } catch (error) {
    const why = unreadableDocs(error);
    if (why === undefined) throw error;
    lines = [`- cannot read the docs — ${why}`];
  }
  const run = openRun(cfg);
  if (run !== undefined) {
    lines.push(
      `- An improve run is open: ${runProgress(run)}. The person goes on with ${IMPROVE_SKILL}.`,
    );
  }
  return lines.length === 0 ? [] : ['## Open work', '', ...lines, ''];
}

function locations(folder: string): string[] {
  const config = loadConfig(folder);
  const inManifest = (block: string) =>
    config.manifestPaths.filter((entry) => entry.block === block);
  // A project made today has neither folder. One made earlier names both in its manifest.
  const optional = (key: 'explorations' | 'ditched', label: string) =>
    inManifest('structure').some((entry) => entry.key === key) || existsSync(config[key])
      ? [`- ${label}: ${config[key]}`]
      : [];

  return [
    `- Manifest: ${join(folder, MANIFEST)}`,
    `- Roadmap items: ${config.roadmap}`,
    `- Task breakdowns: ${config.tasks}`,
    ...optional('explorations', 'Explorations'),
    ...optional('ditched', 'Ditched ideas'),
    ...inManifest('requirementsFile').map(
      ({ value }) => `- Requirements: ${resolve(folder, value)}`,
    ),
    `- Prompts: ${join(folder, PROMPTS)}`,
    ...inManifest('standards').map(
      ({ key, value }) => `- Standard, ${key}: ${resolve(folder, value)}`,
    ),
    // What a manifest held before the four standards docs.
    ...inManifest('areas').map(({ key, value }) => `- Rules for ${key}: ${resolve(folder, value)}`),
  ];
}
