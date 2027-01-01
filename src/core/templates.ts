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
/** The files that the page of `msg dashboard` loads, as the build leaves them. */
export const DASHBOARD_DIR = join(ROOT, 'dist', 'dashboard');

export const SKILLS_DIR = join(PLUGIN, 'skills');
const PROJECT_DIR = join(TEMPLATES, 'project');
const STANDARDS_DIR = join(TEMPLATES, 'standards');
const ITEMS_DIR = join(TEMPLATES, 'items');
const BUILD_DIR = join(TEMPLATES, 'build');
/** The page `msg guide` opens. */
export const GUIDE = join(TEMPLATES, 'guide.html');
export const HOOKS_DIR = join(PLUGIN, 'hooks');
export const AGENTS_DIR = join(PLUGIN, 'agents');

export function readProjectTemplate(name: string): string {
  return readFileSync(join(PROJECT_DIR, name), 'utf8');
}

/** The template of a standards doc, with every variant in it: `naming`, `stack`. */
export function readStandardTemplate(name: string): string {
  return readFileSync(join(STANDARDS_DIR, `${name}.md`), 'utf8');
}

/** The standards doc of a project that writes its own rules. */
export function readStandardStub(name: string): string {
  return readFileSync(join(STANDARDS_DIR, 'empty', `${name}.md`), 'utf8');
}

/** The template of a roadmap item msg writes whole, with every variant in it: `first-item`. */
export function readItemTemplate(name: string): string {
  return readFileSync(join(ITEMS_DIR, `${name}.md`), 'utf8');
}

/** The template of the prompt `msg build` writes for an agent: `implement`, `verify`, `cleanup`. */
export function readBuildTemplate(name: string): string {
  return readFileSync(join(BUILD_DIR, `${name}.md`), 'utf8');
}
