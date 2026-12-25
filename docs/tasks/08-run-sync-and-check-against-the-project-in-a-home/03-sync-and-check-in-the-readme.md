# 03 — Describe sync and check in the README

**Roadmap:** [08](../../roadmap/08-run-sync-and-check-against-the-project-in-a-home/README.md) · **Scope:** back-end · **Depends on:** 02

**Tier:** light — a document, written from commands that exist

**Kind:** documentation — README.md

## Context

This project is a command-line tool called msg. Its main page tells a new reader what the tool is and which commands it has. The page explains homes, which are git repositories of the developer's own that hold their planning documents, and projects, which are the folders inside a home that belong to one code repository each. It lists the commands that create a home, register a repository, and print the folder of the project that belongs to the place the developer is standing in.

Two things on the page are now out of date or missing. The first is a command that was added: it recomputes the tables and states of a project's planning documents, and it has a second mode that changes nothing and only reports whether anything is out of date. The page does not mention it. A reader who has registered a repository cannot learn from the page how to keep the plan's tables in step, which is something they will do many times a day.

The second is a command the page already lists. It checks a project's settings file: that every folder and document the file names exists. The page still describes it as working on the folder it is run in. It now works on the project that belongs to the place the developer is standing in, found the same way as for the other commands, and the option that used to name the folder with the settings file now stands in for that place.

This slice brings the page up to date. It lists the new command with the others, and it corrects the description of the old one. It says once, for all three, how the project is found: from inside a registered code repository or one of its extra working copies, from inside a project folder of a home, or from a folder given with an option. It says that the command that recomputes the tables never commits, so the developer knows the rewritten files are theirs to commit.

The page describes how to use the commands. It does not repeat the engine's output line by line, and it does not list every way the lookup can fail. The commands print those themselves.

It is its own slice because it changes a document only, and because it is written after the commands exist, from what they really do.

## Technical details

- **Back-end** — `README.md`: "Commands" gains `msg sync [--check] [--root <dir>]` with a short paragraph, and the paragraph for `msg check` is corrected: it reports on the `project.yml` of the current project, and `--root` stands in for the working folder.
- **Back-end** — `README.md` says, in "Projects" after the paragraph on `msg where`, that `sync`, `sync --check` and `check` act on the current project, found as `msg where` finds it; that `sync` rewrites the tables and derived statuses of the project's planning docs and commits nothing; and that `sync --check` writes nothing and exits `1` when a table is stale or the docs have a problem.
- **Back-end** — the facts come from `src/usage.ts`, `src/commands/sync.ts`, `src/commands/check.ts` and `src/core/projects.ts`. A sentence elsewhere in `README.md` is changed only where it is no longer true. Step 4 of "The workflow" is one: it names `make roadmap-sync`, which a repository that holds no msg files cannot run, and it names `msg sync` instead.

## Acceptance criteria

- [x] `(read)` "Commands" in `README.md` lists `msg sync [--check] [--root <dir>]` and `msg check [--root <dir>]`
- [x] `(read)` `README.md` says that `msg sync` rewrites the tables and statuses of the current project's planning docs and commits nothing, and that `msg sync --check` writes nothing and exits `1` when something is stale or the docs have a problem
- [x] `(read)` step 4 of "The workflow" in `README.md` names `msg sync`, and no sentence tells the reader to run `make roadmap-sync`
- [x] `(read)` `README.md` says that `msg check` reports on the `project.yml` of the current project, and no sentence still says it works on the folder it is run in
- [x] `(read)` `README.md` says that the three commands find the project from a registered repository, a worktree of it or a project folder of a home, and that `--root` stands in for the working folder

## References

- [Roadmap item](../../roadmap/08-run-sync-and-check-against-the-project-in-a-home/README.md) — the full picture

## Implement with

No project skill covers this; work directly from this file.
