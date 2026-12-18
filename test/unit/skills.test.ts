import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { describeSkills } from '../../src/core/description';
import { getHarness } from '../../src/core/harness';
import {
  parsePortableSkills,
  PORTABLE_SKILLS,
  ROLES,
  SKILLS,
  SKILLS_DIR,
} from '../../src/core/templates';
import { DEFAULT_TIER_MODELS, TIERS } from '../../src/core/tiers';

const skillText = (skill: string) => readFileSync(join(SKILLS_DIR, skill, 'SKILL.md'), 'utf8');

const templateFolders = () =>
  readdirSync(SKILLS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);

const missingFrom = (from: readonly string[], of: readonly string[]) =>
  from.filter((name) => !of.includes(name)).sort();

/**
 * The drift report both directions of the set-equality check share. A bare count
 * mismatch says a folder is unaccounted for without saying which, which is the
 * whole cost of the drift this test exists to stop.
 */
function driftReport(skills: readonly string[], folders: readonly string[]): string {
  const unbacked = missingFrom(skills, folders);
  const unshipped = missingFrom(folders, skills);
  const parts: string[] = [];
  if (unbacked.length)
    parts.push(`in SKILLS with no templates/skills/ folder: ${unbacked.join(', ')}`);
  if (unshipped.length)
    parts.push(`under templates/skills/ but absent from SKILLS: ${unshipped.join(', ')}`);
  return parts.join('; ');
}

describe('SKILLS against the folders on disk', () => {
  // A name in SKILLS with no folder makes `init` throw ENOENT at runtime; a
  // folder with no name in SKILLS ships to nobody. Neither fails anywhere else.
  it('is set-equal to the folders under templates/skills/', () => {
    const folders = templateFolders();
    expect(driftReport(SKILLS, folders), driftReport(SKILLS, folders)).toBe('');
    expect([...SKILLS].sort()).toEqual([...folders].sort());
  });

  it('reports the folders missing from each side rather than a bare count', () => {
    const report = driftReport(['msg-setup', 'msg-ghost'], ['msg-setup', 'msg-orphan']);

    expect(report).toContain('msg-ghost');
    expect(report).toContain('msg-orphan');
    expect(report).toContain('no templates/skills/ folder');
    expect(report).toContain('absent from SKILLS');
  });

  it('says nothing when the two sides agree', () => {
    expect(driftReport(['msg-setup'], ['msg-setup'])).toBe('');
  });

  it('ships every portable skill as part of the full set', () => {
    expect(missingFrom(PORTABLE_SKILLS, SKILLS)).toEqual([]);
  });
});

describe('the skill payload', () => {
  it.each(SKILLS)('%s has frontmatter with a name and description', (skill) => {
    const text = skillText(skill);
    expect(text.startsWith('---\n')).toBe(true);
    const frontmatter = text.slice(4, text.indexOf('\n---', 4));
    expect(frontmatter).toMatch(/^name:\s*\S/m);
    expect(frontmatter).toMatch(/^description:\s*\S/m);
    expect(frontmatter).toContain(`name: ${skill}`);
  });

  it.each(SKILLS)('%s references no Python and no removed manifest keys', (skill) => {
    const text = skillText(skill);
    expect(text).not.toContain('roadmap_sync.py');
    expect(text).not.toContain('setup.py');
    expect(text).not.toContain('python3');
    // Dropped from the manifest; a skill still reading them would be wrong.
    expect(text).not.toMatch(/^commands:/m);
    expect(text).not.toMatch(/^skills:/m);
    expect(text).not.toMatch(/`vcs`|vcs:/);
  });

  it('ships no scripts alongside the skills — the engine is vendored instead', () => {
    for (const skill of SKILLS) {
      expect(existsSync(join(SKILLS_DIR, skill, 'scripts')), `${skill}/scripts`).toBe(false);
    }
  });

  it('splits Technical Details into Back-end and Front-end, and keeps the breakdown readiness heading', () => {
    const planItem = skillText('msg-roadmap-plan-item');
    expect(planItem).toContain('### Back-end');
    expect(planItem).toContain('### Front-end');
    expect(skillText('msg-roadmap-task-breakdown')).toContain('## Is the item ready?');
  });

  it('states the same readiness bar on both sides of the handoff', () => {
    for (const skill of ['msg-roadmap-plan-item', 'msg-roadmap-task-breakdown']) {
      const text = skillText(skill);
      expect(text, skill).toContain('traceable to a');
      expect(text, skill).toContain('concrete action on a concrete thing');
    }
  });
});

describe('the tier on every task', () => {
  it('is written by the breakdown, with the rubric and the standard default', () => {
    const text = skillText('msg-roadmap-task-breakdown');
    expect(text).toContain('**Tier:** standard — ');
    for (const tier of ['`light`', '`standard`', '`heavy`']) expect(text).toContain(tier);
    expect(text).toContain('A task file with no tier line\nis `standard`');
    expect(text).toContain('The\nsync engine reads nothing from this line.');
  });

  it('is checked by the review, as it checks the test level', () => {
    const text = skillText('msg-roadmap-task-review');
    expect(text).toContain('### 3. Criteria and tier quality');
    expect(text).toContain('`**Tier:**` line');
  });
});

describe('the unattended mode', () => {
  const UNATTENDED = [
    'msg-pre-roadmap',
    'msg-roadmap-plan-item',
    'msg-roadmap-task-breakdown',
    'msg-commit',
  ];

  it.each(UNATTENDED)('%s has one section, entered only on the caller saying so', (skill) => {
    const text = skillText(skill);
    expect(text.match(/^## When run unattended$/gm), skill).toHaveLength(1);
    expect(text).toContain('only when the caller says in so many words');
    expect(text).toContain('Never infer it from anything else');
    expect(text).toContain('then with the simplest option');
    expect(text).toContain('Write each answer to the run log');
  });

  it('counts the slice list and the commit plan as approved, and logs them', () => {
    expect(skillText('msg-roadmap-task-breakdown')).toContain(
      '**The slice list counts as approved.**',
    );
    expect(skillText('msg-commit')).toContain('**The plan counts as approved.**');
  });

  it('keeps the plan-item research agent inline and the agents folder to the four roles', () => {
    const text = skillText('msg-roadmap-plan-item');
    expect(text).not.toContain('**not** a\nfile under `templates/agents/`');
    expect(text).toContain('holds only the four role agents');
  });
});

describe('msg-autopilot', () => {
  const text = skillText('msg-autopilot');
  const template = readFileSync(join(SKILLS_DIR, 'msg-autopilot', 'brief-template.md'), 'utf8');
  const body = text.slice(text.indexOf('\n---\n', 4) + 5);

  it('says in its first lines that it runs in the main session, never in a sub-agent', () => {
    const opening = body.split('\n').slice(0, 6).join('\n');
    expect(opening).toContain('runs in the main session, never inside a sub-agent');
  });

  it('tells the orchestrator to reread itself and the brief at every item', () => {
    expect(body).toContain('Read this file and the brief again at the start of every roadmap item');
  });

  it('is not portable: the skills-only shape never offers it', () => {
    expect(PORTABLE_SKILLS as readonly string[]).not.toContain('msg-autopilot');
  });

  it('names every role and leaves their briefs to the agents', () => {
    for (const role of ROLES) expect(body).toContain(`\`${role}\``);
  });

  it('keeps the loop, the stop rules and the endings', () => {
    for (const heading of [
      '## The loop',
      '## One task',
      '## When the run stops early',
      '## Resuming',
      '## Ending',
    ]) {
      expect(body).toContain(heading);
    }
    expect(body).toContain('git checkout -b <type>/<NN>-<slug>');
    expect(body).toContain('A third stops the run');
    expect(body).toContain(
      'No ending pushes, opens a pull request, deletes a branch or retires a breakdown',
    );
  });

  it('offers three kinds of guardrail and ships none as a default', () => {
    expect(body).toContain('none\n     is a default');
    expect(template).not.toMatch(/may only\s+read|must not be started/);
  });

  it('ships a brief template with every section of a run, headed as a prompt file', () => {
    expect(template.startsWith('# Goal: ')).toBe(true);
    expect(template).toContain('**Status:** not executed\n**Rating:** —');
    for (const section of [
      '## Scope',
      '## Where things stand',
      '## Guardrails',
      '## Fixed answers',
      '## Ending',
      '## Not in this run',
    ]) {
      expect(template).toContain(section);
    }
  });

  it.each(['claude', 'codex'] as const)(
    'renders the tier table with the %s defaults from tiers.ts',
    (harness) => {
      const rendered = getHarness(harness).renderSkill(text);
      expect(rendered).not.toContain('{{tier-models}}');
      for (const tier of TIERS) {
        expect(rendered).toContain(`| \`${tier}\` | \`${DEFAULT_TIER_MODELS[harness][tier]}\` |`);
      }
    },
  );

  it('ships the brief template beside SKILL.md for each harness', () => {
    expect(describeSkills(['msg-autopilot'], ['claude', 'codex']).map((e) => e.path)).toEqual([
      '.claude/skills/msg-autopilot/SKILL.md',
      '.claude/skills/msg-autopilot/brief-template.md',
      '.agents/skills/msg-autopilot/SKILL.md',
      '.agents/skills/msg-autopilot/brief-template.md',
    ]);
  });

  it('points Codex at its own skill folder for the template', () => {
    const rendered = getHarness('codex').renderSkill(text);
    expect(rendered).toContain('.agents/skills/msg-autopilot/brief-template.md');
    expect(rendered).toContain('$msg-autopilot docs/prompts/NN-slug.md');
  });
});

describe('a documentation task', () => {
  const flat = (skill: string) => skillText(skill).replace(/\s+/g, ' ');

  it('is defined by the breakdown, with few read-checked criteria and no test', () => {
    const text = flat('msg-roadmap-task-breakdown');
    expect(text).toContain('### Documentation tasks');
    expect(text).toContain('**Kind:** documentation — README.md');
    expect(text).toContain('**Write few criteria — three to five.**');
    expect(text).toContain('**Give each one the `(read)` level.**');
    expect(text).toContain('**Never ask for a test of the document**');
    expect(text).toContain('failure paths of things the project does not own');
    expect(text).toContain('A task that changes code is not one');
  });

  it('is never sent back for a note, and its notes reach the run log and the report', () => {
    const text = flat('msg-autopilot');
    expect(text).toContain('Write each `note` line of the verdict to the run log');
    expect(text).toContain('never sends the task back and never counts as a failure');
    expect(text).toContain('A verdict that accepts with notes is a pass.');
    expect(text).toContain('- note · 04/03 · ');
    expect(text).toContain('every verifier note, as the run log holds it');
  });

  it('gets no stricter demand from the orchestrator than its task file makes', () => {
    expect(flat('msg-autopilot')).toContain(
      'Add no demand of your own, above all to a documentation task',
    );
  });
});

describe('lean building', () => {
  const flat = (skill: string) => skillText(skill).replace(/\s+/g, ' ');

  it('keeps test levels for behaviour and gives everything else the read level', () => {
    const breakdown = flat('msg-roadmap-task-breakdown');
    expect(breakdown).toContain('Its level is `(read)`');
    expect(breakdown).toContain('No test is written for it.');
    expect(breakdown).toContain('**Plan no new document unless the item names who reads it.**');

    const review = flat('msg-roadmap-task-review');
    expect(review).toContain('Rewrite its level to `(read)`');
    expect(review).toContain('`(read)` on something the running code does is a gap');
    expect(review).toContain('**Never add a criterion only to reach the count**');
  });

  it('logs over-building for every task and never sends a task back for it', () => {
    const text = flat('msg-autopilot');
    expect(text).toContain('Write each `extra` line of the verdict to the run log too');
    expect(text).toContain('So is one that accepts with `extra` lines.');
    expect(text).toContain('- extra · 04/02 · ');
  });

  it('cleans each item up once, and a failed clean-up never stops the run', () => {
    const text = flat('msg-autopilot');
    expect(text).toContain('## The clean-up');
    expect(text).toContain('**Spawn `msg-cleaner` at `heavy`**');
    expect(text).toContain('spawn `msg-cleaner` again, once, with the failing output');
    expect(text).toContain('A failed clean-up never stops the run');
    expect(text).toContain('never counts toward the three failures of a task');
    expect(text).toContain('- clean-up · 04 · removed 1, kept 1 · ');
    expect(text).toContain('has not been cleaned up yet');
    expect(text).toContain('every `extra` line with what the clean-up did about it');
  });
});

describe('parsePortableSkills', () => {
  it('accepts msg-brainstorm rather than throwing', () => {
    expect(parsePortableSkills('msg-brainstorm')).toEqual(['msg-brainstorm']);
  });

  it('enumerates all five portable names when one is unknown', () => {
    expect(() => parsePortableSkills('msg-setup')).toThrow(
      /Known: msg-brainstorm, msg-grill-me, msg-write-prompt, msg-write-prompt-slides, msg-commit/,
    );
    expect(PORTABLE_SKILLS).toHaveLength(5);
  });
});
