import { readFileSync, readdirSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { getHarness, HARNESSES } from '../../src/core/harness';
import { parseRole } from '../../src/core/roles';
import { AGENTS_DIR, ROLES, roleSource } from '../../src/core/templates';
import { DEFAULT_TIER, DEFAULT_TIER_MODELS, TIERS, isTier, tierAbove } from '../../src/core/tiers';

const roleText = (role: string) => readFileSync(roleSource(role), 'utf8');

describe('ROLES against the files on disk', () => {
  // Same reasoning as SKILLS: a name with no file crashes `init`, a file with
  // no name ships to nobody.
  it('is set-equal to the files under templates/agents/', () => {
    const files = readdirSync(AGENTS_DIR)
      .filter((name) => name.endsWith('.md'))
      .map((name) => name.replace(/\.md$/, ''));
    expect([...ROLES].sort()).toEqual(files.sort());
  });

  it.each(ROLES)('%s parses, and its name matches its file', (role) => {
    expect(parseRole(roleText(role)).name).toBe(role);
  });

  it('gives each role the access its work needs', () => {
    expect(parseRole(roleText('msg-implementer')).access).toBe('edit');
    expect(parseRole(roleText('msg-cleaner')).access).toBe('edit');
    expect(parseRole(roleText('msg-verifier')).access).toBe('read');
    expect(parseRole(roleText('msg-review-agent')).access).toBe('read');
    expect(parseRole(roleText('msg-breakdown-reviewer')).access).toBe('docs');
  });

  it.each(ROLES)('%s names no tool only one harness has', (role) => {
    const text = roleText(role);
    for (const tool of ['AskUserQuestion', 'request_user_input', 'spawn_agent', 'Task tool']) {
      expect(text, `${role} names ${tool}`).not.toContain(tool);
    }
  });
});

describe('parseRole', () => {
  const valid = '---\nname: msg-x\ndescription: d\naccess: read\ntier: light\n---\n\n# Body\n';

  it('returns the fields and the body without the frontmatter', () => {
    expect(parseRole(valid)).toEqual({
      name: 'msg-x',
      description: 'd',
      access: 'read',
      tier: 'light',
      body: '# Body\n',
    });
  });

  it('rejects an unknown key, access or tier rather than dropping it', () => {
    expect(() => parseRole(valid.replace('tier: light', 'tier: light\nmodel: opus'))).toThrow(
      /unknown keys: model/,
    );
    expect(() => parseRole(valid.replace('access: read', 'access: root'))).toThrow(/access/);
    expect(() => parseRole(valid.replace('tier: light', 'tier: huge'))).toThrow(/tier/);
  });

  it('rejects a name outside msg-*, which msg could not own', () => {
    expect(() => parseRole(valid.replace('msg-x', 'helper'))).toThrow(/msg-\*/);
  });
});

describe('the tiers', () => {
  it('are light, standard and heavy, with standard the default', () => {
    expect(TIERS).toEqual(['light', 'standard', 'heavy']);
    expect(DEFAULT_TIER).toBe('standard');
    expect(isTier('heavy')).toBe(true);
    expect(isTier('medium')).toBe(false);
  });

  it('escalate one step, and heavy stays heavy', () => {
    expect(tierAbove('light')).toBe('standard');
    expect(tierAbove('standard')).toBe('heavy');
    expect(tierAbove('heavy')).toBe('heavy');
  });

  it('default to the Claude Code aliases, never a versioned model id', () => {
    expect(DEFAULT_TIER_MODELS.claude).toEqual({
      light: 'haiku',
      standard: 'sonnet',
      heavy: 'opus',
    });
  });

  it('default to a reasoning effort on Codex, whose model names change by release', () => {
    expect(DEFAULT_TIER_MODELS.codex).toEqual({ light: 'low', standard: 'medium', heavy: 'high' });
  });

  it('have a default for every tier on every harness', () => {
    for (const harness of HARNESSES) {
      for (const tier of TIERS) expect(DEFAULT_TIER_MODELS[harness][tier]).not.toBe('');
    }
  });
});

describe('the adapter, for role agents', () => {
  it('lands a Claude role as a Markdown sub-agent under .claude/agents/', () => {
    const claude = getHarness('claude');
    expect(claude.agentDirectory).toBe('.claude/agents');
    expect(claude.agentPath('msg-verifier')).toBe('.claude/agents/msg-verifier.md');
  });

  it('lands a Codex role as a TOML custom agent under .codex/agents/', () => {
    const codex = getHarness('codex');
    expect(codex.agentDirectory).toBe('.codex/agents');
    expect(codex.agentPath('msg-verifier')).toBe('.codex/agents/msg-verifier.toml');
  });

  it('renders Claude frontmatter with a tool limit and the tier alias as model', () => {
    const text = getHarness('claude').renderAgent(roleText('msg-verifier'));
    const frontmatter = text.slice(0, text.indexOf('\n---\n', 4));

    expect(frontmatter).toContain('name: msg-verifier');
    expect(frontmatter).toContain('tools: Read, Grep, Glob, Bash');
    expect(frontmatter).toContain('model: opus');
    expect(frontmatter).not.toMatch(/access:|tier:/);
    expect(text).toContain('# Verify one task');
  });

  it('gives no Claude role the agent tool, so none can start agents of its own', () => {
    for (const role of ROLES) {
      const tools = /^tools: (.*)$/m.exec(getHarness('claude').renderAgent(roleText(role)))![1]!;
      expect(tools.split(', '), role).not.toContain('Agent');
      expect(tools.split(', '), role).not.toContain('Task');
    }
  });

  it('keeps the read-only role free of every editing tool', () => {
    const tools = /^tools: (.*)$/m.exec(
      getHarness('claude').renderAgent(roleText('msg-verifier')),
    )![1]!;
    for (const tool of ['Edit', 'Write', 'MultiEdit', 'NotebookEdit']) {
      expect(tools.split(', ')).not.toContain(tool);
    }
  });

  it('renders Codex TOML with the brief as developer_instructions', () => {
    const text = getHarness('codex').renderAgent(roleText('msg-implementer'));

    expect(text).toMatch(/^name = "msg-implementer"$/m);
    expect(text).toMatch(/^description = ".+"$/m);
    expect(text).toMatch(/^model_reasoning_effort = "medium"$/m);
    expect(text).toContain("developer_instructions = '''\n# Implement one task");
    expect(text.trimEnd().endsWith("'''")).toBe(true);
  });

  it('renders the Codex brief through the text rendering, so it names Codex skills', () => {
    const text = getHarness('codex').renderAgent(roleText('msg-breakdown-reviewer'));
    expect(text).toContain('$msg-roadmap-task-review');
    expect(text).not.toMatch(/(?<![A-Za-z0-9._-])\/msg-/);
  });

  it('refuses a brief that would end the TOML string early', () => {
    const broken = "---\nname: msg-x\ndescription: d\naccess: read\ntier: light\n---\n'''\n";
    expect(() => getHarness('codex').renderAgent(broken)).toThrow(/'''/);
  });
});

describe('a documentation task, in the role briefs', () => {
  const flat = (role: string) => roleText(role).replace(/\s+/g, ' ');

  it('has the implementer write short and write no test', () => {
    const text = flat('msg-implementer');
    expect(text).toContain('## A documentation task');
    expect(text).toContain('`**Kind:** documentation`');
    expect(text).toContain('**Write no test.** Its criteria are read-checked');
    expect(text).toContain('**Change no code.**');
  });

  it('has the verifier note what is false only in a rare case, without deciding the verdict', () => {
    const text = flat('msg-verifier');
    expect(text).toContain('## A documentation task');
    expect(text).toContain('`**Kind:** documentation`');
    expect(roleText('msg-verifier')).toMatch(/^note {9}README\.md:\d+/m);
    expect(text).toContain('A `note` is not a finding: it never decides the verdict.');
  });

  it('still rejects on a failed criterion, a finding, a broken guardrail or a plainly wrong sentence', () => {
    const text = flat('msg-verifier');
    expect(text).toContain('Reject when any criterion fails or any finding stands.');
    expect(text).toContain('a broken guardrail, quoted from the run');
    expect(text).toContain('`outside`, `rule` or `guardrail` line');
    expect(text).toContain('on a documentation task a `wrong` line');
  });

  it('judges a task that changes code as a code task, whatever its kind line says', () => {
    expect(flat('msg-verifier')).toContain(
      'it is not a documentation task, whatever its kind line says',
    );
  });
});

describe('lean building, in the role briefs', () => {
  const flat = (role: string) => roleText(role).replace(/\s+/g, ' ');

  it('has the implementer test behaviour only, written first', () => {
    const text = flat('msg-implementer');
    expect(text).toContain('**Write the test for each behaviour criterion before its code.**');
    expect(text).toContain('**One test for each behaviour criterion, and no other test.**');
    expect(text).toContain('You write no test for it');
    expect(text).toContain('When you cannot tell which kind a criterion is, it is behaviour');
  });

  it('has the verifier report over-building without letting it decide the verdict', () => {
    const text = flat('msg-verifier');
    expect(text).toContain('Decide whether its test would fail without the change');
    expect(text).toContain('a ticked read-checked box with no test behind it is not a finding');
    expect(roleText('msg-verifier')).toMatch(/^extra {8}\S/m);
    expect(text).toContain('over-building never rejects a task');
    expect(text).toContain('a change in what the running code does that no criterion');
  });

  it('has the cleaner only remove, and keep ticked boxes and the last test of a criterion', () => {
    const text = flat('msg-cleaner');
    expect(text).toContain('**Only remove.**');
    expect(text).toContain('**Never remove the only test behind a behaviour criterion.**');
    expect(text).toContain('**Never untick, rewrite, reorder or delete a ticked box**');
    expect(text).toContain('**Make no commit and change no git state.**');
    expect(text).toContain('Every note you were given appears on a `removed` or a `kept` line.');
  });
});
