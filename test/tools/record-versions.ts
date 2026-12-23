// Run as `npm run record-versions`. Needs the git history of this repository,
// so it is for the maintainer only.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { format, resolveConfig } from 'prettier';

import { normalise } from '../../src/core/classify';
import { markersFor } from '../../src/core/description';
import { getHarness, HARNESSES } from '../../src/core/harness';
import { type Fingerprint, hashText } from '../../src/core/released';
import { ENGINE_SRC, PROJECT_DIR, TEMPLATES } from '../../src/core/templates';

const ROOT = dirname(TEMPLATES);
const RECORD_FILE = join(ROOT, 'src', 'core', 'releasedVersions.json');

/** msg's section of a text, markers included, or null when the text has no marker pair. */
export function sectionOf(path: string, text: string): string | null {
  const [START, END] = markersFor(path);
  const content = normalise(text);
  const from = content.indexOf(START);
  const to = content.indexOf(END, from + START.length);
  return from === -1 || to === -1 ? null : content.slice(from, to + END.length);
}

export function fingerprint(text: string): Fingerprint {
  const [before, after] = text.split('{{areas}}');
  if (after === undefined) return hashText(text);
  const part = (value: string) => ({ length: value.length, sha256: hashText(value) });
  return { before: part(before!), after: part(after) };
}

/** Add each version's fingerprint to its path's list and give the text of the record file. */
export async function addVersions(
  record: Readonly<Record<string, readonly Fingerprint[]>>,
  versions: Readonly<Record<string, readonly string[]>>,
): Promise<string> {
  const next = { ...record };
  for (const [path, texts] of Object.entries(versions)) {
    const all = [...(next[path] ?? []), ...texts.map(fingerprint)];
    next[path] = [...new Map(all.map((entry) => [JSON.stringify(entry), entry])).values()];
  }
  const options = await resolveConfig(RECORD_FILE);
  return format(JSON.stringify(next, null, 2), { ...options, filepath: RECORD_FILE });
}

/** Every committed version of a file, oldest first, then the one in the working tree. */
function history(source: string): string[] {
  const path = relative(ROOT, source);
  const git = (...args: string[]) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' });
  const commits = git('log', '--reverse', '--diff-filter=d', '--format=%H', '--', path);
  return [
    ...commits
      .split('\n')
      .filter(Boolean)
      .map((commit) => git('show', `${commit}:${path}`)),
    readFileSync(source, 'utf8'),
  ];
}

async function main(): Promise<void> {
  const versions: Record<string, string[]> = {};
  for (const name of HARNESSES) {
    const { hooks, hookDirectory, renderText } = getHarness(name);
    for (const hook of hooks) {
      versions[`${hookDirectory}/${hook.filename}`] = history(hook.source).map(renderText);
    }
  }
  versions['scripts/roadmap-sync.mjs'] = history(ENGINE_SRC);

  const sections = (path: string, texts: readonly string[]) =>
    texts.map((text) => sectionOf(path, text)).filter((section) => section !== null);
  const block = history(join(PROJECT_DIR, 'claude-block.md'));
  for (const name of HARNESSES) {
    const { instructionsPath, renderText } = getHarness(name);
    versions[instructionsPath] = sections(instructionsPath, block.map(renderText));
  }
  versions['Makefile'] = sections('Makefile', history(join(PROJECT_DIR, 'Makefile.block')));

  const record = JSON.parse(readFileSync(RECORD_FILE, 'utf8'));
  writeFileSync(RECORD_FILE, await addVersions(record, versions));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
