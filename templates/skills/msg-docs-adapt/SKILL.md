---
name: msg-docs-adapt
description: Adapt a project's rule docs — architecture, stack, design, naming, auth — to how this project actually differs from them, by interviewing the user and rewriting each doc in its existing shape. Use right after `msg init` when the seeded standards are close but not right (a different framework, database, design baseline), when filling empty rule-doc stubs, or when the user says "adapt the docs", "change the stack in the docs" or "we're using X instead".
---

# Adapt the rule docs to this project

`msg init` leaves a project with rule docs that are either seeded with msg-cli's
defaults or empty stubs. A new project usually wants most of a standard but not
all of it — Next.js instead of React + Vite, SQLite instead of Postgres, a
mobile-first PWA instead of a desktop app. This skill finds out what differs,
then rewrites the docs so they say that, in the shape they already have.

It edits the project's own docs and `project.yml`. Nothing else.

Invocation: `/msg-docs-adapt` for every area, or `/msg-docs-adapt <area>` for
one. It works right after `init` or at any later point.

## Locate context

Read `project.yml` first. `areas` maps each area label to its rule doc; resolve
every doc through it — never hard-code `docs/<area>.md`, which is only the
default.

- **No `project.yml`** — this is not a msg-cli planning workspace. Say so and
  stop. Point at `npx @lucas-gomide/msg-cli init`.
- **An area whose doc is missing** — report it as a finding; do not create the
  file silently.

Then read every area doc in full, and the repo itself: `package.json`, lockfiles,
config files, the source layout. Anything the repo already answers — "this is a
Next.js app", "there is no `packages/` folder" — is a fact, not a question.

## Infer each doc's shape

The shape to keep comes from the doc as it is now, not from anything this skill
holds. Before changing a doc, write down for yourself:

- Its headings, and their order.
- How a rule is written — usually one imperative and one line of why.
- How rules are numbered, and whether the doc says to append rather than
  renumber.
- Its tables and their columns (for example `Concern | Choice | Why this one`).
- How gotchas are written — usually a symptom, then the rule.
- Any tags or conventions it defines (for example `[auto]` / `[manual]`).
- Any guidelines block or "how to read this doc" section. It is part of the
  doc, and it binds every edit.

An empty stub has a shape too: its title, its one-line purpose, and whatever
it says about how rules are written. Fill it in that shape.

## Flow

1. **Summarise the starting point.** One short line per area: seeded or stub,
   and the main choices it makes today (framework, database, layout, design
   bar). Name anything the repo already contradicts.
2. **Grill.** Invoke `msg-grill-me` at `med` effort and verbosity unless the
   user's own words already imply a level — relay their words rather than
   picking one. Walk **one area at a time**. Ask only what differs from the
   doc: "the doc says Vite — keep it?" is not a question when the repo already
   has `next.config.ts`. Anything the user keeps stays untouched.
   Branches to cover, as they apply:
   - **Stack** — framework, database, ORM, test tools, lint, styling.
   - **Architecture** — one app or separate API and web; layers and where code
     goes; data access.
   - **Design** — target devices (mobile-first?), install as an app (PWA),
     the accessibility bar, offline behaviour.
   - **Naming** — folder and file suffixes that no longer fit the new layout.
   - **Auth** — whether there is a sign-in at all, and what implements it.
3. **Decide the areas.** See "Changing areas" below. Every add, drop or merge
   is proposed and approved before anything is written.
4. **Check citations.** Search the roadmap, tasks, explorations and ditched
   folders (from `structure` in `project.yml`) for any rule number or area
   label you are about to change, retire or merge. List each hit — file, line,
   what it cites — before writing. Let the user decide what happens to them.
5. **Propose.** Per doc, list every change: rules added, rules rewritten, rules
   retired, sections touched, table rows changed. Short, specific, one line
   each. Nothing is written yet.
6. **Apply** only what the user approved, then report what changed, one line
   per doc. If `make roadmap-check` exists, run it and report the result.

## Writing the changes

- **Keep the shape.** Same headings, same order, same rule format, same table
  columns, same voice. A doc about Next.js reads like the doc about Vite it
  replaced.
- **Every new rule has its why.** If the user's answer gives no reason, ask
  for one. A rule with no why is a preference.
- **Never renumber.** New numbered rules and gotchas are appended at the end
  of their list.
- **Never delete a numbered rule silently.** Roadmap items cite rules by
  number. When one no longer applies, ask how to retire it — for example,
  keep the number with a one-line "retired: <reason>" in place of the rule —
  and do what the user picks.
- **Rewrite rather than append when a choice changes.** A stack table row
  that says `Vite` becomes `Next.js`, with a new why. Do not leave both.
- **Fix cross-doc links.** When a doc is renamed, merged or dropped, update
  every link to it in the other area docs.
- **Write only what was agreed.** An answer from the interview is a rule; a
  guess is not. When a section has nothing agreed for it, leave it as it was.

## Changing areas

Areas live in `project.yml` under `areas`: the key is the label roadmap items
use, the value is the doc.

- **Add a known area** with `npx @lucas-gomide/msg-cli add-area <slug>` — it
  writes the doc and the manifest line. Pass `--seed` only if the user wants
  the default content as a starting point.
- **Add a custom area** by appending one line under `areas:` and writing the
  doc. Edit `project.yml` as text so its comments survive.
- **Drop an area** by removing its line from `areas`. Ask before deleting the
  doc file itself.
- **Merge areas** by pointing both labels at one doc, rather than removing a
  label. Other skills look areas up by label — the planning skills expect
  `Back-end` and `Front-end` — so a single Next.js app keeps both labels and
  gives each a section in the shared doc.

Say what a change does to the pipeline before the user approves it. Removing
`Front-end` removes the mandatory User Experience section from roadmap items.
Removing `Back-end` stops the API contract and sequence-diagram skills from
finding a rule doc.

## Rules

- Never edit msg-cli's own templates. This skill changes the project's copy.
- Never write a rule nobody agreed to.
- Never renumber, and never retire a rule without asking.
- Report the full set of changes before applying any of them.
- An adapted doc no longer matches what `init` wrote, so `msg uninstall` will
  keep it as the project's own. That is expected; mention it once if the user
  asks about uninstalling.
