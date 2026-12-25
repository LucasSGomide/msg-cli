import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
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

import { afterEach, describe, expect, it } from 'vitest';

import { addArea } from '../../src/commands/add-area';
import { check } from '../../src/commands/check';
import { init } from '../../src/commands/init';
import { AREAS } from '../../src/core/areas';
import { readDocTemplate } from '../../src/core/templates';
import { TIERS } from '../../src/core/tiers';

const VERSION = '9.9.9';
const dirs: string[] = [];

function project(): string {
  const dir = mkdtempSync(join(tmpdir(), 'msg-init-'));
  dirs.push(dir);
  // A root marker, so the vendored engine resolves this dir and not a temp
  // ancestor, and so findAncestorManifest has a realistic tree to walk.
  mkdirSync(join(dir, '.git'), { recursive: true });
  return dir;
}

function listFiles(root: string): string[] {
  const found: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir).sort()) {
      if (name === '.git') continue;
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else found.push(relative(root, path).split('\\').join('/'));
    }
  };
  walk(root);
  return found.sort();
}

function hashTree(root: string): Map<string, string> {
  const hashes = new Map<string, string>();
  for (const file of listFiles(root)) {
    hashes.set(
      file,
      createHash('sha256')
        .update(readFileSync(join(root, file)))
        .digest('hex'),
    );
  }
  return hashes;
}

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('init', () => {
  it('scaffolds the full tree for --shape both', async () => {
    const root = project();
    const result = await init({ root, shape: 'both', seed: false }, VERSION);

    expect(result.code).toBe(0);
    expect(listFiles(root)).toEqual([
      '.claude/agents/msg-breakdown-reviewer.md',
      '.claude/agents/msg-cleaner.md',
      '.claude/agents/msg-implementer.md',
      '.claude/agents/msg-review-agent.md',
      '.claude/agents/msg-verifier.md',
      '.claude/hooks/acceptance-criteria-gate.sh',
      '.claude/hooks/branch-guard-post.sh',
      '.claude/hooks/branch-guard-pre.sh',
      '.claude/hooks/retire-breakdown-post.sh',
      '.claude/settings.json',
      '.claude/skills/msg-address-review/SKILL.md',
      '.claude/skills/msg-address-review/judge-brief.md',
      '.claude/skills/msg-address-review/review.mjs',
      '.claude/skills/msg-address-review/reviewer-brief.md',
      '.claude/skills/msg-address-review/scout-brief.md',
      '.claude/skills/msg-address-review/validator-brief.md',
      '.claude/skills/msg-api-contracts/SKILL.md',
      '.claude/skills/msg-autopilot/SKILL.md',
      '.claude/skills/msg-autopilot/brief-template.md',
      '.claude/skills/msg-brainstorm/SKILL.md',
      '.claude/skills/msg-code-review/SKILL.md',
      '.claude/skills/msg-code-review/review.mjs',
      '.claude/skills/msg-code-review/reviewer-brief.md',
      '.claude/skills/msg-code-review/scout-brief.md',
      '.claude/skills/msg-code-review/validator-brief.md',
      '.claude/skills/msg-commit/SKILL.md',
      '.claude/skills/msg-docs-adapt/SKILL.md',
      '.claude/skills/msg-grill-me/SKILL.md',
      '.claude/skills/msg-pre-roadmap/SKILL.md',
      '.claude/skills/msg-roadmap-plan-item/SKILL.md',
      '.claude/skills/msg-roadmap-sync/SKILL.md',
      '.claude/skills/msg-roadmap-task-breakdown/SKILL.md',
      '.claude/skills/msg-roadmap-task-review/SKILL.md',
      '.claude/skills/msg-sequence-diagrams/SKILL.md',
      '.claude/skills/msg-setup/SKILL.md',
      '.claude/skills/msg-stack-review/SKILL.md',
      '.claude/skills/msg-stack-review/review.mjs',
      '.claude/skills/msg-stack-review/reviewer-brief.md',
      '.claude/skills/msg-stack-review/scout-brief.md',
      '.claude/skills/msg-stack-review/stack-brief.md',
      '.claude/skills/msg-stack-review/validator-brief.md',
      '.claude/skills/msg-wireframes/SKILL.md',
      '.claude/skills/msg-write-prompt-slides/SKILL.md',
      '.claude/skills/msg-write-prompt/SKILL.md',
      'CLAUDE.md',
      'Makefile',
      'docs/architecture-api.md',
      'docs/architecture-web.md',
      'docs/auth.md',
      'docs/design.md',
      'docs/ditched/README.md',
      'docs/explorations/README.md',
      'docs/naming.md',
      'docs/prompts/README.md',
      'docs/requirements.md',
      'docs/roadmap/README.md',
      'docs/stack-api.md',
      'docs/stack-web.md',
      'docs/tasks/README.md',
      'project.yml',
      'scripts/roadmap-sync.mjs',
    ]);
  });

  it('writes a manifest with the version and no dropped blocks', async () => {
    const root = project();
    await init({ root, shape: 'api', seed: false }, VERSION);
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

  it('points the make targets at node, not python', async () => {
    const root = project();
    await init({ root, shape: 'docs-only', seed: false }, VERSION);
    const makefile = readFileSync(join(root, 'Makefile'), 'utf8');

    expect(makefile).toContain('node scripts/roadmap-sync.mjs');
    expect(makefile).not.toContain('python');
    expect(makefile).not.toContain('project-check');
  });

  it('leaves rule docs as stubs without --seed', async () => {
    const root = project();
    await init({ root, shape: 'docs-only', seed: false }, VERSION);

    const design = readFileSync(join(root, 'docs/design.md'), 'utf8');
    expect(design).toContain('# Design rules');
    expect(design).toContain('Nothing here yet.');
  });

  it('copies the opinionated defaults byte-for-byte with --seed', async () => {
    const root = project();
    await init({ root, areas: 'design,naming', seed: true }, VERSION);

    expect(readFileSync(join(root, 'docs/design.md'), 'utf8')).toBe(readDocTemplate('design.md'));
    expect(readFileSync(join(root, 'docs/naming.md'), 'utf8')).toBe(readDocTemplate('naming.md'));
  });

  it('is idempotent — a second run changes no byte', async () => {
    const root = project();
    await init({ root, shape: 'both', seed: false }, VERSION);
    const before = hashTree(root);

    const second = await init({ root, shape: 'both', seed: false }, VERSION);

    expect(second.out.join('\n')).toContain('nothing to do');
    expect(hashTree(root)).toEqual(before);
  });

  it('never overwrites a file the project already had', async () => {
    const root = project();
    mkdirSync(join(root, 'docs'), { recursive: true });
    writeFileSync(join(root, 'docs/design.md'), 'MINE\n', 'utf8');

    const result = await init({ root, areas: 'design,naming', seed: true }, VERSION);

    expect(readFileSync(join(root, 'docs/design.md'), 'utf8')).toBe('MINE\n');
    expect(result.out.join('\n')).toContain('kept    docs/design.md (yours)');
  });

  it('scaffolds docs/requirements.md with the table header row and no data rows, once', async () => {
    const root = project();
    await init({ root, shape: 'docs-only', seed: false }, VERSION);
    const requirements = readFileSync(join(root, 'docs/requirements.md'), 'utf8');

    expect(requirements).toContain(
      '| Module | Feature | User Need Code | User Need Details | Functional Requirement Code | Functional Requirement Details | Addition Date |',
    );
    expect(requirements).not.toMatch(/\| UN\.\d/);

    const second = await init({ root, shape: 'docs-only', seed: false }, VERSION);
    expect(second.out.join('\n')).toContain('kept    docs/requirements.md (yours)');
    expect(readFileSync(join(root, 'docs/requirements.md'), 'utf8')).toBe(requirements);
  });

  it('never overwrites an existing docs/requirements.md', async () => {
    const root = project();
    mkdirSync(join(root, 'docs'), { recursive: true });
    writeFileSync(join(root, 'docs/requirements.md'), 'MINE\n', 'utf8');

    const result = await init({ root, shape: 'docs-only', seed: false }, VERSION);

    expect(readFileSync(join(root, 'docs/requirements.md'), 'utf8')).toBe('MINE\n');
    expect(result.out.join('\n')).toContain('kept    docs/requirements.md (yours)');
  });

  it('appends to an existing Makefile rather than clobbering it', async () => {
    const root = project();
    writeFileSync(join(root, 'Makefile'), 'build:\n\techo hi\n', 'utf8');

    await init({ root, shape: 'docs-only', seed: false }, VERSION);
    const makefile = readFileSync(join(root, 'Makefile'), 'utf8');

    expect(makefile).toContain('build:');
    expect(makefile).toContain('roadmap-sync:');
  });

  it('appends a delimited block to an existing CLAUDE.md', async () => {
    const root = project();
    writeFileSync(join(root, 'CLAUDE.md'), '# My rules\n\nDo the thing.\n', 'utf8');

    await init({ root, shape: 'docs-only', seed: false }, VERSION);
    const claude = readFileSync(join(root, 'CLAUDE.md'), 'utf8');

    expect(claude).toContain('Do the thing.');
    expect(claude).toContain('<!-- msg-roadmap:start -->');
    expect(claude).toContain('<!-- msg-roadmap:end -->');
    expect(claude).toContain('**Design** — `docs/design.md`');
  });

  it('warns when an ancestor already holds a manifest', async () => {
    const parent = project();
    writeFileSync(join(parent, 'project.yml'), 'areas:\n', 'utf8');
    const nested = join(parent, 'packages', 'api');
    mkdirSync(nested, { recursive: true });

    const result = await init({ root: nested, shape: 'api', seed: false }, VERSION);

    expect(result.out.join('\n')).toContain('warning a project.yml already exists');
  });

  it('leaves the auth doc out with --no-auth, and nothing else', async () => {
    const withAuth = project();
    const without = project();

    await init({ root: withAuth, shape: 'api', seed: true }, VERSION);
    const result = await init({ root: without, shape: 'api', auth: false, seed: true }, VERSION);

    expect(listFiles(withAuth)).toContain('docs/auth.md');
    expect(listFiles(without)).toEqual(listFiles(withAuth).filter((f) => f !== 'docs/auth.md'));
    expect(readFileSync(join(without, 'project.yml'), 'utf8')).not.toContain('Auth:');
    expect(result.out.join('\n')).toContain('auth    not included');
  });

  it('includes auth by default for a shape that can have one', async () => {
    const root = project();
    const result = await init({ root, shape: 'web', seed: false }, VERSION);

    expect(listFiles(root)).toContain('docs/auth.md');
    expect(readFileSync(join(root, 'project.yml'), 'utf8')).toContain('  Auth: docs/auth.md');
    expect(result.out.join('\n')).toContain('auth    included');
  });

  it('says nothing about auth for docs-only', async () => {
    const root = project();
    const result = await init({ root, shape: 'docs-only', seed: false }, VERSION);

    expect(listFiles(root)).not.toContain('docs/auth.md');
    expect(result.out.join('\n')).not.toContain('auth ');
  });

  it('keeps the seeded stack docs free of auth when it is declined', async () => {
    const root = project();
    await init({ root, shape: 'both', auth: false, seed: true }, VERSION);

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

  it('rejects --auth alongside --areas, which already says it', async () => {
    const root = project();
    await expect(init({ root, areas: 'design,naming', auth: true }, VERSION)).rejects.toThrow(
      /cannot be combined with --areas/,
    );
  });

  it('rejects an auth flag for docs-only', async () => {
    const root = project();
    await expect(init({ root, shape: 'docs-only', auth: false }, VERSION)).rejects.toThrow(
      /means nothing for --shape docs-only/,
    );
  });

  it('rejects an unknown shape', async () => {
    const root = project();
    await expect(init({ root, shape: 'mobile', seed: false }, VERSION)).rejects.toThrow(
      /unknown shape 'mobile'/,
    );
  });

  it('rejects an unknown area', async () => {
    const root = project();
    await expect(init({ root, areas: 'back-end,mobile', seed: false }, VERSION)).rejects.toThrow(
      /unknown area\(s\) mobile/,
    );
  });
});

describe('init --shape skills-only', () => {
  it('writes only the picked skills, nothing else', async () => {
    const root = project();
    const result = await init({ root, shape: 'skills-only', skills: 'msg-grill-me' }, VERSION);

    expect(result.code).toBe(0);
    expect(listFiles(root)).toEqual(['.claude/skills/msg-grill-me/SKILL.md']);
    expect(result.out.join('\n')).toContain('shape   skills-only');
    expect(result.out.join('\n')).toContain('skills  msg-grill-me');
  });

  it('accepts more than one skill', async () => {
    const root = project();
    await init({ root, shape: 'skills-only', skills: 'msg-grill-me,msg-write-prompt' }, VERSION);

    expect(listFiles(root)).toEqual([
      '.claude/skills/msg-grill-me/SKILL.md',
      '.claude/skills/msg-write-prompt/SKILL.md',
    ]);
  });

  it('rejects a skill that is not portable', async () => {
    const root = project();
    await expect(
      init({ root, shape: 'skills-only', skills: 'msg-setup' }, VERSION),
    ).rejects.toThrow(/unknown skill\(s\) msg-setup/);
  });

  it('rejects an empty --skills list', async () => {
    const root = project();
    await expect(init({ root, shape: 'skills-only', skills: '' }, VERSION)).rejects.toThrow(
      /--skills was empty/,
    );
  });

  it('requires --skills when not interactive', async () => {
    const root = project();
    await expect(init({ root, shape: 'skills-only' }, VERSION)).rejects.toThrow(
      /--shape skills-only needs --skills/,
    );
  });

  it('rejects --skills combined with --areas', async () => {
    const root = project();
    await expect(init({ root, areas: 'naming', skills: 'msg-grill-me' }, VERSION)).rejects.toThrow(
      /--skills cannot be combined with --areas/,
    );
  });

  it('rejects --skills for a different shape', async () => {
    const root = project();
    await expect(init({ root, shape: 'api', skills: 'msg-grill-me' }, VERSION)).rejects.toThrow(
      /--skills only applies to --shape skills-only/,
    );
  });

  it('rejects --auth for skills-only', async () => {
    const root = project();
    await expect(
      init({ root, shape: 'skills-only', skills: 'msg-grill-me', auth: false }, VERSION),
    ).rejects.toThrow(/--auth\/--no-auth means nothing for --shape skills-only/);
  });

  it('rejects --seed for skills-only', async () => {
    const root = project();
    await expect(
      init({ root, shape: 'skills-only', skills: 'msg-grill-me', seed: true }, VERSION),
    ).rejects.toThrow(/--seed\/--no-seed means nothing for --shape skills-only/);
  });

  it('is idempotent — a second run reports nothing to do', async () => {
    const root = project();
    await init({ root, shape: 'skills-only', skills: 'msg-grill-me' }, VERSION);
    const second = await init({ root, shape: 'skills-only', skills: 'msg-grill-me' }, VERSION);

    expect(second.out.join('\n')).toContain('nothing to do');
  });

  it('never writes project.yml, docs/, or CLAUDE.md', async () => {
    const root = project();
    await init({ root, shape: 'skills-only', skills: 'msg-grill-me,msg-write-prompt' }, VERSION);

    for (const path of ['project.yml', 'CLAUDE.md', 'Makefile', 'docs']) {
      expect(listFiles(root).some((f) => f === path || f.startsWith(`${path}/`))).toBe(false);
    }
  });
});

describe('check', () => {
  it('passes on a freshly scaffolded project', async () => {
    const root = project();
    await init({ root, shape: 'both', seed: false }, VERSION);

    const result = check(root);
    expect(result.code).toBe(0);
    expect(result.out.join('\n')).toContain('project.yml is consistent');
  });

  it('gives the tasks README a table once the first breakdown is written', async () => {
    const root = project();
    await init({ root, shape: 'docs-only', seed: false }, VERSION);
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
    const result = spawnSync(process.execPath, [engine], { cwd: root, encoding: 'utf8' });

    expect(`${result.stdout}${result.stderr}`).not.toContain('error');
    expect(result.status).toBe(0);
    const readme = readFileSync(join(root, 'docs/tasks/README.md'), 'utf8');
    expect(readme).toContain('| [01](01-first/) | First | 1 | 0/1 | not-started |');
    expect(readme).not.toContain('No breakdown is open');
  });

  it('fails and names the path when a doc is deleted', async () => {
    const root = project();
    await init({ root, shape: 'api', seed: false }, VERSION);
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

  // `uninstall` refuses on a version mismatch, so the recorded version has to be
  // one command away before anything is deleted.
  it('prints the recorded version in the two-space report format', async () => {
    const root = project();
    await init({ root, shape: 'api', seed: false }, VERSION);

    const result = check(root);
    expect(result.code).toBe(0);
    expect(result.out).toContain(`  msg_version -> ${VERSION}`);
  });

  it('fails and names requirementsFile when docs/requirements.md is deleted', async () => {
    const root = project();
    await init({ root, shape: 'docs-only', seed: false }, VERSION);
    rmSync(join(root, 'docs/requirements.md'));

    const result = check(root);
    expect(result.code).toBe(1);
    expect(result.out.join('\n')).toContain('requirementsFile -> docs/requirements.md  MISSING');
  });

  it('says so when the manifest records no version', async () => {
    const root = project();
    await init({ root, shape: 'api', seed: false }, VERSION);
    const manifest = readFileSync(join(root, 'project.yml'), 'utf8');
    writeFileSync(join(root, 'project.yml'), manifest.replace(/^msg_version:.*$/m, ''), 'utf8');

    expect(check(root).out).toContain('  msg_version -> not recorded');
  });

  it('passes a project whose role agent files were deleted, without listing them', async () => {
    const root = project();
    await init({ root, shape: 'docs-only', seed: false }, VERSION);
    rmSync(join(root, '.claude/agents'), { recursive: true });

    const result = check(root);
    expect(result.code).toBe(0);
    expect(result.out.filter((line) => line.startsWith('  agents.'))).toEqual([]);
    expect(result.out).toContain('  project.yml is consistent');
  });

  it('prints the autopilot models of every recorded harness', async () => {
    const root = project();
    await init({ root, harness: 'claude,codex', shape: 'docs-only', seed: false }, VERSION);

    const out = check(root).out.join('\n');
    for (const harness of ['claude', 'codex']) {
      for (const tier of TIERS) expect(out).toContain(`  autopilot.${harness}.${tier} -> `);
    }
  });
});

describe('check and the autopilot block', () => {
  it('prints the defaults in force when the manifest has no block', async () => {
    const root = project();
    await init({ root, shape: 'docs-only', seed: false }, VERSION);

    const result = check(root);
    expect(result.code).toBe(0);
    expect(result.out).toContain('  autopilot -> not set, defaults apply');
    expect(result.out).toContain('  autopilot.claude.light -> haiku (default)');
    expect(result.out).toContain('  autopilot.checks -> none (default)');
    expect(result.out).toContain('  autopilot.ending -> leave-branches (default)');
    expect(result.out).toContain('  autopilot.manualChecks -> report (default)');
    expect(result.out.join('\n')).not.toContain('autopilot.codex');
  });

  it('prints what a readable block sets, beside the defaults it leaves', async () => {
    const root = project();
    await init({ root, shape: 'docs-only', seed: false }, VERSION);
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

  it('fails and names every problem in a block it cannot read', async () => {
    const root = project();
    await init({ root, shape: 'docs-only', seed: false }, VERSION);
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

  it('is never written, reformatted or healed into a manifest by init', async () => {
    const root = project();
    await init({ root, shape: 'docs-only', seed: false }, VERSION);
    const path = join(root, 'project.yml');
    expect(readFileSync(path, 'utf8')).not.toContain('autopilot');

    const withBlock = `${readFileSync(path, 'utf8')}\nautopilot:   # mine\n    ending:   fast-forward\n`;
    writeFileSync(path, withBlock, 'utf8');
    await init({ root, shape: 'docs-only', seed: false }, VERSION);

    expect(readFileSync(path, 'utf8')).toBe(withBlock);
  });
});

describe('add-area', () => {
  it('adds exactly one manifest line and one stub', async () => {
    const root = project();
    await init({ root, shape: 'web', seed: false }, VERSION);
    const before = readFileSync(join(root, 'project.yml'), 'utf8');

    const result = addArea('back-end', { root });

    expect(result.code).toBe(0);
    const after = readFileSync(join(root, 'project.yml'), 'utf8');
    expect(after.split('\n').length).toBe(before.split('\n').length + 1);
    expect(after).toContain('  Back-end: docs/architecture-api.md');
    expect(readFileSync(join(root, 'docs/architecture-api.md'), 'utf8')).toContain(
      'Nothing here yet.',
    );
  });

  it('keeps the manifest comments intact', async () => {
    const root = project();
    await init({ root, shape: 'web', seed: false }, VERSION);

    addArea('back-end', { root });
    const manifest = readFileSync(join(root, 'project.yml'), 'utf8');

    expect(manifest).toContain('# Project manifest.');
    expect(manifest).toContain('# Every entry under `areas` points at the doc');
  });

  it('is a no-op the second time', async () => {
    const root = project();
    await init({ root, shape: 'web', seed: false }, VERSION);
    addArea('back-end', { root });
    const after = readFileSync(join(root, 'project.yml'), 'utf8');

    const again = addArea('back-end', { root });

    expect(again.out.join('\n')).toContain('is already listed');
    expect(readFileSync(join(root, 'project.yml'), 'utf8')).toBe(after);
  });

  it('leaves the project consistent for check', async () => {
    const root = project();
    await init({ root, shape: 'web', seed: false }, VERSION);
    addArea('back-end', { root });

    expect(check(root).code).toBe(0);
  });

  it('adds auth to a project that started without it', async () => {
    const root = project();
    await init({ root, shape: 'api', auth: false, seed: false }, VERSION);

    const result = addArea('auth', { root });

    expect(result.code).toBe(0);
    expect(readFileSync(join(root, 'project.yml'), 'utf8')).toContain('  Auth: docs/auth.md');
    expect(check(root).code).toBe(0);
  });

  it('fails without a manifest', () => {
    const result = addArea('back-end', { root: project() });
    expect(result.code).toBe(1);
    expect(result.err.join('\n')).toContain('run `msg init` first');
  });

  it('rejects an unknown slug', () => {
    expect(() => addArea('mobile', { root: project() })).toThrow(/unknown area 'mobile'/);
  });
});

describe('the area registry', () => {
  // Without this, `init --seed` for a shape covering that area crashes at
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

// Roadmap item 09. msg-roadmap-plan-item hard-stops with "run /msg-pre-roadmap
// first", so a workspace without these two reaches a gate no skill can pass.
describe('init and the pre-roadmap skills', () => {
  const PRE_ROADMAP = '.claude/skills/msg-pre-roadmap/SKILL.md';
  const BRAINSTORM = '.claude/skills/msg-brainstorm/SKILL.md';

  it('writes both SKILL.md paths for a full scaffold', async () => {
    const root = project();
    await init({ root, shape: 'both', seed: false }, VERSION);

    expect(listFiles(root)).toContain(PRE_ROADMAP);
    expect(listFiles(root)).toContain(BRAINSTORM);
  });

  it('reports neither as kept on an unchanged second run', async () => {
    const root = project();
    await init({ root, shape: 'docs-only', seed: false }, VERSION);

    const second = await init({ root, shape: 'docs-only', seed: false }, VERSION);
    const out = second.out.join('\n');

    // A skill is msg's, so there is no "yours" for it to be kept as. Untouched
    // it matches the template, and a run that rewrote nothing says nothing.
    expect(out).not.toContain(PRE_ROADMAP);
    expect(out).not.toContain(BRAINSTORM);
    expect(out).toContain('nothing to do');
  });

  it('replaces a stale skill on a re-run, and says so', async () => {
    const root = project();
    await init({ root, shape: 'docs-only', seed: false }, VERSION);
    const shipped = readFileSync(join(root, BRAINSTORM), 'utf8');
    // What an older msg-cli left behind: a skill from a previous generation of
    // the templates. Before skills were owned, this survived every re-run and
    // every uninstall, so the project was pinned to a pipeline the installed
    // CLI no longer spoke.
    writeFileSync(join(root, BRAINSTORM), '# An older generation\n', 'utf8');

    const result = await init({ root, shape: 'docs-only', seed: false }, VERSION);

    expect(readFileSync(join(root, BRAINSTORM), 'utf8')).toBe(shipped);
    expect(result.out.join('\n')).toContain(`updated ${BRAINSTORM} (ours)`);
  });

  it('leaves a skill the project wrote under its own name alone', async () => {
    const root = project();
    await init({ root, shape: 'docs-only', seed: false }, VERSION);
    const mine = '.claude/skills/my-own-skill/SKILL.md';
    mkdirSync(join(root, '.claude/skills/my-own-skill'), { recursive: true });
    writeFileSync(join(root, mine), '# Mine\n', 'utf8');

    await init({ root, shape: 'docs-only', seed: false }, VERSION);

    expect(readFileSync(join(root, mine), 'utf8')).toBe('# Mine\n');
  });

  it('scaffolds msg-brainstorm on its own as a portable skill', async () => {
    const root = project();
    const result = await init({ root, shape: 'skills-only', skills: 'msg-brainstorm' }, VERSION);

    expect(result.code).toBe(0);
    expect(listFiles(root)).toEqual([BRAINSTORM]);
  });

  it('appends a CLAUDE.md block naming the requirements step', async () => {
    const root = project();
    await init({ root, shape: 'docs-only', seed: false }, VERSION);
    const claude = readFileSync(join(root, 'CLAUDE.md'), 'utf8');

    expect(claude).toContain('docs/requirements.md');
    expect(claude).toContain('/msg-pre-roadmap');
    expect(claude.indexOf('/msg-pre-roadmap')).toBeLessThan(
      claude.indexOf('/msg-roadmap-plan-item'),
    );
  });
});

// Roadmap 10 — healing a manifest that predates a top-level key. `init` never
// overwrites, so a manifest written before `requirementsFile` existed could
// otherwise never gain it, and the pre-roadmap skill stops without it.
describe('init, healing a manifest missing a top-level key', () => {
  // Hand-edited, commented, with a deliberately trimmed `areas:` block and no
  // `requirementsFile` — the shape this repo's own manifest had.
  const legacy = [
    '# Project manifest, written before requirementsFile existed.',
    '#',
    '# Hand-edited: these comments have to survive a re-run.',
    '',
    `msg_version: ${VERSION}`,
    '',
    'structure:',
    '  roadmap: docs/roadmap/',
    '  tasks: docs/tasks/',
    '  explorations: docs/explorations/',
    '  ditched: docs/ditched/',
    '',
    'areas:',
    '  # trimmed to one area on purpose',
    '  Naming: docs/naming.md',
    '',
  ].join('\n');

  function legacyProject(): string {
    const root = project();
    writeFileSync(join(root, 'project.yml'), legacy, 'utf8');
    return root;
  }

  const manifestOf = (root: string): string => readFileSync(join(root, 'project.yml'), 'utf8');

  it('appends the missing key and reports it appended, not kept', async () => {
    const root = legacyProject();
    const result = await init({ root, shape: 'docs-only', seed: false }, VERSION);

    expect(result.code).toBe(0);
    expect(result.out).toContain('  appended project.yml');
    expect(result.out).not.toContain('  kept    project.yml (yours)');
    expect(manifestOf(root)).toContain('requirementsFile: docs/requirements.md');
  });

  it('leaves the comments and area entries byte-identical apart from the one line', async () => {
    const root = legacyProject();
    await init({ root, shape: 'docs-only', seed: false }, VERSION);

    const after = manifestOf(root);
    expect(after.split('\n').length).toBe(legacy.split('\n').length + 1);
    expect(after.replace('requirementsFile: docs/requirements.md\n', '')).toBe(legacy);
  });

  it('reports a no-op on the second run rather than appending again', async () => {
    const root = legacyProject();
    await init({ root, shape: 'docs-only', seed: false }, VERSION);
    const healed = manifestOf(root);

    const second = await init({ root, shape: 'docs-only', seed: false }, VERSION);

    expect(second.out).not.toContain('  appended project.yml');
    expect(second.out).toContain('  kept    project.yml (yours)');
    expect(manifestOf(root)).toBe(healed);
  });

  it('heals before the scaffold runs, so the rest of the run sees the whole manifest', async () => {
    const root = legacyProject();
    await init({ root, shape: 'docs-only', seed: false }, VERSION);

    // The manifest was written before anything the scaffold created, and the
    // scaffold's own never-overwrite pass left the healed copy alone.
    expect(statSync(join(root, 'project.yml')).mtimeMs).toBeLessThanOrEqual(
      statSync(join(root, 'docs/requirements.md')).mtimeMs,
    );
    expect(manifestOf(root)).toContain('# Hand-edited: these comments have to survive a re-run.');
    expect(manifestOf(root)).toContain('requirementsFile: docs/requirements.md');
  });

  it('leaves structure and areas gaps alone — only top-level keys are healed', async () => {
    const root = legacyProject();
    await init({ root, shape: 'docs-only', seed: false }, VERSION);

    const after = manifestOf(root);
    expect(after).toContain('  # trimmed to one area on purpose');
    expect(after).not.toContain('Design: docs/design.md');
  });

  it('makes check pass where it did not before', async () => {
    const root = legacyProject();
    expect(check(root).code).toBe(1);

    await init({ root, shape: 'docs-only', seed: false }, VERSION);

    const result = check(root);
    expect(result.code).toBe(0);
    expect(result.out.join('\n')).toContain('requirementsFile -> docs/requirements.md  ok');
  });
});

describe('init and .gitignore', () => {
  function noGit(): string {
    const dir = mkdtempSync(join(tmpdir(), 'msg-init-nogit-'));
    dirs.push(dir);
    return dir;
  }

  it('leaves .gitignore untouched with neither flag and no terminal to ask on', async () => {
    const root = project();
    await init({ root, shape: 'docs-only', seed: false }, VERSION);
    expect(listFiles(root)).not.toContain('.gitignore');
  });

  it('creates .gitignore holding just the chosen groups', async () => {
    const root = project();
    const result = await init(
      { root, shape: 'docs-only', seed: false, gitignore: 'docs,skills' },
      VERSION,
    );

    const gitignore = readFileSync(join(root, '.gitignore'), 'utf8');
    expect(gitignore).toContain('docs/');
    expect(gitignore).toContain('project.yml');
    expect(gitignore).toContain('.claude/skills/msg-*');
    expect(gitignore).not.toContain('Makefile\n');
    expect(gitignore).not.toContain('branch-guard-pre.sh');
    expect(result.out.join('\n')).toContain('created .gitignore');
  });

  it('"all" picks every group', async () => {
    const root = project();
    await init({ root, shape: 'docs-only', seed: false, gitignore: 'all' }, VERSION);

    const gitignore = readFileSync(join(root, '.gitignore'), 'utf8');
    for (const line of ['docs/', '.claude/skills/msg-*', 'Makefile', 'branch-guard-pre.sh']) {
      expect(gitignore, line).toContain(line);
    }
  });

  it('checking nothing ignores nothing, and writes no file', async () => {
    const root = project();
    const result = await init({ root, shape: 'docs-only', seed: false, gitignore: '' }, VERSION);

    expect(listFiles(root)).not.toContain('.gitignore');
    expect(result.out.join('\n')).not.toContain('.gitignore');
  });

  it('appends to a .gitignore the project already owns, keeping its lines', async () => {
    const root = project();
    writeFileSync(join(root, '.gitignore'), 'node_modules/\n', 'utf8');

    const result = await init(
      { root, shape: 'docs-only', seed: false, gitignore: 'makefile' },
      VERSION,
    );

    const gitignore = readFileSync(join(root, '.gitignore'), 'utf8');
    expect(gitignore.startsWith('node_modules/\n')).toBe(true);
    expect(gitignore).toContain('Makefile');
    expect(result.out.join('\n')).toContain('appended .gitignore');
  });

  it('--no-gitignore skips the step even with an existing .gitignore', async () => {
    const root = project();
    writeFileSync(join(root, '.gitignore'), 'node_modules/\n', 'utf8');

    await init({ root, shape: 'docs-only', seed: false, noGitignore: true }, VERSION);

    expect(readFileSync(join(root, '.gitignore'), 'utf8')).toBe('node_modules/\n');
  });

  it('never touches .gitignore outside a git repository', async () => {
    const root = noGit();

    await init({ root, shape: 'docs-only', seed: false, gitignore: 'all' }, VERSION);

    expect(listFiles(root)).not.toContain('.gitignore');
  });

  it('re-running with different picks rewrites the block to match', async () => {
    const root = project();
    await init({ root, shape: 'docs-only', seed: false, gitignore: 'docs,skills' }, VERSION);

    const result = await init(
      { root, shape: 'docs-only', seed: false, gitignore: 'makefile' },
      VERSION,
    );

    const gitignore = readFileSync(join(root, '.gitignore'), 'utf8');
    expect(gitignore).toContain('Makefile');
    expect(gitignore).not.toContain('docs/');
    expect(gitignore).not.toContain('.claude/skills/msg-*');
    expect(result.out.join('\n')).toContain('updated .gitignore (ours)');
  });

  it('re-running with the same picks reports nothing new', async () => {
    const root = project();
    await init({ root, shape: 'docs-only', seed: false, gitignore: 'docs' }, VERSION);
    const before = readFileSync(join(root, '.gitignore'), 'utf8');

    const result = await init(
      { root, shape: 'docs-only', seed: false, gitignore: 'docs' },
      VERSION,
    );

    expect(readFileSync(join(root, '.gitignore'), 'utf8')).toBe(before);
    expect(result.out.join('\n')).not.toContain('.gitignore');
  });

  it('dropping every group shrinks an owned block away, leaving the rest of the file', async () => {
    const root = project();
    writeFileSync(join(root, '.gitignore'), 'node_modules/\n', 'utf8');
    await init({ root, shape: 'docs-only', seed: false, gitignore: 'makefile' }, VERSION);

    const result = await init({ root, shape: 'docs-only', seed: false, gitignore: '' }, VERSION);

    expect(readFileSync(join(root, '.gitignore'), 'utf8')).toBe('node_modules/\n');
    expect(result.out.join('\n')).toContain('updated .gitignore (ours)');
  });

  it('dropping every group deletes a file msg created and nothing else holds', async () => {
    const root = project();
    await init({ root, shape: 'docs-only', seed: false, gitignore: 'makefile' }, VERSION);

    const result = await init({ root, shape: 'docs-only', seed: false, gitignore: '' }, VERSION);

    expect(listFiles(root)).not.toContain('.gitignore');
    expect(result.out.join('\n')).toContain('removed .gitignore');
  });

  it('never touches a block the user edited inside, whatever is picked', async () => {
    const root = project();
    await init({ root, shape: 'docs-only', seed: false, gitignore: 'docs' }, VERSION);
    const edited = readFileSync(join(root, '.gitignore'), 'utf8').replace('docs/', 'dist/');
    writeFileSync(join(root, '.gitignore'), edited, 'utf8');

    const result = await init({ root, shape: 'docs-only', seed: false, gitignore: 'all' }, VERSION);

    expect(readFileSync(join(root, '.gitignore'), 'utf8')).toBe(edited);
    expect(result.out.join('\n')).toContain('kept    .gitignore (yours)');
  });
});

describe('init --shape skills-only and .gitignore', () => {
  it('offers only the skills group, all or nothing', async () => {
    const root = project();
    const result = await init(
      { root, shape: 'skills-only', skills: 'msg-grill-me', gitignore: 'skills' },
      VERSION,
    );

    const gitignore = readFileSync(join(root, '.gitignore'), 'utf8');
    expect(gitignore).toContain('.claude/skills/msg-*');
    expect(result.out.join('\n')).toContain('created .gitignore');
  });

  it('"all" is the same as "skills" here', async () => {
    const root = project();
    await init({ root, shape: 'skills-only', skills: 'msg-grill-me', gitignore: 'all' }, VERSION);

    expect(readFileSync(join(root, '.gitignore'), 'utf8')).toContain('.claude/skills/msg-*');
  });

  it('rejects a group only the full scaffold offers', async () => {
    const root = project();
    await expect(
      init({ root, shape: 'skills-only', skills: 'msg-grill-me', gitignore: 'docs' }, VERSION),
    ).rejects.toThrow(/unknown --gitignore group/);
  });
});
