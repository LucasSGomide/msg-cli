import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { loadConfig } from '../../../templates/scripts/roadmap-sync.mjs';
import { PROMPTS } from '../../core/run-state';
import { STANDARDS, STANDARD_DOCS, type Standard } from '../../core/standards';
import { readState } from '../../core/state';
import type { ListedDoc, ProjectDocs } from '../shared/home';

/** The first heading outside a code block, as plain words. */
function headingOf(text: string): string | undefined {
  let fence: string | undefined;
  for (const line of text.split('\n')) {
    const mark = /^ {0,3}(```|~~~)/.exec(line)?.[1];
    if (mark) fence = fence === undefined ? mark : fence === mark ? undefined : fence;
    else if (fence === undefined) {
      const heading = /^ {0,3}#{1,6}\s+(.*?)(?:\s+#+)?\s*$/.exec(line)?.[1];
      if (heading) return heading.replace(/`|\*\*/g, '');
    }
  }
  return undefined;
}

function listed(file: string, number?: string): ListedDoc {
  let heading: string | undefined;
  try {
    heading = headingOf(readFileSync(file, 'utf8'));
  } catch {
    // One broken file must not empty the list: its row stays, and opening it says it cannot be read.
  }
  const prefix = /^(\d+)\s*[—–:.-]\s*/.exec(heading ?? '');
  if (prefix && Number(prefix[1]) === Number(number)) heading = heading!.slice(prefix[0].length);
  return { path: file, number, title: heading || path.basename(file) };
}

/** The names in a folder that start with a number, the lowest first. None when it cannot be read: the other folders are still listed. */
function numbered(folder: string): { name: string; number: string }[] {
  let names: string[];
  try {
    names = readdirSync(folder);
  } catch {
    return [];
  }
  return names
    .flatMap((name) => {
      const number = /^\d+/.exec(name)?.[0];
      return number === undefined ? [] : [{ name, number }];
    })
    .sort((a, b) => Number(a.number) - Number(b.number) || a.name.localeCompare(b.name));
}

const filesIn = (folder: string) =>
  numbered(folder)
    .filter(({ name }) => name.endsWith('.md'))
    .map(({ name, number }) => listed(path.join(folder, name), number));

/** An address of an artifact, without the brackets or the full stop a doc puts around it. */
const ARTIFACT = /https:\/\/claude\.ai\/artifact\/[\w-]+(?:[/?#][\w\-/?#=&%.]*[\w\-/=])?/g;

const beforeHash = (address: string) => address.split('#')[0];

/** The address the `state.json` beside an item's document records for its design. */
function recordedArtifact(document: string): string | undefined {
  try {
    const address = readState(path.dirname(document))?.steps.design?.artifact;
    return address === undefined ? undefined : beforeHash(address);
  } catch {
    return undefined;
  }
}

/** The design canvas among the artifacts the design standard names. `items` have the highest number first. */
function designArtifact(standard: string, items: ListedDoc[]): string | undefined {
  let named: string[];
  try {
    named = readFileSync(standard, 'utf8').match(ARTIFACT) ?? [];
  } catch {
    return undefined;
  }
  for (const item of items) {
    const recorded = recordedArtifact(item.path);
    const canvas = named.find((address) => beforeHash(address) === recorded);
    if (canvas) return canvas;
  }
  return named[0];
}

/** Every doc of a project, open or finished. Undefined when its files cannot be read. */
export function listDocs(project: string): ProjectDocs | undefined {
  try {
    const { roadmap, tasks, explorations, ditched, manifestPaths } = loadConfig(project);
    const standard = (name: Standard) =>
      path.join(
        project,
        manifestPaths.find(({ block, key }) => block === 'standards' && key === name)?.value ||
          STANDARD_DOCS[name],
      );
    const items = numbered(roadmap)
      .reverse()
      .flatMap(({ name, number }) => {
        const document = path.join(roadmap, name, 'README.md');
        const design = path.join(roadmap, name, 'design.html');
        return existsSync(document)
          ? [
              {
                ...listed(document, number),
                design: existsSync(design) ? design : undefined,
                tasks: filesIn(path.join(tasks, name)),
              },
            ]
          : [];
      });
    return {
      items,
      artifact: designArtifact(standard('design'), items),
      standards: STANDARDS.map(standard)
        .filter((file) => existsSync(file))
        .map((file) => listed(file)),
      explorations: filesIn(explorations),
      ditched: filesIn(ditched),
      prompts: filesIn(path.join(project, PROMPTS)).reverse(),
    };
  } catch {
    return undefined;
  }
}
