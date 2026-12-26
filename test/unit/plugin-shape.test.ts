import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const REPO = join(import.meta.dirname, '../..');
const json = (path: string) => JSON.parse(readFileSync(join(REPO, path), 'utf8'));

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
});
