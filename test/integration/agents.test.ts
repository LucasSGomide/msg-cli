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

import { init } from '../../src/commands/init';
import { getHarness, type Harness } from '../../src/core/harness';
import { ROLES } from '../../src/core/templates';

const VERSION = '9.9.9';
const dirs: string[] = [];

function project(): string {
  const dir = mkdtempSync(join(tmpdir(), 'msg-agents-'));
  dirs.push(dir);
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

const agentPaths = (harness: Harness) =>
  ROLES.map((role) => getHarness(harness).agentPath(role)).sort();

const agentsIn = (root: string) => listFiles(root).filter((path) => /\/agents\//.test(path));

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('init installs the role agents', () => {
  it.each(['claude', 'codex'] as const)('for %s, in its own agent folder only', async (harness) => {
    const root = project();
    await init({ root, harness, shape: 'docs-only', seed: false }, VERSION);
    expect(agentsIn(root)).toEqual(agentPaths(harness));
  });

  it.each(['claude', 'codex'] as const)(
    'with the msg-autopilot skill folder for %s',
    async (harness) => {
      const root = project();
      await init({ root, harness, shape: 'docs-only', seed: false }, VERSION);
      const folder = `${getHarness(harness).skillDirectory}/msg-autopilot`;
      expect(listFiles(root).filter((path) => path.startsWith(`${folder}/`))).toEqual([
        `${folder}/SKILL.md`,
        `${folder}/brief-template.md`,
      ]);
      expect(readFileSync(join(root, folder, 'SKILL.md'), 'utf8')).not.toContain('{{tier-models}}');
    },
  );

  it('for both harnesses at once', async () => {
    const root = project();
    await init({ root, harness: 'claude,codex', shape: 'docs-only', seed: false }, VERSION);
    expect(agentsIn(root)).toEqual([...agentPaths('claude'), ...agentPaths('codex')].sort());
  });

  it('never for --shape skills-only, since every role needs the roadmap', async () => {
    const root = project();
    await init({ root, shape: 'skills-only', skills: 'msg-grill-me,msg-commit' }, VERSION);
    expect(agentsIn(root)).toEqual([]);
  });
});

describe('a second init', () => {
  it('reports unchanged agents as nothing to do', async () => {
    const root = project();
    await init({ root, harness: 'claude,codex', shape: 'docs-only', seed: false }, VERSION);
    const second = await init({ root, shape: 'docs-only', seed: false }, VERSION);
    expect(second.out.join('\n')).toContain('nothing to do');
  });

  it.each(['claude', 'codex'] as const)(
    'replaces a drifted %s agent and reports it updated (ours)',
    async (harness) => {
      const root = project();
      await init({ root, harness, shape: 'docs-only', seed: false }, VERSION);
      const path = getHarness(harness).agentPath('msg-verifier');
      const shipped = readFileSync(join(root, path), 'utf8');
      writeFileSync(join(root, path), 'an older brief\n', 'utf8');

      const result = await init({ root, shape: 'docs-only', seed: false }, VERSION);

      expect(readFileSync(join(root, path), 'utf8')).toBe(shipped);
      expect(result.out).toContain(`  updated ${path} (ours)`);
    },
  );

  it("restores a deleted agent and never touches the project's own", async () => {
    const root = project();
    await init({ root, shape: 'docs-only', seed: false }, VERSION);
    rmSync(join(root, '.claude/agents/msg-implementer.md'));
    writeFileSync(join(root, '.claude/agents/my-helper.md'), '# Mine\n', 'utf8');

    const result = await init({ root, shape: 'docs-only', seed: false }, VERSION);

    expect(result.out).toContain('  created .claude/agents/msg-implementer.md');
    expect(readFileSync(join(root, '.claude/agents/my-helper.md'), 'utf8')).toBe('# Mine\n');
    expect(result.out.join('\n')).not.toContain('my-helper');
  });
});
