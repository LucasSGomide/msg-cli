# Goal: Build the `msg-docs-adapt` skill that interviews the user about how a project departs from its rule docs and rewrites them in their existing shape

**Status:** executed on 2026-11-03
**Rating:** 8

## Context

`msg init` gives a project its rule docs (`architecture-api`, `architecture-web`,
`stack-api`, `stack-web`, `auth`, `design`, `naming`) in one of two states:
seeded with msg-cli's opinionated defaults, or as near-empty stubs. Neither
helps when a new project wants most of the standards but not all of them. The
user has to hand-edit seven docs, and nothing keeps the edits in the shape the
docs already use.

The motivating case: a new project that keeps the house standards but runs on
Next.js with SQLite, with a mobile-first design because it ships as a PWA the
user installs as an app. The seeded docs assume React + Vite on the web side
and a separate API package — wrong stack, wrong split, wrong design baseline.

`msg-docs-adapt` fixes this. It reads the project's current docs, grills the
user about what this project does differently (stack, architecture, design,
naming, auth), proposes the changes, and rewrites the docs to match — keeping
each doc's headings, rule format and numbering. It works right after `init`
or at any later point in a project's life.

## Constraints

1. New skill `msg-docs-adapt` under `templates/skills/msg-docs-adapt/SKILL.md`.
   Add it to `SKILLS` in `src/core/templates.ts`. Do **not** add it to
   `PORTABLE_SKILLS` — it reads `project.yml` and the area docs it points at.
2. It edits the **scaffolded project's** docs (`docs/<area>.md` and
   `project.yml`), never msg-cli's `templates/docs/` seeds.
3. The standard to keep is **inferred from each doc as it is now**: its
   headings, section order, rule format (one imperative plus one line of why),
   tables, gotcha format. No dependency on prompt 08's guidelines blocks, and
   no copy of the structure held inside the skill. If a guidelines block is
   present in a doc, it is part of what the doc says and is respected.
4. It uses `msg-grill-me` to interview the user, walking one area at a time.
   It asks only about what differs from the current docs; anything the user
   keeps stays untouched.
5. It may **add, drop or merge areas** (e.g. collapse `architecture-web` and
   `architecture-api` into one for a single Next.js app), updating
   `project.yml` to match. Every area change is proposed and approved before
   it is written.
6. It runs on **any docs, any time**: seeded docs are edited in place; empty
   stubs are filled from the interview answers, following the shape the stub
   itself sets out.
7. Rule numbering follows the docs' own rule: never renumber. New rules are
   appended. A rule that no longer applies is not deleted silently — the user
   decides how it is retired, because roadmap items may cite it by number.
8. When run on a project that already has roadmap items or tasks, it checks
   them for citations of rules or area labels it is about to change, drop or
   merge, and reports them before writing.
9. Report the full set of proposed changes per doc before applying, then apply
   only what the user approved.
10. Keep `test/unit/skills.test.ts` passing — the `SKILLS` list and the
    `templates/skills/` folders stay set-equal.
11. List the new skill in `README.md`, `src/usage.ts` and the `msg-setup`
    skill alongside the others.

## Tone

`SKILL.md` follows the voice of the existing `msg-*` skills: short sentences,
plain words, imperative instructions to the agent running it, no preamble.
The rewritten docs match the voice of the doc they replace.

## Output

A new `templates/skills/msg-docs-adapt/SKILL.md`, a one-line addition to
`SKILLS` in `src/core/templates.ts`, and README/usage/`msg-setup` updates.
