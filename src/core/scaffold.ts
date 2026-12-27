import { join } from 'node:path';

import { Recorder } from './fs';
import { MANIFEST } from './manifest';
import { STANDARD_DOCS, STANDARDS, type Standard } from './standards';
import { readProjectTemplate } from './templates';

/** What differs from one project folder to the next. */
export interface ProjectContent {
  /** The text of `project.yml`. */
  readonly manifest: string;
  readonly standards: Readonly<Record<Standard, string>>;
}

/**
 * What a project folder is made of: each path, relative to the folder, with what
 * it holds, in the order it is written and reported.
 */
export function projectFiles({
  manifest,
  standards,
}: ProjectContent): ReadonlyArray<readonly [path: string, body: string]> {
  return [
    [MANIFEST, manifest],
    ...STANDARDS.map((name) => [STANDARD_DOCS[name], standards[name]] as const),
    ['docs/roadmap/README.md', readProjectTemplate('roadmap-README.md')],
    ['docs/tasks/README.md', readProjectTemplate('tasks-README.md')],
  ];
}

/** Writes the project folder. A file that is there already is kept. */
export function scaffold(root: string, content: ProjectContent): Recorder {
  const rec = new Recorder(root);
  for (const [path, body] of projectFiles(content)) rec.writeIfAbsent(join(root, path), body);
  return rec;
}
