import { AREAS, type AreaSlug } from './areas';
import { MANIFEST, REQUIREMENTS_FILE, renderManifest } from './manifest';
import { readDocTemplate, readProjectTemplate } from './templates';

export interface ScaffoldEntry {
  /** Relative to the project root, always with forward slashes. */
  readonly path: string;
  /**
   * Every body this entry could legitimately hold. The first is what
   * `scaffold` writes for the options given; the rest exist because
   * `project.yml` does not record which seed answer was used, so a rule doc has
   * two originals.
   */
  readonly candidates: readonly [string, ...string[]];
}

export interface DescriptionOptions {
  readonly areas: readonly AreaSlug[];
  readonly seed: boolean;
  readonly version: string;
}

const FOLDER_READMES: ReadonlyArray<readonly [string, string]> = [
  ['docs/roadmap', 'roadmap-README.md'],
  ['docs/explorations', 'explorations-README.md'],
  ['docs/ditched', 'ditched-README.md'],
  ['docs/tasks', 'tasks-README.md'],
  ['docs/prompts', 'prompts-README.md'],
];

/**
 * What a scaffolded workspace consists of, in the order `scaffold` writes and
 * reports it.
 */
export function describeScaffold(options: DescriptionOptions): readonly ScaffoldEntry[] {
  const { areas, seed, version } = options;
  const entries: ScaffoldEntry[] = [];

  entries.push({
    path: MANIFEST,
    candidates: [renderManifest(areas, version)],
  });

  for (const [folder, template] of FOLDER_READMES) {
    entries.push({
      path: `${folder}/README.md`,
      candidates: [readProjectTemplate(template)],
    });
  }

  for (const slug of areas) {
    entries.push({ path: AREAS[slug].doc, candidates: ruleDocBodies(slug, seed) });
  }

  entries.push({
    path: REQUIREMENTS_FILE,
    candidates: [readProjectTemplate('requirements.md')],
  });

  return entries;
}

/**
 * The seeded content is a starting point the project then owns outright: no
 * version stamp, no upstream link, nothing reconciles it later.
 *
 * Both bodies are returned, the one `scaffold` writes first. Which of the two a
 * workspace actually got is not recorded anywhere.
 */
function ruleDocBodies(slug: AreaSlug, seed: boolean): readonly [string, string] {
  const area = AREAS[slug];
  const seeded = readDocTemplate(area.seed);
  const stub = readProjectTemplate('rule-doc.md')
    .replaceAll('{{Label}}', area.label)
    .replaceAll('{{label}}', area.label.toLowerCase());
  return seed ? [seeded, stub] : [stub, seeded];
}
