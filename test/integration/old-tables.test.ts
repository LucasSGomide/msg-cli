import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { planningProject, type PlanningProject } from '../tools/planning-project';

let shop: PlanningProject;

beforeEach(async () => {
  shop = await planningProject();
});

afterEach(() => shop.remove());

/** The commands of "Move to this version" that remove the old table files. */
function commands(): string {
  const readme = readFileSync(join(__dirname, '../../README.md'), 'utf8');
  const part = readme.split('## 10. Move to this version')[1]!.split('\n## ')[0]!;
  const blocks = [...part.matchAll(/^```sh\n(.*?)^```$/gms)].map((match) => match[1]!);
  return blocks.find((block) => block.includes('git rm')) ?? '';
}

describe('the commands that remove the old table files', () => {
  it('remove and commit each one that is there, and keep every other README.md', () => {
    const tables = ['docs/roadmap/README.md', 'docs/tasks/README.md', 'docs/tasks/01-a/README.md'];
    const kept = ['docs/roadmap/01-a/README.md', 'docs/prompts/README.md'];
    for (const path of [...tables, ...kept]) shop.write(path, `${path}\n`);
    shop.git(shop.home, 'add', '.');
    shop.git(shop.home, 'commit', '--quiet', '--message', 'old files');
    // One was changed by hand, and not committed.
    shop.write('docs/roadmap/README.md', 'a note\n');

    execFileSync('sh', ['-e', '-c', commands()], { cwd: shop.project, stdio: 'pipe' });

    expect(tables.filter((path) => existsSync(join(shop.project, path)))).toEqual([]);
    expect(kept.map((path) => shop.read(path))).toEqual(kept.map((path) => `${path}\n`));
    expect(shop.git(shop.home, 'status', '--porcelain')).toBe('');
  });
});
