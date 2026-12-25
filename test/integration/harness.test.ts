import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { init } from '../../src/commands/init';
import * as prompts from '../../src/prompts';

const VERSION = '9.9.9';
const roots: string[] = [];

function project(): string {
  const root = mkdtempSync(join(tmpdir(), 'msg-codex-'));
  roots.push(root);
  mkdirSync(join(root, '.git'), { recursive: true });
  return root;
}

function files(root: string): string[] {
  const found: string[] = [];
  const walk = (directory: string) => {
    for (const name of readdirSync(directory).sort()) {
      if (name === '.git') continue;
      const path = join(directory, name);
      if (statSync(path).isDirectory()) walk(path);
      else found.push(relative(root, path).split('\\').join('/'));
    }
  };
  walk(root);
  return found.sort();
}

function write(root: string, path: string, content: string): void {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content, 'utf8');
}

afterEach(() => {
  vi.restoreAllMocks();
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe('Codex init', () => {
  it('creates only Codex-native agent artifacts and records the harness', async () => {
    const root = project();
    const result = await init({ root, harness: 'codex', shape: 'docs-only', seed: false }, VERSION);
    const installed = files(root);

    expect(result.out).toContain('  harnesses codex');
    expect(readFileSync(join(root, 'project.yml'), 'utf8')).toContain('harnesses: [codex]');
    expect(installed).toContain('AGENTS.md');
    expect(installed).toContain('.agents/skills/msg-roadmap-plan-item/SKILL.md');
    expect(installed).toContain('.codex/hooks/branch-guard-pre.sh');
    expect(installed).toContain('.codex/hooks.json');
    expect(statSync(join(root, '.codex/hooks/branch-guard-pre.sh')).mode & 0o111).not.toBe(0);
    expect(installed.some((path) => path === 'CLAUDE.md' || path.startsWith('.claude/'))).toBe(
      false,
    );
  });

  it('renders Codex skill references, instruction paths, and question-tool language', async () => {
    const root = project();
    await init({ root, harness: 'codex', shape: 'docs-only', seed: false }, VERSION);

    const agents = readFileSync(join(root, 'AGENTS.md'), 'utf8');
    const plan = readFileSync(join(root, '.agents/skills/msg-roadmap-plan-item/SKILL.md'), 'utf8');
    const brainstorm = readFileSync(join(root, '.agents/skills/msg-brainstorm/SKILL.md'), 'utf8');
    expect(agents).toContain('$msg-pre-roadmap');
    expect(agents).toContain('.codex/hooks.json');
    expect(agents).not.toContain('.claude/');
    expect(plan).toContain('$msg-pre-roadmap');
    expect(plan).not.toMatch(/(?<![A-Za-z0-9._-])\/msg-/);
    expect(brainstorm).toContain('request_user_input');
    expect(brainstorm).not.toContain('AskUserQuestion');
  });

  it('is byte-idempotent on a repeated init', async () => {
    const root = project();
    await init({ root, harness: 'codex', shape: 'docs-only', seed: false }, VERSION);
    const before = new Map(
      files(root).map((path) => [path, readFileSync(join(root, path), 'utf8')]),
    );

    const second = await init({ root, shape: 'docs-only', seed: false }, VERSION);

    expect(second.out.join('\n')).toContain('nothing to do');
    expect(
      new Map(files(root).map((path) => [path, readFileSync(join(root, path), 'utf8')])),
    ).toEqual(before);
  });

  it('merges into user-owned hooks.json and leaves unrelated structure in place', async () => {
    const root = project();
    write(
      root,
      '.codex/hooks.json',
      JSON.stringify({ description: 'mine', hooks: { Stop: [{ hooks: [] }] } }),
    );

    await init({ root, harness: 'codex', shape: 'docs-only', seed: false }, VERSION);

    const config = JSON.parse(readFileSync(join(root, '.codex/hooks.json'), 'utf8'));
    expect(config.description).toBe('mine');
    expect(config.hooks.Stop).toEqual([{ hooks: [] }]);
    expect(config.hooks.PreToolUse).toBeDefined();
    expect(JSON.stringify(config)).toContain('git rev-parse --show-toplevel');
    expect(JSON.stringify(config)).not.toContain('CLAUDE_PROJECT_DIR');
    expect(JSON.stringify(config).match(/\.codex\/hooks\//g)).toHaveLength(4);
  });

  it('adapts the edit guard to Codex apply_patch stdin', async () => {
    const root = project();
    await init({ root, harness: 'codex', shape: 'docs-only', seed: false }, VERSION);
    const hook = join(root, '.codex/hooks/branch-guard-pre.sh');
    const result = spawnSync('bash', [hook], {
      input: JSON.stringify({
        session_id: 'codex-harness-test',
        cwd: root,
        tool_name: 'apply_patch',
        tool_input: { command: '*** Begin Patch\n*** Update File: src/app.ts\n' },
      }),
      encoding: 'utf8',
    });

    expect(result.status).toBe(2);
    expect(result.stderr).toContain('Create a dedicated branch');
    expect(readFileSync(hook, 'utf8')).not.toContain('CLAUDE_PROJECT_DIR');
  });

  it('supports the Codex skills-only shape without writing full-scaffold files', async () => {
    const root = project();
    const result = await init(
      { root, harness: 'codex', shape: 'skills-only', skills: 'msg-grill-me' },
      VERSION,
    );

    expect(result.out).toContain('  harnesses codex');
    expect(files(root)).toEqual(['.agents/skills/msg-grill-me/SKILL.md']);

    const second = await init(
      { root, harness: 'codex', shape: 'skills-only', skills: 'msg-grill-me' },
      VERSION,
    );
    expect(second.out.join('\n')).toContain('nothing to do');
  });

  it('renders and protects a Codex-only .gitignore block', async () => {
    const root = project();
    await init(
      {
        root,
        harness: 'codex',
        shape: 'docs-only',
        seed: false,
        gitignore: 'skills,hooks',
      },
      VERSION,
    );
    const path = join(root, '.gitignore');
    const block = readFileSync(path, 'utf8');
    expect(block).toContain('.agents/skills/msg-*');
    expect(block).toContain('.codex/hooks/branch-guard-pre.sh');
    expect(block).not.toContain('.claude/');

    const edited = block.replace('.agents/skills/msg-*', '.agents/skills/custom-*');
    writeFileSync(path, edited, 'utf8');
    const result = await init({ root, shape: 'docs-only', seed: false, gitignore: 'all' }, VERSION);
    expect(result.out).toContain('  kept    .gitignore (yours)');
    expect(readFileSync(path, 'utf8')).toBe(edited);
  });

  it('uses the interactive harness answer even when shape was supplied', async () => {
    const root = project();
    vi.spyOn(prompts, 'isInteractive').mockReturnValue(true);
    const asked = vi.spyOn(prompts, 'askHarnesses').mockResolvedValue(['codex']);

    await init({ root, shape: 'docs-only', seed: false }, VERSION);

    expect(asked).toHaveBeenCalledOnce();
    expect(existsSync(join(root, 'AGENTS.md'))).toBe(true);
  });
});

describe('harness selection safety', () => {
  it('installs both harnesses from a comma-separated flag and records them together', async () => {
    const root = project();

    await init({ root, harness: 'claude,codex', shape: 'docs-only', seed: false }, VERSION);

    expect(readFileSync(join(root, 'project.yml'), 'utf8')).toContain('harnesses: [claude, codex]');
    expect(existsSync(join(root, 'CLAUDE.md'))).toBe(true);
    expect(existsSync(join(root, 'AGENTS.md'))).toBe(true);
    expect(existsSync(join(root, '.claude/skills/msg-grill-me/SKILL.md'))).toBe(true);
    expect(existsSync(join(root, '.agents/skills/msg-grill-me/SKILL.md'))).toBe(true);
  });

  it('defaults a new non-interactive init to Claude', async () => {
    const root = project();
    vi.spyOn(prompts, 'isInteractive').mockReturnValue(false);

    const result = await init({ root, shape: 'docs-only', seed: false }, VERSION);

    expect(result.out).toContain('  harnesses claude');
    expect(readFileSync(join(root, 'project.yml'), 'utf8')).toContain('harnesses: [claude]');
  });

  it('-y accepts the backwards-compatible Claude default without asking', async () => {
    const root = project();
    vi.spyOn(prompts, 'isInteractive').mockReturnValue(true);
    const asked = vi.spyOn(prompts, 'askHarnesses');

    const result = await init({ root, shape: 'docs-only', seed: false, yes: true }, VERSION);

    expect(asked).not.toHaveBeenCalled();
    expect(result.out).toContain('  harnesses claude');
  });

  it('keeps a legacy manifest on Claude without healing the missing field', async () => {
    const root = project();
    await init({ root, harness: 'claude', shape: 'docs-only', seed: false }, VERSION);
    const manifest = readFileSync(join(root, 'project.yml'), 'utf8').replace(
      'harnesses: [claude]\n',
      '',
    );
    writeFileSync(join(root, 'project.yml'), manifest, 'utf8');

    const result = await init({ root, shape: 'docs-only', seed: false }, VERSION);

    expect(result.out).toContain('  harnesses claude');
    expect(readFileSync(join(root, 'project.yml'), 'utf8')).toBe(manifest);
    expect(existsSync(join(root, 'AGENTS.md'))).toBe(false);
  });

  it('rejects unknown harnesses and permits adding another harness to a full scaffold', async () => {
    const root = project();
    await expect(
      init({ root, harness: 'cursor', shape: 'docs-only', seed: false }, VERSION),
    ).rejects.toThrow(/unknown harness 'cursor'/);
    await init({ root, harness: 'codex', shape: 'docs-only', seed: false }, VERSION);
    await init({ root, harness: 'claude', shape: 'docs-only', seed: false }, VERSION);
    expect(readFileSync(join(root, 'project.yml'), 'utf8')).toContain('harnesses: [claude, codex]');
    expect(existsSync(join(root, 'CLAUDE.md'))).toBe(true);
  });
});
