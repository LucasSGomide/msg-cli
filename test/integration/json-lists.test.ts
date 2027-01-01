import { afterEach, beforeEach, expect, it } from 'vitest';

import { newState, writeState } from '../../src/core/state';
import { NOW, planningProject, type PlanningProject } from '../tools/planning-project';

let p: PlanningProject;

beforeEach(async () => {
  p = await planningProject();
});

afterEach(() => p.remove());

// Other programs read these lists. So what msg prints is written out here, each field in its place.
it('prints the open items, the prompts and the explorations as JSON with these fields', async () => {
  const done = { done: NOW };
  p.write(
    'docs/roadmap/01-share/README.md',
    '# 01 — Share a list\n\n**Kind:** feature · **Depends on:** — · **Status:** not-started\n',
  );
  p.write(
    'docs/tasks/01-share/01-store.md',
    '# 01 — Store the link\n\n**Tier:** light · **Kind:** code · **Depends on:** —\n',
  );
  writeState(`${p.project}/docs/roadmap/01-share`, {
    ...newState('01', 'feature', NOW),
    steps: {
      idea: done,
      design: { ...done, none: 'it has no screen' },
      item: done,
      tasks: done,
      review: { ...done, summary: 'fine' },
    },
  });
  p.write('docs/prompts/01-clean.md', '# Goal: Clean up\n\n**Status:** not-started\n');
  p.write('docs/explorations/01-spike.md', '# 01 — A spike\n\n**Status:** parked\n');
  const printed = async (list: string) => (await p.msg(p.repo, list, '--json')).out.join('\n');

  expect(await printed('status')).toBe(`[
  {
    "item": "01",
    "slug": "01-share",
    "title": "Share a list",
    "kind": "feature",
    "state": "not-started",
    "step": "build",
    "do": "/msg:build 01",
    "note": null,
    "doc": "${p.project}/docs/roadmap/01-share/README.md",
    "folder": "${p.project}/docs/roadmap/01-share",
    "tasks": "${p.project}/docs/tasks/01-share",
    "done": [
      "idea",
      "design",
      "item",
      "tasks",
      "review"
    ],
    "build": {
      "started": false,
      "count": 1,
      "task": {
        "number": "01",
        "title": "Store the link"
      },
      "attempt": 1,
      "fix": false,
      "branch": null,
      "open": true,
      "action": "implement",
      "reason": null,
      "label": "task 01 of 01"
    },
    "ship": null,
    "waitsFor": []
  }
]`);
  expect(await printed('prompt')).toBe(`[
  {
    "number": "01",
    "title": "Clean up",
    "doc": "${p.project}/docs/prompts/01-clean.md",
    "state": "not-started",
    "do": "/msg:run-prompt 01"
  }
]`);
  expect(await printed('exploration')).toBe(`[
  {
    "number": "01",
    "title": "A spike",
    "doc": "${p.project}/docs/explorations/01-spike.md",
    "state": "parked",
    "do": null
  }
]`);
});
