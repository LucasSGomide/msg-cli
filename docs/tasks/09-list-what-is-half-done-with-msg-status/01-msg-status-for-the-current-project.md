# 01 — List what is half done in the current project

**Roadmap:** [09](../../roadmap/09-list-what-is-half-done-with-msg-status/README.md) · **Scope:** back-end · **Depends on:** —

**Tier:** standard — a new command over the engine's own reading, with one pattern the engine does not share

## Context

This project is a command-line tool called msg. It supports planning software work in documents, and it keeps those documents in a home: a git repository of the developer's own, outside every code repository, with one folder for each code repository the developer plans. Such a folder is called a project.

In a project, committed work is written as roadmap items, and each item is broken into tasks. A task is one file that ends in a list of acceptance criteria, written as checkboxes. A task is accepted by ticking every box. Beside the task files of an item sits one more file, a script of steps to run by hand, whose steps are checkboxes too.

A guard used to stop a merge when a task was accepted half way. The documents no longer travel with the code, so that guard has nothing to look at. Nothing tells a developer that they ticked three boxes of five and then moved on.

This slice builds the command that tells them, for the project they are working in. It prints one line for each task file in which some acceptance boxes are ticked and some are not, with the count, such as three of five. It prints one line for each hand-run script that still has an open step, with the number of open steps. A task with no box ticked has not been started, so it is left out. When nothing is half done, the command says so and names the project, so the developer knows which project it looked at.

The command finds the project the way the tool's other commands do: from inside the registered code repository or an extra working copy of it, from inside the project folder in the home, or from a folder it is given. When it cannot find one it refuses with the same message as those commands. In every other case it ends successfully, even when it lists something and even when the documents cannot be read, because it is a report and not a gate.

The task files are read by the program the tool already uses to compute the state of the roadmap, so the command and that program can never disagree about whether a task is finished. That program does not read the hand-run script and does not share its pattern for a checkbox, so this slice holds a copy of that one pattern for the script.

This is its own slice because the mode that covers every home, which comes next, only repeats what this one builds for a single project.

## Technical details

- **Back-end** — a new `src/commands/status.ts` exports a function that takes a project's folder and returns its lines, and `status(root)`, which finds the project with `withProject` of `src/core/projects.ts`, as `src/commands/sync.ts` does, and returns `{ code, out, err }`.
- **Back-end** — task files are read through the engine, `templates/scripts/roadmap-sync.mjs`, which is not edited: `loadConfig(<project folder>)`, then `loadRoadmap` and `loadTasks`. A task is listed when the engine's `taskStatus` gives `in-progress`. Its line is the task file's path relative to the project folder (the config's `rel`), two spaces, `<ticked>/<total>`. Order: item number, then task number.
- **Back-end** — for each numbered folder directly under the project's tasks folder, in name order, a `test-script.md` with at least one unticked checkbox line is listed after the task files of that folder: its path relative to the project folder, two spaces, `<n> open`. The pattern is the engine's `CHECKBOX_RE` (`templates/scripts/roadmap-sync.mjs:45`), written once in `status.ts` with a comment that names that line, because the engine does not export it.
- **Back-end** — when the engine throws its `DocError`, the function returns the one line `cannot read the docs — <the engine's message>`. A project with no tasks folder has nothing half done.
- **Back-end** — `status(root)` prints the lines, or `nothing half done in <project name>` when there are none, and returns `0`. A refusal of finding the project is `withProject`'s result: one `error:` line on standard error, exit code `1`.
- **Back-end** — `src/cli.ts` gains the `status` case, which passes `--root` or the working folder; `src/usage.ts` gains the line for `msg status [--root <dir>]`.
- **Back-end** — tests go in a new `test/integration/status.test.ts`. Every test points `HOME`, `MSG_HOMES` and `GIT_CONFIG_GLOBAL` at folders and files it creates under the system temporary folder and sets `GIT_CONFIG_NOSYSTEM=1`. Homes, projects and repositories are ones the test creates there; no test reads this repository's own docs.

## Acceptance criteria

- [ ] `(integration)` in a registered repository whose project has a task file with three of five acceptance boxes ticked, `msg status` prints that file's path relative to the project folder followed by `3/5`, and returns `0`
- [ ] `(integration)` a task file with no box ticked and a task file with every box ticked are not listed
- [ ] `(integration)` a ticked or unticked box above the `## Acceptance criteria` heading of a task file does not change its count
- [ ] `(integration)` a `test-script.md` with two unticked steps is listed with its path and `2 open`, after the task files of its folder and before those of the next item's folder, and one with every step ticked is not listed
- [ ] `(integration)` with nothing half done, also when the project has no tasks folder, it prints `nothing half done in <project name>` and returns `0`
- [ ] `(integration)` run in a linked worktree of the repository, run inside the project folder of a home, and run elsewhere with `--root <a folder of the repository>`, it lists the same lines as from the repository
- [ ] `(integration)` in a git repository that no home has registered it returns `1` with the `error:` line of finding the current project and prints nothing on standard output
- [ ] `(integration)` when a roadmap item of the project has a status the engine does not know, it prints `cannot read the docs — ` followed by the engine's message and returns `0`
- [ ] `(read)` nothing under `templates/` changed, and `src/commands/status.ts` reads task files only through the engine's `loadTasks`
- [ ] `(read)` the usage text lists `msg status [--root <dir>]` and says what it lists

## References

- [Roadmap item](../../roadmap/09-list-what-is-half-done-with-msg-status/README.md) — the full picture

## Implement with

No project skill covers this; work directly from this file.
