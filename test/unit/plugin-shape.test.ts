import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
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
    for (const file of files) {
      expect(readFileSync(file, 'utf8'), file).not.toMatch(/\{\{[a-z-]+\}\}/i);
    }
  });

  it('holds no old skill or agent name', () => {
    const names = [
      'setup',
      ...readdirSync(join(REPO, 'plugin/skills')),
      ...readdirSync(join(REPO, 'plugin/agents')).map((file) => file.replace(/\.md$/, '')),
    ];
    const old = new RegExp(`msg-(${names.join('|')})`, 'g');
    for (const file of files) {
      let text = readFileSync(file, 'utf8');
      // The marker is how the script knows the comments it already posted, and the
      // cleaner's rules are read from the file an older msg wrote into the repository.
      if (file.endsWith('/review.mjs')) {
        text = text.replaceAll('<!-- msg-', '').replaceAll('msg-cleaner.${extension}', '');
      }
      expect(text.match(old) ?? [], file).toEqual([]);
    }
  });

  it('names no path an installer would have written to or read from', () => {
    for (const file of files) {
      expect(readFileSync(file, 'utf8'), file).not.toMatch(/\.claude\/|templates\//);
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
        PostToolUse: [{ matcher: 'Bash', ...run('branch-guard-post.sh') }],
        SessionEnd: [run('session-end.sh', { timeout: 10 })],
      },
    });
    for (const file of [
      'session-start.sh',
      'subagent-start.sh',
      'branch-guard-pre.sh',
      'branch-guard-post.sh',
      'session-end.sh',
    ]) {
      expect(statSync(join(REPO, 'plugin/hooks', file)).mode & 0o111, file).toBe(0o111);
    }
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
});
