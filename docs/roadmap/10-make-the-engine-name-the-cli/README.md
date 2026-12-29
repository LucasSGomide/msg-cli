# 10 — Make the engine name the CLI

**Depends on:** — · **Status:** done · **Estimate:** 2 · **Merged:** 2026-12-29

## Context

This project is a command-line tool called msg. It supports a way of planning software work in documents. Committed work is written down as roadmap items, each item is broken into tasks, and each task is a file that ends in a list of acceptance criteria written as checkboxes. Several tables in those documents are never written by hand: which items are ready, which are blocked, how far a breakdown has come. One program computes them from the documents and writes them back. The project calls that program the engine.

The engine was written when the planning documents lived inside the code repository they describe. There it was copied into the repository as a script, and a `Makefile` gave it two names: one to rewrite the tables and one to check that they are up to date. The engine's own messages still speak of that world. When its check finds a table out of date, it ends by telling the reader to run the `Makefile` name for the rewrite. When it finds a roadmap item stored the old way, as one file and not as a folder, it names a command that moved such files. When the folder of roadmap items is missing, it names the installer that used to create it.

None of that exists any more. The planning documents have moved into a home, which is a git repository of the developer's own, with one folder for each code repository. Such a folder is called a project. A home holds no `Makefile` and no copy of the engine: the engine is built into the msg command, and the developer runs it as `msg sync`, or as `msg sync --check` for the check. The command that moved single-file items and the old installer were removed from the tool. So a developer who runs the check in a home and has a stale table is told to run something that is not there, and has to know from memory what was meant.

This item makes the engine say what is true today. The message for a stale table names `msg sync`. The message for an item that is still one file says where the file has to go and names no command, because moving one file by hand is all there is to do. The message for a missing roadmap folder says to create it or to correct the path in the project's manifest, the file that names the planning folders. The comments at the top of the engine, which describe a script copied into a repository, are corrected to describe a project folder in a home.

One line the engine writes into a document changes too. The index of task breakdowns says, when no breakdown is open, that one is created with a certain skill, a set of instructions an AI coding assistant follows. A later piece of work ships those skills as a plugin, under new names, and the line has to carry the new name. The engine also starts to keep that line current: a project whose index still holds the line in older words is reported as stale once, and the next `msg sync` rewrites it. The index a new project starts with holds the same line, word for word, so a new project is never stale on its first check.

The last change removes a copy. The command `msg status` lists tasks that were left half accepted, and it counts the open steps of a hand-run test script. To tell a ticked box from an open one it needs the rule the engine uses, but the engine kept that rule to itself, so `msg status` carries a second copy of it with a comment that says so. Two copies of one rule drift apart. The engine now offers its reading of a checkbox line to the rest of the tool, and `msg status` uses it and holds no pattern of its own.

Nothing a user types changes. The engine keeps its place and its name in the source tree, because the tool's build and several tests find it there.

## Technical Details

### Back-end

The project has no rule doc for the back-end. `docs/naming.md` is the only rule doc and holds no rule yet, so the work follows the code under `src/` and `templates/scripts/`, and the conventions in `CLAUDE.md`. The brief's guardrails hold throughout: this repository's own copy of the engine, `scripts/roadmap-sync.mjs`, is not touched, and no dependency is added.

**Messages.** In `templates/scripts/roadmap-sync.mjs` the constant `SYNC_COMMAND` becomes `msg sync`, so the line `run` writes on a failed check ends ``Run `msg sync`.`` In `loadRoadmap`, the problem pushed for a leftover `NN-slug.md` becomes `<roadmap>/<name>: a roadmap item is a folder now — move it to <slug>/README.md`, and the comment above the loop stops promising a command. In `run`, the error for a missing roadmap folder becomes `error: <roadmap>/ does not exist — create the folder or correct structure.roadmap in project.yml`. Its exit code stays `2`.

**The no-breakdown line.** The constant `BREAKDOWN_SKILL` becomes `/msg:roadmap-task-breakdown`, so `noBreakdownLine()` returns ``_No breakdown is open. Create one with `/msg:roadmap-task-breakdown NN`._``. `tasksReadme` gains one case: with no open breakdown and no table in the tasks index, a line that `NO_BREAKDOWN_RE` matches is replaced by `noBreakdownLine()`. That is what makes an index with the old words stale once and rewritten by `msg sync`. `templates/project/tasks-README.md` line 13 becomes that exact line, so the index `msg add-repo` writes is never stale, and the comment above `NO_BREAKDOWN_RE` that says the seeded README uses other words is corrected.

**Comments.** The file's opening comment says paths come from `project.yml` in the project folder, that the engine is bundled into the msg command, and that it runs as `msg sync` and `msg sync --check`; it no longer says the file is vendored, that `msg init` writes the manifest, or that it runs as `node scripts/roadmap-sync.mjs`. The comment on `validateManifest` and the one in `tasksReadme` name `msg sync --check` where they name `make roadmap-check`. The comment above the self-execute check at the end of the file says which callers still run the file as a script (the golden tests) and no longer says `msg init` vendors it. The check itself does not change.

**Reading a checkbox.** The engine exports a function, `checkboxState(line)`, that returns `'x'` for a ticked checkbox line, `' '` for an open one and `null` for any other line. It is the one place `CHECKBOX_RE` is applied; `loadTasks` uses it. `src/commands/status.ts` imports it for `openSteps`, and its own `CHECKBOX_RE` and the comment above it are deleted.

**Tests and fixtures.** The tests that pin the old strings change with them: `test/integration/sync.test.ts` (the stale message and the missing-folder error), `test/unit/engine-pure.test.ts` (the single-file problem, now asserting that it names `README.md` and no `msg migrate-roadmap`), and the golden files under `test/fixtures/golden/`, rewritten with `UPDATE_GOLDEN=1`. The nine fixture projects whose `docs/tasks/README.md` holds the old line take the new one, except one test that proves an index with the old words is rewritten. A unit test covers `checkboxState` for a ticked, an open and a plain line. `test/integration/status.test.ts` keeps passing unchanged, which proves `msg status` still counts open steps.

### Front-end

None. The item has no screen.

### Technical References

- None. The brief asked for no research.

## As built

- The engine now rewrites an existing no-breakdown line. Before, it returned the text unchanged when there was no table, so a line in older words would have stayed for good.
- The engine exports a function, `checkboxState(line)`, and not the pattern, so `msg status` no longer keeps a copy of how a checkbox is read.

## Blockers

- The brief says a project synced before this change shows its no-breakdown line as stale once. Today the engine never rewrites an existing line: `tasksReadme` at `templates/scripts/roadmap-sync.mjs:856` returns the text unchanged when there is no table. The item therefore adds that rewrite, and makes the seeded index at `templates/project/tasks-README.md:13` hold the engine's exact line. Without the second change every new project would fail its first `msg sync --check`.
