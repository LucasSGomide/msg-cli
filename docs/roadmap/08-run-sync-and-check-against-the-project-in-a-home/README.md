# 08 — Run sync and check against the project in a home

**Depends on:** 07 · **Status:** done · **Estimate:** 3 · **Merged:** 2026-12-26

## Context

This project is a command-line tool called msg. It supports a way of planning software work in documents: a roadmap with one document for each piece of committed work, a breakdown of each roadmap item into tasks, and rule documents. Those documents used to live inside the code repository they describe. They are moving out, into homes. A home is a git repository of the developer's own, kept outside every code repository, and it holds one folder, called a project, for each code repository the developer plans. The previous items built the commands that create a home and that register a repository in it.

The planning documents are not just text. Part of them is computed from the rest. A roadmap item is finished when every task under it is finished, and a task is finished when every checkbox in its list of acceptance criteria is ticked. The overview pages hold tables that list the items and tasks with their state, in a fixed order. A small program, which this project calls the sync engine, reads the documents and rewrites those tables and states. It also has a mode that changes nothing and only reports whether anything is out of date. People and assistants run it all the time: after ticking a box, after adding a document, and before handing work over.

Until now the engine was copied into every code repository, and it was started there through a build tool that the repository had to carry a few lines for. A repository that holds none of the tool's files any more has nothing to start. This is the gap this item closes. The engine is already part of the tool's own program, because another command borrows a piece of it. So the tool gets a command that runs the engine itself, and a way to run its report-only mode.

The command has to know which project to work on. It uses the lookup the previous item built. Run from inside a registered code repository, or from one of its extra working copies, it finds the project that a home records for that repository. Run from inside a project folder in a home, it takes that project. It can also be told to start from another folder. It then runs the engine on the project's folder in the home, and passes on exactly what the engine prints and the result code it ends with. The engine itself is not changed in any way.

Neither mode commits anything. The engine rewrites files in the home, and the developer decides when to commit them, together with the documents they belong to.

The tool already has a third command, which checks a project's settings file: that every folder and document the file names really exists, and what the settings for unattended runs are. Today it looks for the settings file in the folder it is run in. In a code repository that holds no planning files, that finds nothing. This item makes it use the same lookup, so that it reports on the project that belongs to the place the developer is standing in. What it reports does not change.

When the lookup fails, all three commands stop with the same single line that the lookup already produces: the folder is in no repository, the repository was never registered, two homes both claim it, or the folder inside a home is in no project.

The help text and the main page of the project describe the commands.

## Technical Details

### Back-end

The project has no rule doc for the back-end. `docs/naming.md` is the only rule doc and holds no rule yet, so the work follows the code under `src/` and the conventions in `CLAUDE.md`. The brief's guardrails hold throughout: every test points `HOME`, `MSG_HOMES` and `GIT_CONFIG_GLOBAL` at temporary locations and sets `GIT_CONFIG_NOSYSTEM=1`, homes and repositories of a test are ones it creates in the temporary folder, nothing under `templates/` changes, and no dependency is added.

**Finding the project for a command.** `src/commands/where.ts` holds the steps every command of this item repeats: resolve `--root` against the working folder, or take the working folder; refuse a `--root` that is not an existing folder with `error: <dir> does not exist — pass --root an existing folder`; call `findCurrentProject`; and turn a `Refusal` into one line on standard error and exit code `1`. Those steps move into one function in `src/core/projects.ts` that takes the root and what to do with the project, and `where` is rewritten onto it with no change in what it prints.

**`msg sync [--check] [--root <dir>]`** lives in a new `src/commands/sync.ts`, and `src/cli.ts` gains the case and the boolean option `check`. It finds the project with the function above, then calls the engine's `run(loadConfig(<project folder>), <check>)`, both exported by `templates/scripts/roadmap-sync.mjs`, which `src/commands/check.ts` and `src/core/manifest.ts` already import. `loadConfig` takes a start folder and finds the nearest `project.yml` from there, which for a project folder is its own. The command returns the engine's result as it is: its lines for standard output, its lines for standard error, and its exit code, which is `0`, `1` for a stale table or a problem, or `2` when the engine cannot read the documents. It runs no git command, so nothing is committed. The engine file is not edited, and it reaches the bundle through the import, as it does today.

**`msg check [--root <dir>]`** keeps `check(folder)` in `src/commands/check.ts` as the function that reports on the `project.yml` of a folder. `src/cli.ts` no longer passes it `--root` or the working folder. It finds the project with the function above and passes the project's folder. The branch of `check` for a folder that holds no `project.yml`, with its line `error: no project.yml in <root> — run msg check from a folder that holds one, or pass --root <dir>`, is removed with its test, because finding the project already refuses that case. Every other line of the report stays as it is.

**Tests.** The test in `test/integration/bin.test.ts` that runs `msg check --root <folder>` on a scaffolded folder outside a home is rewritten to a project inside a home. Tests that call `check(folder)` directly stay.

**Usage text and README.** `src/usage.ts` gains the line for `msg sync [--check] [--root <dir>]`, and the line for `msg check` says that it reports on the project the working folder belongs to. `README.md` gains `msg sync` in "Commands", says for `sync`, `sync --check` and `check` that they act on the current project and how that project is found, that `--root` stands in for the working folder, and that `sync` commits nothing.

### Front-end

None. The item has no screen.

### Technical References

- None. The brief asked for no research.

## As built

- The steps that find a command's project are `withProject` in `src/core/projects.ts`. A refusal comes back as the command's result, not as an exception.
- A test that only replaces `process.cwd()` cannot prove a command works from another folder: the old `check` read a relative path from the test runner's real folder, which is this repository. The test moves the real working folder.
- `msg sync --check` exits `2`, not `1`, when the engine cannot read the docs at all, such as a missing `docs/roadmap/` folder. The README says `1`.

## Blockers

- None. The engine's own messages still name the old way to run it: `templates/scripts/roadmap-sync.mjs:55` holds `make roadmap-sync`, and line 890 names `npx @lucas-gomide/msg-cli init`. The brief forbids changing the engine in this run, so `msg sync --check` prints those words as they are.
