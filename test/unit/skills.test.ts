import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { parsePortableSkills, PORTABLE_SKILLS, SKILLS, SKILLS_DIR } from '../../src/core/templates';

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

  it('keeps the plan-item research agent inline and the agents folder to the three roles', () => {
    const text = skillText('msg-roadmap-plan-item');
    expect(text).not.toContain('**not** a\nfile under `templates/agents/`');
    expect(text).toContain('holds only the three role agents');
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
