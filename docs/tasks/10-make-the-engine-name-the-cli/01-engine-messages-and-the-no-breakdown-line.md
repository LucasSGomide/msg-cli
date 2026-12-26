# 01 — Engine messages and the no-breakdown line name what exists

**Roadmap:** [10](../../roadmap/10-make-the-engine-name-the-cli/README.md) · **Scope:** back-end · **Depends on:** —

**Tier:** standard — string changes plus one new case in how the tasks index is rewritten, with golden files to regenerate

## Context

This project is a command-line tool called msg. It supports planning software work in documents: roadmap items, tasks, and tables that show how far each has come. Those tables are never written by hand. One program, which the project calls the engine, computes them from the documents and writes them back. The developer runs it as `msg sync`, and as `msg sync --check` to learn whether a table is out of date.

The engine was written when the planning documents lived inside the code repository they describe. Its messages still belong to that time. A failed check ends by telling the reader to run a `Makefile` name. A roadmap item stored the old way, as one file, is answered with the name of a command that moved such files. A missing roadmap folder is answered with the name of an installer. All three are gone: the documents now live in a home, a git repository of the developer's own with one project folder for each code repository, and a home has no `Makefile`, no copy of the engine and no installer.

This slice makes the engine say what is true. The failed check names `msg sync`. The one-file item is told where to move, with no command. The missing folder is told to be created, or the path in the project's manifest to be corrected. The comments in the engine that describe the old layout are corrected too.

It also changes one line the engine writes into a document. The index of task breakdowns says, when none is open, which skill creates one; a skill is a set of instructions an AI coding assistant follows. The skills are about to be renamed, so the line takes the new name. Until now the engine wrote that line only when a table gave way to it, and left an older wording alone. It now replaces an older wording, so a project is reported stale once and then fixed by `msg sync`. The index a new project starts with gets the same line, word for word, or every new project would fail its first check.

## Technical details

- **Back-end** — in `templates/scripts/roadmap-sync.mjs`, `SYNC_COMMAND` becomes `msg sync`, so a failed check ends ``Run `msg sync`.``
- **Back-end** — in `loadRoadmap`, the problem for a leftover `NN-slug.md` becomes `<roadmap>/<name>: a roadmap item is a folder now — move it to <slug>/README.md`; the comment above that loop and the one above `loadRoadmap` ("names the command that fixes it") no longer promise a command.
- **Back-end** — in `run`, the missing-folder error becomes `error: <roadmap>/ does not exist — create the folder or correct structure.roadmap in project.yml`. The exit code stays `2`.
- **Back-end** — `BREAKDOWN_SKILL` becomes `/msg:roadmap-task-breakdown`. In `tasksReadme`, with no open breakdown and no table in the index, a line that `NO_BREAKDOWN_RE` matches is replaced by `noBreakdownLine()`. That function returns the line with a newline at its end and the pattern stops before the newline, so drop the trailing newline in the replacement, or every sync adds a blank line and the index is always stale.
- **Back-end** — `templates/project/tasks-README.md` line 13 becomes the engine's exact line, ``_No breakdown is open. Create one with `/msg:roadmap-task-breakdown NN`._``
- **Back-end** — comments only: the file's opening comment describes a project folder in a home and the commands `msg sync` and `msg sync --check`, and no longer a vendored script, `msg init` writing the manifest, or `node scripts/roadmap-sync.mjs`; the comments on `validateManifest` and in `tasksReadme` name `msg sync --check` where they name `make roadmap-check`; the comment above `NO_BREAKDOWN_RE` no longer says the seeded README uses other words, and says the pattern matches the opening words so that a line in older words is found; the comment on `parseSimpleYaml` says `msg add-repo` writes the manifest, not `msg init`; the comment above the self-execute check at the end says the golden tests still run the file as a script, and no longer that `msg init` vendors it. The self-execute check itself does not change.
- **Back-end** — the pinned strings change in `test/integration/sync.test.ts` and `test/unit/engine-pure.test.ts`; the golden files under `test/fixtures/golden/` are rewritten with `UPDATE_GOLDEN=1 npm test` and the diff read; before that, the nine fixture projects whose `docs/tasks/README.md` holds the old line take the new one. The rewrite of an older wording is proved by a unit test of `tasksReadme` with its own text, not by a fixture.
- **Back-end** — this repository's own `scripts/roadmap-sync.mjs`, `Makefile`, `project.yml` and `.claude/` are not touched; they are the installed copy the work is planned with.

## Acceptance criteria

- [ ] `(integration)` `msg sync --check` on a project with a stale table exits `1` and its last line on standard error ends ``Run `msg sync`.``
- [ ] `(unit)` a leftover `01-old.md` in the roadmap folder is reported as a problem that names `01-old/README.md` and no `msg migrate-roadmap`
- [ ] `(integration)` with the roadmap folder missing, the engine exits `2` with `error: docs/roadmap/ does not exist — create the folder or correct structure.roadmap in project.yml`
- [ ] `(unit)` `noBreakdownLine()` returns ``_No breakdown is open. Create one with `/msg:roadmap-task-breakdown NN`._`` and a newline
- [ ] `(unit)` a tasks index with no open breakdown that holds the line in older words is rewritten to the engine's line with the rest of the text unchanged, and one that already holds it is returned unchanged
- [ ] `(integration)` a project that `msg add-repo` just created passes `msg sync --check`
- [ ] `(read)` no line of `templates/scripts/roadmap-sync.mjs` names `make roadmap-sync`, `make roadmap-check`, `msg migrate-roadmap`, `npx @lucas-gomide/msg-cli`, `msg init` or `node scripts/roadmap-sync.mjs`
- [ ] `(read)` the golden files changed only in the strings this task changes

## References

- [Roadmap item](../../roadmap/10-make-the-engine-name-the-cli/README.md) — the full picture

## Implement with

No project skill covers this; work directly from this file.
