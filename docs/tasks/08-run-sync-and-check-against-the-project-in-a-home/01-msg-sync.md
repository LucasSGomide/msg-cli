# 01 — Run the sync engine with msg sync

**Roadmap:** [08](../../roadmap/08-run-sync-and-check-against-the-project-in-a-home/README.md) · **Scope:** back-end · **Depends on:** —

**Tier:** standard — one command that passes a project's folder to a program that exists

## Context

This project is a command-line tool called msg. It supports planning software work in documents: a roadmap, a breakdown of each roadmap item into tasks, and overview pages with tables that list the items and the tasks with their state. Those tables are computed. A task is finished when every checkbox in its list of acceptance criteria is ticked, and a roadmap item is finished when all its tasks are. A small program inside this project, called the sync engine, reads the documents and rewrites the tables and the states. It also has a second mode that writes nothing and only reports whether anything is out of date.

The planning documents no longer live in the code repository they describe. They live in a home, which is a git repository of the developer's own, in one folder for each code repository. Such a folder is called a project. The engine used to be copied into every code repository and started there through a build tool. A repository that holds none of the tool's files has nothing to start any more, so today nobody can bring a project's tables up to date.

This slice adds the command that does it. The developer, or an assistant working for them, runs it from inside the code repository, from one of the repository's extra working copies, or from inside the project folder in the home. The tool finds the project that belongs to that place, with the lookup that already exists, and runs the engine on the project's folder. It can also be told to start from another folder than the one it is run in. With one extra option the engine runs in its report-only mode.

The command adds nothing of its own to what the engine says. It prints exactly the engine's lines and ends with the engine's result code, so that a script that used the old way keeps working with the new command. It never commits. The engine rewrites files in the home, and the developer commits them when they choose, together with the documents the tables were computed from. Nothing is written into the code repository.

When the project cannot be found, the command stops with the one line the lookup already produces, which says what to do next.

The engine itself is not touched. It is already part of the tool's program, because another command uses a piece of it; this slice only calls two more of its functions.

The steps that find the project for a command exist once already, inside the command that prints a project's folder. This slice moves them to a shared place, because the next slice needs them a third time.

## Technical details

- **Back-end** — `src/core/projects.ts` gains one function that takes the root (`--root`, or the working folder) and what to do with the project. It resolves the root against the working folder, refuses one that is not an existing folder with `error: <dir> does not exist — pass --root an existing folder`, calls `findCurrentProject`, and turns a `Refusal` into `{ code: 1, out: [], err: [<the line>] }`. `src/commands/where.ts` is rewritten onto it and prints what it printed before.
- **Back-end** — a new `src/commands/sync.ts`, and in `src/cli.ts` the `sync` case and the boolean option `check`. It finds the project with the function above and returns `run(loadConfig(<project folder>), <check>)`, both imported from `templates/scripts/roadmap-sync.mjs` as `src/commands/check.ts` imports `parseSimpleYaml`. The engine's `out` lines go to standard output, its `err` lines to standard error, and its `code` is the exit code: `0`, `1` for a stale table or a problem, `2` when the engine cannot read the documents.
- **Back-end** — the command runs no git command and writes nothing itself. `templates/scripts/roadmap-sync.mjs` is not edited.
- **Back-end** — `src/usage.ts` gains the line for `msg sync [--check] [--root <dir>]`.
- **Back-end** — every test points `HOME`, `MSG_HOMES` and `GIT_CONFIG_GLOBAL` at folders and files it creates under the system temporary folder and sets `GIT_CONFIG_NOSYSTEM=1`. Homes, projects and repositories are ones the test creates there, with `msg init` and `msg add-repo` or by hand.

## Acceptance criteria

- [x] `(integration)` in a registered repository, after a roadmap item is added to its project in the home, `msg sync` rewrites the project's roadmap table, prints the engine's `wrote` line for it and returns `0`; a second run prints `nothing to do — every table already matches the docs`
- [x] `(integration)` `msg sync --check` on a project with a stale table returns `1`, prints the engine's `stale` line on standard output and its summary line, which counts the stale files, on standard error, and changes no file; on a project that is up to date it prints `roadmap tables are up to date` and returns `0`
- [x] `(integration)` `msg sync` on a project whose `project.yml` names a rule doc that does not exist prints the engine's `problem` line for it and returns `1`
- [x] `(integration)` run in a linked worktree of the repository, run inside the project folder of a home, and run elsewhere with `--root <a folder of the repository>`, it acts on that project
- [x] `(integration)` after `msg sync` has rewritten files, the home has no new commit and the rewritten files are uncommitted changes; the registered repository has no new or changed file
- [x] `(integration)` a project whose roadmap folder is missing returns the engine's exit code `2` with the engine's own error line
- [x] `(integration)` in a repository that no home records it returns `1` with the line that names `msg add-repo`, and with a `--root` that does not exist it returns `1` with its line
- [x] `(integration)` `msg where` prints the same lines and exit codes as before for a project folder, a registered repository, an unregistered one and a `--root` that does not exist
- [x] `(read)` `templates/scripts/roadmap-sync.mjs` is unchanged, and `src/commands/sync.ts` imports the engine and holds no copy of it
- [x] `(read)` the usage text lists `msg sync [--check] [--root <dir>]`

## References

- [Roadmap item](../../roadmap/08-run-sync-and-check-against-the-project-in-a-home/README.md) — the full picture

## Implement with

No project skill covers this; work directly from this file.
