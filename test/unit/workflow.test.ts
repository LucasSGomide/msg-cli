import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { loadConfig } from '../../templates/scripts/roadmap-sync.mjs';
import { findItem } from '../../src/core/item';
import { newState, STEPS, writeState, type ItemState, type Step } from '../../src/core/state';
import { hasWeb, hashOf, isAhead, nextOf, nextStep, openItems } from '../../src/core/workflow';

const NOW = '2026-12-27T12:00:00.000Z';
const HASH = 'a'.repeat(64);
const WEB = { web: true, designHash: HASH };

const done = { done: NOW };
const page = { done: NOW, file: 'design.html' };
const shown = { done: NOW, hash: HASH, by: 'Ana' };
const reviewed = { done: NOW, summary: 'no gap' };

function state(steps: ItemState['steps']): ItemState {
  return { ...newState('03', 'feature', NOW), steps };
}

describe('nextStep', () => {
  it.each([
    ['nothing is recorded', {}, 'idea'],
    ['the idea is', { idea: done }, 'design'],
    ['the design is a page', { idea: done, design: page }, 'validate'],
    ['the page was validated', { idea: done, design: page, validate: shown }, 'item'],
    ['the item is written', { idea: done, design: page, validate: shown, item: done }, 'tasks'],
    [
      'the tasks are written',
      { idea: done, design: page, validate: shown, item: done, tasks: done },
      'review',
    ],
    [
      'the tasks were reviewed',
      { idea: done, design: page, validate: shown, item: done, tasks: done, review: reviewed },
      'build',
    ],
  ] as [string, ItemState['steps'], Step][])('is due %s: %o then %s', (_, steps, step) => {
    expect(nextStep(state(steps), WEB).step).toBe(step);
  });

  it('is nothing once the build is recorded', () => {
    const steps = {
      idea: done,
      design: page,
      validate: shown,
      item: done,
      tasks: done,
      review: reviewed,
      build: done,
    };

    expect(nextStep(state(steps), WEB)).toEqual({ step: null });
  });

  it('never asks to validate a design that is none', () => {
    const none = { done: NOW, none: 'the project has no web app' };

    expect(nextStep(state({ idea: done, design: none }), { web: false })).toEqual({ step: 'item' });
    expect(nextStep(state({ idea: done, design: none, item: done }), { web: true }).step).toBe(
      'tasks',
    );
  });

  it('asks to validate again when the page no longer has the stamped hash, and says why', () => {
    const steps = { idea: done, design: page, validate: shown, item: done, tasks: done };
    const changed = nextStep(state(steps), { web: true, designHash: 'b'.repeat(64) });
    const gone = nextStep(state(steps), { web: true });

    expect(changed.step).toBe('validate');
    expect(changed.note).toBeTruthy();
    expect(gone).toEqual(changed);
    expect(nextStep(state(steps), WEB)).toEqual({ step: 'review' });
  });

  it('says a project with a web app needs a design, and says nothing to one without', () => {
    expect(nextStep(state({ idea: done }), { web: true }).note).toBeTruthy();
    expect(nextStep(state({ idea: done }), { web: false })).toEqual({ step: 'design' });
    expect(nextStep(state({ idea: done }), {})).toEqual({ step: 'design' });
  });

  it('says so when the page to validate is no longer the one that was recorded', () => {
    const steps = { idea: done, design: { ...page, hash: HASH } };

    expect(nextStep(state(steps), WEB)).toEqual({ step: 'validate' });
    expect(nextStep(state(steps), { web: true, designHash: 'b'.repeat(64) }).note).toBeTruthy();
  });

  it('has a note only for those three', () => {
    expect(nextStep(state({}), WEB)).toEqual({ step: 'idea' });
    expect(nextStep(state({ idea: done, design: page }), WEB)).toEqual({ step: 'validate' });
  });
});

describe('isAhead', () => {
  it('holds for a step that comes after the one that is due', () => {
    expect(isAhead('item', { step: 'design' })).toBe(true);
    expect(isAhead('design', { step: 'design' })).toBe(false);
    expect(isAhead('idea', { step: 'design' })).toBe(false);
  });

  it('holds for no step when nothing is due', () => {
    expect(STEPS.some((step) => isAhead(step, { step: null }))).toBe(false);
  });
});

describe('an item of a project', () => {
  let root: string;

  beforeEach(() => {
    root = realpathSync(mkdtempSync(join(tmpdir(), 'msg-workflow-')));
    vi.stubEnv('HOME', join(root, 'user'));
    vi.stubEnv('MSG_HOMES', join(root, 'homes'));
    vi.stubEnv('GIT_CONFIG_GLOBAL', join(root, 'gitconfig'));
    vi.stubEnv('GIT_CONFIG_NOSYSTEM', '1');
    write('project.yml', 'project:\n  parts: both\n');
    write('docs/roadmap/README.md', '# Roadmap\n');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(root, { recursive: true, force: true });
  });

  function write(path: string, text: string): string {
    const file = join(root, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
    return file;
  }

  /** An item of the project, with the state it has when `steps` is given. */
  function addItem(slug: string, steps?: ItemState['steps'], kind = 'feature'): void {
    const number = slug.slice(0, 2);
    write(
      `docs/roadmap/${slug}/README.md`,
      `# ${number} — Item ${number}\n\n**Kind:** ${kind} · **Depends on:** — · **Status:** planning\n`,
    );
    if (steps) {
      writeState(join(root, 'docs/roadmap', slug), {
        ...newState(number, 'feature', NOW),
        steps,
      });
    }
  }

  const cfg = () => loadConfig(root);
  const next = (number: string) => nextOf(cfg(), findItem(cfg(), number));

  it('has a command for each step, which names the item', () => {
    const path = write('docs/roadmap/03-share/design.html', 'the page');
    const all = {
      idea: done,
      design: page,
      validate: { ...shown, hash: hashOf(path)! },
      item: done,
      tasks: done,
      review: reviewed,
    };
    const commands = STEPS.map((_, count) => {
      // The first `count` steps are recorded.
      addItem('03-share', Object.fromEntries(Object.entries(all).slice(0, count)));
      const due = next('03');
      return [due.step, due.do];
    });

    expect(commands.map(([step]) => step)).toEqual([...STEPS]);
    for (const [, command] of commands) expect(command).toMatch(/^\/msg:[a-z]+ 03$/);
    expect(commands.at(-1)).toEqual(['build', '/msg:build 03']);
  });

  it('has no step due, no command and a note when msg keeps no state for it', () => {
    addItem('03-share', undefined, 'hotfix');

    expect(next('03')).toMatchObject({ kind: 'hotfix', step: null, do: null, done: [] });
    expect(next('03').note).toBeTruthy();
  });

  it('reads whether the project has a web app from its manifest', () => {
    expect(hasWeb(cfg())).toBe(true);

    for (const [parts, web] of [
      ['web', true],
      ['api', false],
      ['none', false],
    ] as const) {
      write('project.yml', `project:\n  parts: ${parts}\n`);
      expect(hasWeb(cfg())).toBe(web);
    }

    write('project.yml', 'structure:\n  roadmap: docs/roadmap/\n');
    expect(hasWeb(cfg())).toBeUndefined();
  });

  it('leaves an item with no state alone, also when its document cannot be read', () => {
    addItem('03-share', { idea: done });
    write('docs/roadmap/02-old/README.md', 'Written before items had a title line.\n');

    expect(openItems(cfg()).map(({ item }) => item)).toEqual(['03']);
  });
});
