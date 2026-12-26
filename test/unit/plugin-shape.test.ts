import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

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

  it('holds eighteen skills and five agents, under names without the prefix', () => {
    const skills = readdirSync(join(REPO, 'plugin/skills'));
    expect(skills).toHaveLength(18);
    expect(skills).not.toContain('setup');
    for (const skill of skills) {
      expect(skill).not.toMatch(/^msg-/);
      expect(existsSync(join(REPO, 'plugin/skills', skill, 'SKILL.md')), skill).toBe(true);
    }
    expect(readdirSync(join(REPO, 'plugin/agents')).sort()).toEqual([
      'breakdown-reviewer.md',
      'cleaner.md',
      'implementer.md',
      'review-agent.md',
      'verifier.md',
    ]);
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

  it('gives each agent the tools its work needs and the model of its tier', () => {
    const read = 'Read, Grep, Glob, Bash';
    const docs = `${read}, Edit, Write, Skill`;
    const edit = `${docs}, WebFetch, WebSearch`;
    for (const [agent, tools, model] of [
      ['implementer', edit, 'sonnet'],
      ['cleaner', edit, 'opus'],
      ['breakdown-reviewer', docs, 'opus'],
      ['verifier', read, 'opus'],
      ['review-agent', read, 'opus'],
    ]) {
      expect(frontmatter(`plugin/agents/${agent}.md`), agent).toMatchObject({ tools, model });
    }
  });

  it('holds no placeholder an installer would have filled in', () => {
    const files = readdirSync(join(REPO, 'plugin'), { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name));
    for (const file of files) {
      expect(readFileSync(file, 'utf8'), file).not.toMatch(/\{\{[a-z-]+\}\}/i);
    }
  });
});
