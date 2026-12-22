import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { AREAS, type AreaSlug } from './areas';
import { getHarness, type Harness, type HarnessAdapter } from './harness';
import { MANIFEST, REQUIREMENTS_FILE, renderManifest } from './manifest';
import {
  ENGINE_SRC,
  ROLES,
  SHARES_FILES_OF,
  SKILLS,
  SKILLS_DIR,
  readDocTemplate,
  readProjectTemplate,
  roleSource,
} from './templates';

/**
 * How an entry got onto disk, because removal treats each differently: a whole
 * file is deleted, an appended block is cut out of a file the project owns, a
 * copied file is compared against its source rather than a rendered template,
 * and a settings-hook entry is merged into and pulled back out of a JSON file
 * structurally rather than by byte content.
 */
export type EntryKind = 'file' | 'appended' | 'copied' | 'settings-hook';

interface BaseEntry {
  /** Relative to the project root, always with forward slashes. */
  readonly path: string;
  /**
   * Every body this entry could legitimately hold. The first is what `init`
   * writes for the options given; the rest exist because `project.yml` does not
   * record which `--seed` answer was used, so a rule doc has two originals.
   */
  readonly candidates: readonly [string, ...string[]];
}

export type ScaffoldEntry =
  | (BaseEntry & { readonly kind: 'file' })
  | (BaseEntry & {
      readonly kind: 'copied';
      readonly source: string;
      readonly executable?: boolean;
      /**
       * msg owns this path outright: `init` overwrites whatever is there and
       * `uninstall` removes it without checking the bytes first. Only skills
       * and role agents are owned — see `skillEntries` and `agentEntry`.
       */
      readonly owned?: boolean;
    })
  | (BaseEntry & { readonly kind: 'appended'; readonly marker: string })
  | {
      readonly path: string;
      readonly kind: 'settings-hook';
      readonly adapter: HarnessAdapter;
    };

export interface DescriptionOptions {
  readonly areas: readonly AreaSlug[];
  readonly seed: boolean;
  readonly version: string;
  readonly harness?: Harness;
  readonly harnesses?: readonly Harness[];
}

export const FOLDER_READMES: ReadonlyArray<readonly [string, string]> = [
  ['docs/roadmap', 'roadmap-README.md'],
  ['docs/explorations', 'explorations-README.md'],
  ['docs/ditched', 'ditched-README.md'],
  ['docs/tasks', 'tasks-README.md'],
  ['docs/prompts', 'prompts-README.md'],
];

export const MAKEFILE_MARKERS = ['# --- msg-roadmap:start', '# --- msg-roadmap:end'] as const;
export const CLAUDE_MARKERS = ['<!-- msg-roadmap:start -->', '<!-- msg-roadmap:end -->'] as const;

/**
 * What a scaffolded workspace consists of. `init` writes this list and
 * `uninstall` reads it, so neither can drift from the other — and the order is
 * the order both of them report in.
 */
export function describeScaffold(options: DescriptionOptions): readonly ScaffoldEntry[] {
  const { areas, seed, version } = options;
  const harnesses = options.harnesses ?? [options.harness ?? 'claude'];
  const entries: ScaffoldEntry[] = [];

  entries.push({
    path: MANIFEST,
    kind: 'file',
    candidates: [renderManifest(areas, version, harnesses)],
  });

  for (const [folder, template] of FOLDER_READMES) {
    entries.push({
      path: `${folder}/README.md`,
      kind: 'file',
      candidates: [readProjectTemplate(template)],
    });
  }

  for (const slug of areas) {
    entries.push({ path: AREAS[slug].doc, kind: 'file', candidates: ruleDocBodies(slug, seed) });
  }

  entries.push({
    path: REQUIREMENTS_FILE,
    kind: 'file',
    candidates: [readProjectTemplate('requirements.md')],
  });

  entries.push({
    path: 'scripts/roadmap-sync.mjs',
    kind: 'copied',
    source: ENGINE_SRC,
    candidates: [readFileSync(ENGINE_SRC, 'utf8')],
  });

  entries.push({
    path: 'Makefile',
    kind: 'appended',
    marker: 'roadmap-sync:',
    candidates: [readProjectTemplate('Makefile.block')],
  });

  for (const harness of harnesses) {
    const adapter = getHarness(harness);
    entries.push({
      path: adapter.instructionsPath,
      kind: 'appended',
      marker: CLAUDE_MARKERS[0],
      candidates: [adapter.renderInstructions(areas)],
    });

    for (const hook of adapter.hooks) {
      entries.push({
        path: `${adapter.hookDirectory}/${hook.filename}`,
        kind: 'copied',
        source: hook.source,
        executable: true,
        candidates: [adapter.renderText(readFileSync(hook.source, 'utf8'))],
      });
    }
    entries.push({ path: adapter.hookConfigPath, kind: 'settings-hook', adapter });

    for (const skill of SKILLS) entries.push(...skillEntries(skill, adapter));
    for (const role of ROLES) entries.push(agentEntry(role, adapter));
  }

  return entries;
}

type CopiedEntry = Extract<ScaffoldEntry, { kind: 'copied' }>;

/**
 * What `msg init --shape skills-only` writes: just the picked skills, none of
 * the roadmap scaffold above.
 */
export function describeSkills(
  skills: readonly string[],
  selected: Harness | readonly Harness[] = 'claude',
): readonly CopiedEntry[] {
  const harnesses = Array.isArray(selected) ? selected : [selected];
  return harnesses.flatMap((harness) => {
    const adapter = getHarness(harness);
    return skills.flatMap((skill) => skillEntries(skill, adapter));
  });
}

/**
 * A skill is msg's, not the project's. It is the one entry kind that ignores
 * the never-overwrite rule: the skills describe a pipeline whose steps call
 * each other by name, so a project holding one generation of them and one
 * generation of the CLI silently runs a pipeline with missing steps. Keeping a
 * locally edited copy is what produced that — the edit wins forever, because
 * nothing upstream can ever replace bytes it no longer recognises.
 *
 * A project that wants its own skill writes one under its own name; everything
 * under the selected harness's `msg-*` skill path tracks the installed msg-cli.
 *
 * Every file in the skill's folder ships, `SKILL.md` first: a skill may keep a
 * template or a reference beside it (`msg-autopilot` keeps its brief template).
 * One listed in `SHARES_FILES_OF` ships the other skill's files as well.
 */
function skillEntries(skill: string, adapter: HarnessAdapter): CopiedEntry[] {
  const beside = [skill, SHARES_FILES_OF[skill]]
    .filter((from) => from !== undefined)
    .flatMap((from) =>
      readdirSync(join(SKILLS_DIR, from)).map((name) => ({ name, folder: join(SKILLS_DIR, from) })),
    )
    .filter(({ name }) => name !== 'SKILL.md')
    .sort((a, b) => (a.name < b.name ? -1 : 1));
  return [{ name: 'SKILL.md', folder: join(SKILLS_DIR, skill) }, ...beside].map((file) => {
    const { name } = file;
    const source = join(file.folder, name);
    return {
      path: `${adapter.skillDirectory}/${skill}/${name}`,
      kind: 'copied',
      source,
      owned: true,
      candidates: [adapter.renderSkill(readFileSync(source, 'utf8'))],
    };
  });
}

/**
 * A role agent is msg's for the same reason a skill is: `msg-autopilot` spawns
 * it by name and relies on its brief, so a drifted copy runs a different run.
 * Only the `msg-*` names are ours; any other agent in the folder is the
 * project's and nothing here lists it.
 *
 * The full scaffold only — `--shape skills-only` never installs an agent,
 * because every role needs the roadmap.
 */
function agentEntry(role: string, adapter: HarnessAdapter): CopiedEntry {
  const source = roleSource(role);
  return {
    path: adapter.agentPath(role),
    kind: 'copied',
    source,
    owned: true,
    candidates: [adapter.renderAgent(readFileSync(source, 'utf8'))],
  };
}

/** The marker pair delimiting an appended block, by the file it lands in. */
export function markersFor(path: string): readonly [string, string] {
  return path === 'Makefile' ? MAKEFILE_MARKERS : CLAUDE_MARKERS;
}

/**
 * The seeded content is a starting point the project then owns outright: no
 * version stamp, no upstream link, nothing reconciles it later.
 *
 * Both bodies are returned, the one `init` writes first. Which of the two a
 * workspace actually got is not recorded anywhere, so removal has to accept
 * either as ours.
 */
function ruleDocBodies(slug: AreaSlug, seed: boolean): readonly [string, string] {
  const area = AREAS[slug];
  const seeded = readDocTemplate(area.seed);
  const stub = readProjectTemplate('rule-doc.md')
    .replaceAll('{{Label}}', area.label)
    .replaceAll('{{label}}', area.label.toLowerCase());
  return seed ? [seeded, stub] : [stub, seeded];
}

export function claudeBlock(areas: readonly AreaSlug[]): string {
  return getHarness('claude').renderInstructions(areas);
}
