import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import { describe, expect, it } from 'vitest';

const REPO = join(import.meta.dirname, '../..');
const json = (path: string) => JSON.parse(readFileSync(join(REPO, path), 'utf8'));

function frontmatter(path: string): Record<string, string> {
  const block = readFileSync(join(REPO, path), 'utf8').split('\n---\n')[0]!;
  return Object.fromEntries(
    [...block.matchAll(/^(\w+):[ \t]*(.*)$/gm)].map((line) => [line[1]!, line[2]!.trim()]),
  );
}

describe('the plugin', () => {
  const files = readdirSync(join(REPO, 'plugin'), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));

  it('has a manifest with a name, a description, an author and no version', () => {
    const manifest = json('plugin/.claude-plugin/plugin.json');
    expect(manifest.name).toBe('msg');
    expect(manifest.description).toEqual(expect.any(String));
    expect(manifest.author.name).toEqual(expect.any(String));
    expect(manifest).not.toHaveProperty('version');
  });

  it('is the one entry of the marketplace, with no version', () => {
    const marketplace = json('.claude-plugin/marketplace.json');
    expect(marketplace.name).toBe('msg-cli');
    expect(marketplace.owner.name).toEqual(expect.any(String));
    expect(marketplace.plugins).toHaveLength(1);
    expect(marketplace.plugins[0]).toMatchObject({ name: 'msg', source: './plugin' });
    expect(marketplace.plugins[0]).not.toHaveProperty('version');
  });

  it('names each skill after its folder, with a description', () => {
    for (const skill of readdirSync(join(REPO, 'plugin/skills'))) {
      const fields = frontmatter(`plugin/skills/${skill}/SKILL.md`);
      expect(fields.name, skill).toBe(skill);
      expect(fields.description, skill).toBeTruthy();
    }
  });

  it('names each agent after its file, with a description, tools and a model', () => {
    for (const file of readdirSync(join(REPO, 'plugin/agents'))) {
      const fields = frontmatter(`plugin/agents/${file}`);
      expect(fields.name, file).toBe(file.replace(/\.md$/, ''));
      expect(fields.name, file).not.toContain(':');
      for (const key of ['description', 'tools', 'model']) {
        expect(fields[key], `${file} ${key}`).toBeTruthy();
      }
    }
  });

  it('registers the context hooks, the branch guard and the session-end check, each naming an executable script', () => {
    const run = (file: string, extra = {}) => ({
      hooks: [{ type: 'command', command: `"\${CLAUDE_PLUGIN_ROOT}"/hooks/${file}`, ...extra }],
    });
    expect(json('plugin/hooks/hooks.json')).toEqual({
      hooks: {
        SessionStart: [run('session-start.sh')],
        SubagentStart: [run('subagent-start.sh')],
        PreToolUse: [{ matcher: 'Write|Edit|MultiEdit', ...run('branch-guard-pre.sh') }],
        SessionEnd: [run('session-end.sh', { timeout: 10 })],
      },
    });
    const scripts = [
      'session-start.sh',
      'subagent-start.sh',
      'branch-guard-pre.sh',
      'session-end.sh',
    ];
    for (const file of scripts) {
      expect(statSync(join(REPO, 'plugin/hooks', file)).mode & 0o111, file).toBe(0o111);
    }
    // A script no hook runs would ship and do nothing.
    expect(readdirSync(join(REPO, 'plugin/hooks')).sort()).toEqual(
      [...scripts, 'hooks.json'].sort(),
    );
  });

  it('names only files of its own that exist', () => {
    const named = files.flatMap((file) => {
      const skill = /^.*\/plugin\/skills\/[^/]+/.exec(file)?.[0];
      return [
        ...readFileSync(file, 'utf8').matchAll(
          /\$\{CLAUDE_(SKILL_DIR|PLUGIN_ROOT)\}\/([\w./-]*[\w/-])/g,
        ),
      ].map(([, root, path]) =>
        join(root === 'SKILL_DIR' ? (skill ?? 'no skill') : join(REPO, 'plugin'), path!),
      );
    });
    expect(named).not.toEqual([]);
    expect(named.filter((path) => !existsSync(path))).toEqual([]);
  });

  it('names no skill and no agent that it does not have', () => {
    const own = [
      ...readdirSync(join(REPO, 'plugin/skills')),
      ...readdirSync(join(REPO, 'plugin/agents')).map((file) => file.replace(/\.md$/, '')),
    ];
    // The session context is what the plugin's hooks hand to every session.
    const texts = [...files, join(REPO, 'templates/project/session-context.md')];
    const missing = texts.flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(/\bmsg:([a-z][a-z-]*)/g)]
        .filter(([, name]) => !own.includes(name!))
        .map(([, name]) => `${name} in ${relative(REPO, file)}`),
    );
    expect(missing).toEqual([]);
  });
});
