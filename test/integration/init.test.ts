import { spawnSync } from 'node:child_process';
import {
  appendFileSync,
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, describe, expect, it } from 'vitest';

import { check } from '../../src/commands/check';
import { AREAS } from '../../src/core/areas';
import type { Recorder } from '../../src/core/fs';
import { scaffold } from '../../src/core/scaffold';
import { areasForShape, type Shape } from '../../src/core/shapes';
import { readDocTemplate, readProjectTemplate } from '../../src/core/templates';
import { TIERS } from '../../src/core/tiers';

const VERSION = '9.9.9';
const dirs: string[] = [];

function project(): string {
  const dir = mkdtempSync(join(tmpdir(), 'msg-init-'));
  dirs.push(dir);
  return dir;
}

function write(root: string, shape: Shape, seed: boolean, auth = true): Recorder {
  return scaffold({ root, areas: areasForShape(shape, auth), seed, version: VERSION });
}

function listFiles(root: string): string[] {
  const found: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir).sort()) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else found.push(relative(root, path).split('\\').join('/'));
    }
  };
  walk(root);
  return found.sort();
}

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('scaffold', () => {
  it('writes a manifest with the version and no dropped blocks', () => {
    const root = project();
    write(root, 'api', false);
    const manifest = readFileSync(join(root, 'project.yml'), 'utf8');

    expect(manifest).toContain(`msg_version: ${VERSION}`);
    expect(manifest).toContain('  Back-end: docs/architecture-api.md');
    expect(manifest).toContain('  API stack: docs/stack-api.md');
    expect(manifest).toContain('  Naming: docs/naming.md');
    // Dropped deliberately: both were convention pretending to be config.
    expect(manifest).not.toContain('commands:');
    expect(manifest).not.toContain('skills:');
    expect(manifest).not.toContain('vcs:');
  });

  it('points the make targets at node, not python', () => {
    const makefile = readProjectTemplate('Makefile.block');

    expect(makefile).toContain('node scripts/roadmap-sync.mjs');
    expect(makefile).not.toContain('python');
    expect(makefile).not.toContain('project-check');
  });

  it('leaves rule docs as stubs without seed', () => {
    const root = project();
    write(root, 'docs-only', false);

    const design = readFileSync(join(root, 'docs/design.md'), 'utf8');
    expect(design).toContain('# Design rules');
    expect(design).toContain('Nothing here yet.');
  });

  it('copies the opinionated defaults byte-for-byte with seed', () => {
    const root = project();
    write(root, 'docs-only', true);

    expect(readFileSync(join(root, 'docs/design.md'), 'utf8')).toBe(readDocTemplate('design.md'));
    expect(readFileSync(join(root, 'docs/naming.md'), 'utf8')).toBe(readDocTemplate('naming.md'));
  });

  it('never overwrites a file the project already had', () => {
    const root = project();
    mkdirSync(join(root, 'docs'), { recursive: true });
    writeFileSync(join(root, 'docs/design.md'), 'MINE\n', 'utf8');

    const result = write(root, 'docs-only', true);

    expect(readFileSync(join(root, 'docs/design.md'), 'utf8')).toBe('MINE\n');
    expect(result.changes).toContainEqual({ path: 'docs/design.md', action: 'kept' });
  });

  it('scaffolds docs/requirements.md with the table header row and no data rows', () => {
    const root = project();
    write(root, 'docs-only', false);
    const requirements = readFileSync(join(root, 'docs/requirements.md'), 'utf8');

    expect(requirements).toContain(
      '| Module | Feature | User Need Code | User Need Details | Functional Requirement Code | Functional Requirement Details | Addition Date |',
    );
    expect(requirements).not.toMatch(/\| UN\.\d/);
  });

  it('never overwrites an existing docs/requirements.md', () => {
    const root = project();
    mkdirSync(join(root, 'docs'), { recursive: true });
    writeFileSync(join(root, 'docs/requirements.md'), 'MINE\n', 'utf8');

    const result = write(root, 'docs-only', false);

    expect(readFileSync(join(root, 'docs/requirements.md'), 'utf8')).toBe('MINE\n');
    expect(result.changes).toContainEqual({ path: 'docs/requirements.md', action: 'kept' });
  });

  it('leaves the auth doc out when it is declined, and nothing else', () => {
    const withAuth = project();
    const without = project();

    write(withAuth, 'api', true);
    write(without, 'api', true, false);

    expect(listFiles(withAuth)).toContain('docs/auth.md');
    expect(listFiles(without)).toEqual(listFiles(withAuth).filter((f) => f !== 'docs/auth.md'));
    expect(readFileSync(join(without, 'project.yml'), 'utf8')).not.toContain('Auth:');
  });

  it('keeps the seeded stack docs free of auth when it is declined', () => {
    const root = project();
    write(root, 'both', true, false);

    for (const doc of [
      'stack-api.md',
      'stack-web.md',
      'architecture-api.md',
      'architecture-web.md',
    ]) {
      const text = readFileSync(join(root, 'docs', doc), 'utf8');
      expect(text, doc).not.toMatch(/Better Auth|use-session|auth-client|getSession/);
    }
  });
});

describe('check', () => {
  it('passes on a freshly scaffolded project', () => {
    const root = project();
    write(root, 'both', false);

    const result = check(root);
    expect(result.code).toBe(0);
    expect(result.out.join('\n')).toContain('project.yml is consistent');
  });

  it('gives the tasks README a table once the first breakdown is written', () => {
    const root = project();
    write(root, 'docs-only', false);
    const header = '**Depends on:** — · **Status:** not-started · **Estimate:** 1';
    for (const folder of ['docs/roadmap/01-first', 'docs/tasks/01-first']) {
      mkdirSync(join(root, folder), { recursive: true });
    }
    writeFileSync(join(root, 'docs/roadmap/01-first/README.md'), `# 01 — First\n\n${header}\n`);
    writeFileSync(
      join(root, 'docs/tasks/01-first/README.md'),
      '# 01 — First\n\n| # | Task |\n|---|---|\n',
    );
    writeFileSync(
      join(root, 'docs/tasks/01-first/01-slice.md'),
      '# 01 — Slice\n\n**Scope:** docs · **Depends on:** —\n\n## Acceptance criteria\n\n- [ ] one\n',
    );

    const engine = join(root, 'scripts/roadmap-sync.mjs');
    mkdirSync(join(root, 'scripts'));
    copyFileSync(
      fileURLToPath(new URL('../../templates/scripts/roadmap-sync.mjs', import.meta.url)),
      engine,
    );
    const result = spawnSync(process.execPath, [engine], { cwd: root, encoding: 'utf8' });

    expect(`${result.stdout}${result.stderr}`).not.toContain('error');
    expect(result.status).toBe(0);
    const readme = readFileSync(join(root, 'docs/tasks/README.md'), 'utf8');
    expect(readme).toContain('| [01](01-first/) | First | 1 | 0/1 | not-started |');
    expect(readme).not.toContain('No breakdown is open');
  });

  it('fails and names the path when a doc is deleted', () => {
    const root = project();
    write(root, 'api', false);
    rmSync(join(root, 'docs/stack-api.md'));

    const result = check(root);
    expect(result.code).toBe(1);
    expect(result.out.join('\n')).toContain('areas.API stack -> docs/stack-api.md  MISSING');
  });

  it('fails when there is no manifest at all', () => {
    const root = project();

    const result = check(root);
    expect(result.code).toBe(1);
    expect(result.out).toEqual([]);
    expect(result.err).toEqual([
      `error: no project.yml in ${root} — run msg check from a folder that holds one, or pass --root <dir>`,
    ]);
  });

  it('prints the recorded version in the two-space report format', () => {
    const root = project();
    write(root, 'api', false);

    const result = check(root);
    expect(result.code).toBe(0);
    expect(result.out).toContain(`  msg_version -> ${VERSION}`);
  });

  it('fails and names requirementsFile when docs/requirements.md is deleted', () => {
    const root = project();
    write(root, 'docs-only', false);
    rmSync(join(root, 'docs/requirements.md'));

    const result = check(root);
    expect(result.code).toBe(1);
    expect(result.out.join('\n')).toContain('requirementsFile -> docs/requirements.md  MISSING');
  });

  it('says so when the manifest records no version', () => {
    const root = project();
    write(root, 'api', false);
    const manifest = readFileSync(join(root, 'project.yml'), 'utf8');
    writeFileSync(join(root, 'project.yml'), manifest.replace(/^msg_version:.*$/m, ''), 'utf8');

    expect(check(root).out).toContain('  msg_version -> not recorded');
  });

  it('passes a project with no role agent files, without listing them', () => {
    const root = project();
    write(root, 'docs-only', false);

    const result = check(root);
    expect(result.code).toBe(0);
    expect(result.out.filter((line) => line.startsWith('  agents.'))).toEqual([]);
    expect(result.out).toContain('  project.yml is consistent');
  });

  it('prints the autopilot models of every recorded harness', () => {
    const root = project();
    write(root, 'docs-only', false);
    appendFileSync(join(root, 'project.yml'), 'harnesses: [claude, codex]\n');

    const out = check(root).out.join('\n');
    for (const harness of ['claude', 'codex']) {
      for (const tier of TIERS) expect(out).toContain(`  autopilot.${harness}.${tier} -> `);
    }
  });
});

describe('check and the autopilot block', () => {
  it('prints the defaults in force when the manifest has no block', () => {
    const root = project();
    write(root, 'docs-only', false);

    const result = check(root);
    expect(result.code).toBe(0);
    expect(result.out).toContain('  autopilot -> not set, defaults apply');
    expect(result.out).toContain('  autopilot.claude.light -> haiku (default)');
    expect(result.out).toContain('  autopilot.checks -> none (default)');
    expect(result.out).toContain('  autopilot.ending -> leave-branches (default)');
    expect(result.out).toContain('  autopilot.manualChecks -> report (default)');
    expect(result.out.join('\n')).not.toContain('autopilot.codex');
  });

  it('prints what a readable block sets, beside the defaults it leaves', () => {
    const root = project();
    write(root, 'docs-only', false);
    const path = join(root, 'project.yml');
    writeFileSync(
      path,
      `${readFileSync(path, 'utf8')}\nautopilot:\n  claude.heavy: fable\n  checks: [npm test, npm run typecheck]\n`,
      'utf8',
    );

    const result = check(root);
    expect(result.code).toBe(0);
    expect(result.out).toContain('  autopilot -> set');
    expect(result.out).toContain('  autopilot.claude.heavy -> fable');
    expect(result.out).toContain('  autopilot.claude.standard -> sonnet (default)');
    expect(result.out).toContain('  autopilot.checks -> npm test · npm run typecheck');
  });

  it('fails and names every problem in a block it cannot read', () => {
    const root = project();
    write(root, 'docs-only', false);
    const path = join(root, 'project.yml');
    writeFileSync(
      path,
      `${readFileSync(path, 'utf8')}\nautopilot:\n  ending: push\n  claude.huge: opus\n`,
      'utf8',
    );

    const result = check(root);
    expect(result.code).toBe(1);
    expect(result.out).toContain('  autopilot -> UNREADABLE');
    const err = result.err.join('\n');
    expect(err).toContain('the `autopilot` block in project.yml cannot be read');
    expect(err).toContain("unknown ending 'push'");
    expect(err).toContain("unknown tier 'huge'");
  });

  it('is never written, reformatted or healed into a manifest by scaffold', () => {
    const root = project();
    write(root, 'docs-only', false);
    const path = join(root, 'project.yml');
    expect(readFileSync(path, 'utf8')).not.toContain('autopilot');

    const withBlock = `${readFileSync(path, 'utf8')}\nautopilot:   # mine\n    ending:   fast-forward\n`;
    writeFileSync(path, withBlock, 'utf8');
    write(root, 'docs-only', false);

    expect(readFileSync(path, 'utf8')).toBe(withBlock);
  });
});

describe('the area registry', () => {
  // Without this, a seeded scaffold for a shape covering that area crashes at
  // runtime with ENOENT instead of failing here.
  it('has a seed file on disk for every area', () => {
    for (const [slug, area] of Object.entries(AREAS)) {
      expect(() => readDocTemplate(area.seed), `${slug} seed ${area.seed}`).not.toThrow();
    }
  });

  it('maps every area to a distinct doc', () => {
    const docs = Object.values(AREAS).map((a) => a.doc);
    expect(new Set(docs).size).toBe(docs.length);
  });
});
