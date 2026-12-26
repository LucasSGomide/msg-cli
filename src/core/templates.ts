import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

/**
 * Walk up to the package root rather than counting `../` hops. This module sits
 * two levels down in the repo (`src/core/`) but one level down in the published
 * tarball, where the bundler has flattened it into `dist/cli.js` — a fixed
 * relative path is correct in exactly one of those.
 *
 * templates/ is resolved at runtime and never bundled: the payload has to land
 * on disk byte-identical to what ships.
 */
function findPackageRoot(): string {
  let dir = dirname(fileURLToPath(import.meta.url));
  for (;;) {
    if (existsSync(join(dir, 'package.json')) && existsSync(join(dir, 'templates'))) return dir;
    const parent = dirname(dir);
    if (parent === dir) {
      throw new Error('could not locate the msg-cli package root holding templates/');
    }
    dir = parent;
  }
}

const ROOT = findPackageRoot();
const TEMPLATES = join(ROOT, 'templates');
const PLUGIN = join(ROOT, 'plugin');

export const SKILLS_DIR = join(PLUGIN, 'skills');
export const DOCS_DIR = join(TEMPLATES, 'docs');
const PROJECT_DIR = join(TEMPLATES, 'project');
export const HOOKS_DIR = join(PLUGIN, 'hooks');
export const AGENTS_DIR = join(PLUGIN, 'agents');
export const BRANCH_GUARD_PRE_SRC = join(HOOKS_DIR, 'branch-guard-pre.sh');
export const ACCEPTANCE_GATE_SRC = join(HOOKS_DIR, 'acceptance-criteria-gate.sh');
export const RETIRE_BREAKDOWN_SRC = join(HOOKS_DIR, 'retire-breakdown-post.sh');

export function readProjectTemplate(name: string): string {
  return readFileSync(join(PROJECT_DIR, name), 'utf8');
}

export function readDocTemplate(name: string): string {
  return readFileSync(join(DOCS_DIR, name), 'utf8');
}
