import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { AGENTS_DIR, SKILLS_DIR } from '../../src/core/templates';

const skillText = (skill: string) => readFileSync(join(SKILLS_DIR, skill, 'SKILL.md'), 'utf8');

const SKILLS = readdirSync(SKILLS_DIR, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

const ROLES = readdirSync(AGENTS_DIR)
  .filter((name) => name.endsWith('.md'))
  .map((name) => name.replace(/\.md$/, ''));

describe('the skill payload', () => {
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
    const planItem = skillText('roadmap-plan-item');
    expect(planItem).toContain('### Back-end');
    expect(planItem).toContain('### Front-end');
    expect(skillText('roadmap-task-breakdown')).toContain('## Is the item ready?');
  });

  it('states the same readiness bar on both sides of the handoff', () => {
    for (const skill of ['roadmap-plan-item', 'roadmap-task-breakdown']) {
      const text = skillText(skill);
      expect(text, skill).toContain('traceable to a');
      expect(text, skill).toContain('concrete action on a concrete thing');
    }
  });
});

describe('the tier on every task', () => {
  it('is written by the breakdown, with the rubric and the standard default', () => {
    const text = skillText('roadmap-task-breakdown');
    expect(text).toContain('**Tier:** standard — ');
    for (const tier of ['`light`', '`standard`', '`heavy`']) expect(text).toContain(tier);
    expect(text).toContain('A task file with no tier line\nis `standard`');
    expect(text).toContain('The\nsync engine reads nothing from this line.');
  });

  it('is checked by the review, as it checks the test level', () => {
    const text = skillText('roadmap-task-review');
    expect(text).toContain('### 3. Criteria and tier quality');
    expect(text).toContain('`**Tier:**` line');
  });
});

describe('the unattended mode', () => {
  const UNATTENDED = ['pre-roadmap', 'roadmap-plan-item', 'roadmap-task-breakdown', 'commit'];

  it.each(UNATTENDED)('%s has one section, entered only on the caller saying so', (skill) => {
    const text = skillText(skill);
    expect(text.match(/^## When run unattended$/gm), skill).toHaveLength(1);
    expect(text).toContain('only when the caller says in so many words');
    expect(text).toContain('Never infer it from anything else');
    expect(text).toContain('then with the simplest option');
    expect(text).toContain('Write each answer to the run log');
  });

  it('counts the slice list and the commit plan as approved, and logs them', () => {
    expect(skillText('roadmap-task-breakdown')).toContain('**The slice list counts as approved.**');
    expect(skillText('commit')).toContain('**The plan counts as approved.**');
  });

  it('keeps the plan-item research agent inline and the agents folder to the four roles', () => {
    const text = skillText('roadmap-plan-item');
    expect(text).not.toContain('**not** a\nfile under `${CLAUDE_PLUGIN_ROOT}/agents/`');
    expect(text).toContain('holds only the four role agents');
  });
});

describe('the skills in a home', () => {
  const flat = (skill: string) => skillText(skill).replace(/\s+/g, ' ');

  const PLANNING = [
    'pre-roadmap',
    'roadmap-plan-item',
    'roadmap-task-breakdown',
    'roadmap-task-review',
    'roadmap-sync',
    'docs-adapt',
    'api-contracts',
    'sequence-diagrams',
    'wireframes',
  ];
  const PROMPTS = ['write-prompt', 'write-prompt-slides'];
  const WRITERS = [...PLANNING, ...PROMPTS];
  const WITHOUT_THE_OLD_INSTALL = [...WRITERS, 'brainstorm', 'grill-me', 'commit'];

  const GONE = [
    'npx @lucas-gomide/msg-cli',
    'make roadmap-sync',
    'make roadmap-check',
    'msg init',
    'add-area',
    'migrate-roadmap',
    'msg uninstall',
    'Makefile',
    'scripts/roadmap-sync.mjs',
    'vendored',
  ];

  it.each(PLANNING)('%s finds the project folder', (skill) => {
    expect(flat(skill)).toContain('msg where');
    expect(flat(skill)).toContain('Project folder');
  });

  it.each(WRITERS)('%s commits what it wrote and never pushes', (skill) => {
    expect(skillText(skill)).toMatch(/^## Commit what you wrote$/m);
    expect(flat(skill)).toMatch(/never push/i);
  });

  it.each(WITHOUT_THE_OLD_INSTALL)('%s names nothing of the old install', (skill) => {
    expect(GONE.filter((words) => flat(skill).includes(words))).toEqual([]);
  });

  it.each(PROMPTS)('%s writes into the project folder, or says how to get one', (skill) => {
    expect(flat(skill)).toContain('msg where');
    expect(flat(skill)).toContain('msg add-repo');
  });

  it.each(['code-review', 'stack-review', 'address-review'])(
    '%s reads project.yml from the project folder',
    (skill) => {
      expect(flat(skill)).toContain('`project.yml` in the project folder');
    },
  );

  it('commit commits the code repository', () => {
    expect(flat('commit')).toContain('code repository');
  });

  it('roadmap-sync names no hook', () => {
    const text = flat('roadmap-sync');
    const gone = ['retire-breakdown', 'acceptance-criteria-gate'];
    expect(gone.filter((words) => text.includes(words))).toEqual([]);
  });

  it('api-contracts has no standalone fallback', () => {
    expect(flat('api-contracts')).not.toMatch(/standalone/i);
  });

  it('roadmap-task-breakdown points at msg status and names no hook or single-file item', () => {
    const text = flat('roadmap-task-breakdown');
    expect(text).toContain('msg status');
    const gone = ['acceptance-criteria-gate', 'retire-breakdown', 'single-file'];
    expect(gone.filter((words) => text.includes(words))).toEqual([]);
  });
});

describe('/msg:autopilot', () => {
  const text = skillText('autopilot');
  const template = readFileSync(join(SKILLS_DIR, 'autopilot', 'brief-template.md'), 'utf8');
  const body = text.slice(text.indexOf('\n---\n', 4) + 5);

  it('says in its first lines that it runs in the main session, never in a sub-agent', () => {
    const opening = body.split('\n').slice(0, 6).join('\n');
    expect(opening).toContain('runs in the main session, never inside a sub-agent');
  });

  it('tells the orchestrator to reread itself and the brief at every item', () => {
    expect(body).toContain('Read this file and the brief again at the start of every roadmap item');
  });

  it('names every role and leaves their briefs to the agents', () => {
    for (const role of ROLES.filter((name) => name !== 'review-agent'))
      expect(body).toContain(`\`msg:${role}\``);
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

  it('finds the project folder and uses the commands of msg', () => {
    for (const words of ['msg where', 'msg add-repo', 'msg sync --check'])
      expect(body).toContain(words);
    for (const words of ['make roadmap-', 'npx @lucas-gomide/msg-cli'])
      expect(body).not.toContain(words);
  });

  it('ties the two commits of a task together and names no removed hook', () => {
    expect(body).toContain('short hash');
    expect(body).not.toContain('acceptance hook');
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
      '## Nice to haves',
      '## Not in this run',
    ]) {
      expect(template).toContain(section);
    }
    expect(template).toContain('**Focus:** <MVP | full scope>');
    expect(template).toContain('**Effort:** <small | medium | large>');
    expect(template).toContain('**Value:** <high | medium | low>');
  });
});

describe('a documentation task', () => {
  const flat = (skill: string) => skillText(skill).replace(/\s+/g, ' ');

  it('is defined by the breakdown, with few read-checked criteria and no test', () => {
    const text = flat('roadmap-task-breakdown');
    expect(text).toContain('### Documentation tasks');
    expect(text).toContain('**Kind:** documentation — README.md');
    expect(text).toContain('**Write few criteria — three to five.**');
    expect(text).toContain('**Give each one the `(read)` level.**');
    expect(text).toContain('**Never ask for a test of the document**');
    expect(text).toContain('failure paths of things the project does not own');
    expect(text).toContain('A task that changes code is not one');
  });

  it('is never sent back for a note, and its notes reach the run log and the report', () => {
    const text = flat('autopilot');
    expect(text).toContain('Write each `note` line of the verdict to the run log');
    expect(text).toContain('never sends the task back and never counts as a failure');
    expect(text).toContain('A verdict that accepts with notes is a pass.');
    expect(text).toContain('- note · 04/03 · ');
    expect(text).toContain('every verifier note, as the run log holds it');
  });

  it('gets no stricter demand from the orchestrator than its task file makes', () => {
    expect(flat('autopilot')).toContain(
      'Add no demand of your own, above all to a documentation task',
    );
  });
});

describe('lean building', () => {
  const flat = (skill: string) => skillText(skill).replace(/\s+/g, ' ');

  it('keeps test levels for behaviour and gives everything else the read level', () => {
    const breakdown = flat('roadmap-task-breakdown');
    expect(breakdown).toContain('Its level is `(read)`');
    expect(breakdown).toContain('No test is written for it.');
    expect(breakdown).toContain('**Plan no new document unless the item names who reads it.**');

    const review = flat('roadmap-task-review');
    expect(review).toContain('Rewrite its level to `(read)`');
    expect(review).toContain('`(read)` on something the running code does is a gap');
    expect(review).toContain('**Never add a criterion only to reach the count**');
  });

  it('logs over-building for every task and never sends a task back for it', () => {
    const text = flat('autopilot');
    expect(text).toContain('Write each `extra` line of the verdict to the run log too');
    expect(text).toContain('So is one that accepts with `extra` lines.');
    expect(text).toContain('- extra · 04/02 · ');
  });

  it('cleans each item up once, and a failed clean-up never stops the run', () => {
    const text = flat('autopilot');
    expect(text).toContain('## The clean-up');
    expect(text).toContain('**Spawn `msg:cleaner` at `heavy`**');
    expect(text).toContain('spawn `msg:cleaner` again, once, with the failing output');
    expect(text).toContain('A failed clean-up never stops the run');
    expect(text).toContain('never counts toward the three failures of a task');
    expect(text).toContain('- clean-up · 04 · removed 1, kept 1 · ');
    expect(text).toContain('has not been cleaned up yet');
    expect(text).toContain('every `extra` line with what the clean-up did about it');
  });
});

describe('the MVP focus', () => {
  const flat = (skill: string) => skillText(skill).replace(/\s+/g, ' ');
  const BY_HAND = [
    'brainstorm',
    'grill-me',
    'pre-roadmap',
    'roadmap-plan-item',
    'roadmap-task-breakdown',
    'roadmap-task-review',
  ];

  it.each(BY_HAND)('%s asks the MVP question first, once, with yes recommended', (skill) => {
    const text = flat(skill);
    expect(skillText(skill).match(/^## MVP focus$/gm), skill).toHaveLength(1);
    expect(text).toContain('**Ask first, once.**');
    expect(text).toContain('"Do you want to focus on MVP?"');
    expect(text).toContain('yes, marked recommended');
    expect(text).toContain('when the caller told you the answer in so many words');
    expect(text).toContain('already answered it earlier in this conversation');
    expect(text).toContain('**With no**, nothing in this section applies.');
  });

  it.each(['brainstorm', 'grill-me'])(
    '%s sorts before it asks, labels the MVP option and hands back what was set aside',
    (skill) => {
      const text = flat(skill);
      expect(text).toContain('**Sort before you ask.**');
      expect(text).toContain('Everything else is nice to have.');
      expect(text).toContain('Label it `(Recommended — MVP option)`');
      expect(text).toContain('**Never drop a must to make the scope smaller.**');
      expect(text).toContain('`Nice to haves` list');
    },
  );

  it('is asked first by the intake, and the answer is told to brainstorm and grill', () => {
    const text = flat('autopilot');
    expect(text).toContain('2. **Ask "Do you want to focus on MVP?"**');
    expect(text).toContain('so it does not ask the MVP question again');
    expect(text).toContain('Ask the MVP question first here too');
    expect(text).toContain('decide all of this for the must-haves only');
  });

  it('offers the extras once, by least effort then most value, and drops none', () => {
    const text = flat('autopilot');
    expect(text).toContain(
      '**Extras are offered once**, after the grill and before the brief is written',
    );
    expect(text).toContain('Never in the middle of the interview');
    expect(text).toContain('least effort first, and at the same effort, most value first');
    expect(text).toContain('"The scope is enough" is the recommended option, and the MVP option');
    expect(text).toContain('What is not picked goes under `## Nice to haves` in the brief');
    expect(text).toContain('builds no nice-to-have the user did not pick');
    expect(text).toContain('never drops a must-have to make the scope smaller');
  });

  it('builds on a finished brief in a later session, under a new number', () => {
    const text = flat('autopilot');
    expect(text).toContain('## A later session');
    expect(text).toContain(
      "**Offer the brief's nice-to-haves again**, in the order the brief holds them",
    );
    expect(text).toContain(
      '**What is picked becomes the scope of a new brief**, with its own number',
    );
    expect(text).toContain("carried into the new brief's `## Nice to haves`");
  });

  it('leaves a full-scope run as it was', () => {
    const text = flat('autopilot');
    expect(text).toContain('**With `full scope`**, nothing is sorted and no extras are offered.');
    expect(text).toContain('A brief with no `**Focus:**` line is full scope.');
  });

  it.each(['pre-roadmap', 'roadmap-plan-item', 'roadmap-task-breakdown'])(
    '%s reads the focus from the brief when unattended, and never asks',
    (skill) => {
      const text = flat(skill);
      const unattended = text.slice(text.indexOf('## When run unattended'));
      expect(unattended).toContain("read it from the brief's `**Focus:**` line, and never ask");
      expect(unattended).toContain('A brief with no such line is full scope.');
      expect(unattended).toContain('the smallest option that still meets the must-haves');
    },
  );

  it.each(['pre-roadmap', 'roadmap-plan-item'])(
    '%s records the must-haves only and keeps the rest under Nice to haves',
    (skill) => {
      const text = flat(skill);
      expect(text).toContain('**Offer the extras once**');
      expect(text).toContain('least effort first, and at the same effort, most value first');
      expect(text).toContain('**Keep what was not picked**');
      expect(text).toContain('## Nice to haves');
      expect(text).toContain('Never drop one');
    },
  );

  it('writes no task for a nice-to-have, and the review pulls none back in', () => {
    expect(flat('roadmap-task-breakdown')).toContain(
      '**Write no task and no criterion for a nice-to-have.**',
    );
    const review = flat('roadmap-task-review');
    expect(review).toContain('a nice-to-have is never a gap');
    expect(review).toContain('**Missing slices** — write no task for a nice-to-have');
    expect(review).toContain('**User experience coverage** — a screen, a state or a flow step');
  });
});
