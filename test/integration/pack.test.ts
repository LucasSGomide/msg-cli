import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { STANDARDS } from '../../src/core/standards';
import { AGENTS_DIR, SKILLS_DIR } from '../../src/core/templates';

const REPO = fileURLToPath(new URL('../..', import.meta.url));

/**
 * A wrong `files:` field publishes a package that installs but cannot scaffold,
 * and npm gives no warning. This is the only check that catches it.
 */
describe('the published tarball', () => {
  const result = spawnSync('npm', ['pack', '--dry-run', '--json'], {
    cwd: REPO,
    encoding: 'utf8',
  });

  const entries: string[] =
    result.status === 0
      ? (JSON.parse(result.stdout) as Array<{ files: Array<{ path: string }> }>)[0]!.files.map(
          (f) => f.path,
        )
      : [];

  it('packs successfully', () => {
    expect(result.status, result.stderr).toBe(0);
    expect(entries.length).toBeGreaterThan(0);
  });

  it('ships the vendored engine', () => {
    expect(entries).toContain('templates/scripts/roadmap-sync.mjs');
  });

  it('ships every skill', () => {
    expect(entries).toContain('plugin/.claude-plugin/plugin.json');
    for (const skill of readdirSync(SKILLS_DIR)) {
      expect(entries).toContain(`plugin/skills/${skill}/SKILL.md`);
    }
  });

  it('ships the files a skill keeps beside its SKILL.md', () => {
    expect(entries).toContain('plugin/skills/autopilot/brief-template.md');
    expect(entries).toContain('plugin/skills/code-review/review.mjs');
    expect(entries).toContain('plugin/skills/code-review/stack-brief.md');
    expect(entries).toContain('plugin/skills/code-review/judge-brief.md');
  });

  it('ships every role agent under plugin/agents/', () => {
    for (const file of readdirSync(AGENTS_DIR)) {
      expect(entries).toContain(`plugin/agents/${file}`);
    }
  });

  it('ships the project templates the scaffolder reads', () => {
    for (const name of ['roadmap-README.md', 'tasks-README.md', 'session-context.md']) {
      expect(entries).toContain(`templates/project/${name}`);
    }
    expect(entries).not.toContain('templates/project/claude-block.md');
  });

  it('ships the template and the stub of each standards doc', () => {
    for (const name of STANDARDS) {
      expect(entries).toContain(`templates/standards/${name}.md`);
      expect(entries).toContain(`templates/standards/empty/${name}.md`);
    }
  });

  it('ships every hook the scaffolder installs', () => {
    for (const name of ['branch-guard-pre.sh', 'branch-guard-post.sh']) {
      expect(entries).toContain(`plugin/hooks/${name}`);
    }
    expect(entries).not.toContain('plugin/hooks/acceptance-criteria-gate.sh');
    expect(entries).not.toContain('plugin/hooks/retire-breakdown-post.sh');
  });

  it('ships nothing from the old folders', () => {
    const old = /^templates\/(skills|agents|hooks|docs)\/|Makefile\.block/;
    expect(entries.filter((path) => old.test(path))).toEqual([]);
  });

  it('does not ship the tests or fixtures', () => {
    expect(entries.some((p) => p.startsWith('test/'))).toBe(false);
  });
});
