# 02 — Share the engine's checkbox reading with msg status

**Roadmap:** [10](../../roadmap/10-make-the-engine-name-the-cli/README.md) · **Scope:** back-end · **Depends on:** 01

**Tier:** light — one function exported, one copy deleted, no decision left

## Context

This project is a command-line tool called msg. It supports planning software work in documents. A task is one file that ends in a list of acceptance criteria written as checkboxes, and beside the task files of a roadmap item sits a script of steps to run by hand, whose steps are checkboxes too. A ticked box means done; an open box means not yet.

Two parts of the tool read those boxes. The first is the engine, the program that computes the state of the roadmap from the documents: it counts the ticked and open criteria of each task. The second is the command `msg status`, which lists what was left half accepted. For task files it asks the engine. For the hand-run script it has to count open steps itself, because the engine never reads that file.

To count them, `msg status` needs the rule that says what a checkbox line looks like. The engine has that rule, but kept it to itself. So when `msg status` was written, the rule was written a second time there, with a comment admitting it is a copy. That was the only choice then, because the engine could not be edited in that piece of work.

Two copies of one rule drift apart. If the engine one day accepts a different kind of bullet as a checkbox, `msg status` would go on counting the old way, and the two would disagree about whether a script is finished.

This slice removes the copy. The engine offers a small function that takes one line of text and says whether it is a ticked checkbox, an open one, or no checkbox at all. The engine uses it for its own counting, and `msg status` uses it for the hand-run script. Nothing a user sees changes: `msg status` prints exactly what it printed before. It is its own slice because it is a change in how the code is shared, and can be checked by the existing tests of `msg status` passing unchanged.

## Technical details

- **Back-end** — `templates/scripts/roadmap-sync.mjs` exports `checkboxState(line)`: `'x'` for a ticked checkbox line (`[x]` or `[X]`), `' '` for an open one, `null` for any other line. It is the one place `CHECKBOX_RE` is applied; `CHECKBOX_RE` itself stays private.
- **Back-end** — `loadTasks` counts boxes through `checkboxState`.
- **Back-end** — `src/commands/status.ts` imports `checkboxState` for `openSteps`; its own `CHECKBOX_RE` and the comment above it are deleted.
- **Back-end** — a unit test for `checkboxState` goes in `test/unit/engine-pure.test.ts`. `test/integration/status.test.ts` is not edited.

## Acceptance criteria

- [x] `(unit)` `checkboxState` returns `'x'` for `- [x] done` and `  - [X] done`, `' '` for `- [ ] open`, and `null` for a plain bullet and for a heading
- [x] `(integration)` the existing tests of `msg status` pass unchanged, the one that counts the open steps of a `test-script.md` included
- [x] `(read)` `src/commands/status.ts` holds no regular expression for a checkbox, and `CHECKBOX_RE` appears in one statement of the engine besides its definition

## References

- [Roadmap item](../../roadmap/10-make-the-engine-name-the-cli/README.md) — the full picture

## Implement with

No project skill covers this; work directly from this file.
