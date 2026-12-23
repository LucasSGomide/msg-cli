// Run as `npm run record-versions`. Needs the git history of this repository,
// so it is for the maintainer only.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { getHarness, HARNESSES } from '../../src/core/harness';
import { hashText } from '../../src/core/released';
import { ENGINE_SRC, TEMPLATES } from '../../src/core/templates';

/** Add each version's hash to its path's list and give the text of the record file. */
export function addVersions(
  record: Readonly<Record<string, readonly string[]>>,
  versions: Readonly<Record<string, readonly string[]>>,
): string {
  const next = { ...record };
  for (const [path, texts] of Object.entries(versions)) {
    next[path] = [...new Set([...(next[path] ?? []), ...texts.map(hashText)])];
  }
  return `${JSON.stringify(next, null, 2)}\n`;
}

const ROOT = dirname(TEMPLATES);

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

function main(): void {
  const versions: Record<string, string[]> = {};
  for (const name of HARNESSES) {
    const { hooks, hookDirectory, renderText } = getHarness(name);
    for (const hook of hooks) {
      versions[`${hookDirectory}/${hook.filename}`] = history(hook.source).map(renderText);
    }
  }
  versions['scripts/roadmap-sync.mjs'] = history(ENGINE_SRC);

  const file = join(ROOT, 'src', 'core', 'releasedVersions.json');
  writeFileSync(file, addVersions(JSON.parse(readFileSync(file, 'utf8')), versions));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
