# 09 — List what is half done with msg status

**Depends on:** 08 · **Status:** done · **Estimate:** 3 · **Merged:** 2026-12-26

## Context

This project is a command-line tool called msg. It supports a way of planning software work in documents. Committed work is written down as roadmap items. Each item is broken into tasks, and each task is one file that ends in a list of acceptance criteria, written as checkboxes. A task is accepted by ticking every box, once a test or a careful reading has shown that the criterion holds. Next to the task files of an item sits one more file, a script of steps to run by hand, which proves that the finished feature really works. Its steps are checkboxes too, and a step is ticked only after it has been run.

These documents used to live in the code repository they describe. There, a guard ran at the moment work was merged. It looked at the task files the merge touched and stopped the merge when a task was accepted half way: some boxes ticked, others not, or steps of the hand-run script still open. That guard was the reason half-accepted work rarely reached the shared history.

The documents have moved out. They now live in a home, which is a git repository of the developer's own, in one folder for each code repository. Such a folder is called a project. A merge in the code repository no longer carries any task file, so the guard has nothing to look at, and nothing replaces it yet. A developer who ticks three boxes of five, gets interrupted, and opens a pull request the next morning is told nothing.

This item builds the command that tells them. It prints what is half done in a project: every task file in which some acceptance boxes are ticked and some are not, with the count, and every hand-run script that still has an open step, with the number of open steps. A task in which no box is ticked is not half done. It has simply not been started, and it is not listed, because a list that names every task of the future is a list nobody reads. When nothing is half done the command says so and names the project, so the developer knows which project it looked at.

The command finds the project the way the tool's other commands do: from inside the registered code repository or one of its extra working copies, from inside the project folder in the home, or from a folder it is given.

It has one more mode, which looks at everything. A developer with several repositories, and with more than one home because they have more than one identity, can ask for every project of every home at once. Each project is printed under a heading made of the name of its home and its own name. This mode goes through the folders of the homes directly. It does not need to know where the code repositories are, so a project whose repository was moved or deleted is still listed.

The command is a report and never a gate. It ends successfully whatever it finds, because its job is to inform a person or a later tool, and the decision what to do about a half-accepted task is theirs. A check that runs at the end of a working session, which a later piece of work adds, will call this command and decide.

The command does not count boxes its own way. The tool already contains the program that reads task files to compute the state of the roadmap, and that program already knows where the acceptance criteria of a task start and what counts as a ticked box. The command asks that program, so that the two can never disagree about whether a task is finished.

The help text and the main page of the project describe the command and its second mode.

## Technical Details

### Back-end

The project has no rule doc for the back-end. `docs/naming.md` is the only rule doc and holds no rule yet, so the work follows the code under `src/` and the conventions in `CLAUDE.md`. The brief's guardrails hold throughout: every test points `HOME`, `MSG_HOMES` and `GIT_CONFIG_GLOBAL` at temporary locations and sets `GIT_CONFIG_NOSYSTEM=1`, homes and repositories of a test are ones it creates in the temporary folder, nothing under `templates/` changes, and no dependency is added.

**What is half done in one project.** A new `src/commands/status.ts` holds a function that takes a project's folder and returns its lines. It asks the engine, `templates/scripts/roadmap-sync.mjs`, which `src/commands/sync.ts` already imports: `loadConfig(<project folder>)` gives the project's folders, `loadRoadmap` gives the roadmap items, and `loadTasks` fills each item with its tasks, each with its path and the number of boxes beneath `## Acceptance criteria` that are ticked and that exist. A task is listed when the engine's `taskStatus` calls it `in-progress`, which is some boxes ticked and not all. Its line is the task file's path relative to the project folder, as the engine's `rel` gives it, then two spaces and `<ticked>/<total>`. The tasks come in the order the engine holds them: by item number, then by task number.

For the hand-run script, the function looks at each numbered folder directly under the project's tasks folder, in name order, and reads its `test-script.md` when there is one. It counts the lines that are an unticked checkbox, with the pattern the engine uses for a checkbox. A file with at least one is listed after the task files of its folder: the path relative to the project folder, two spaces and `<n> open`.

When the engine cannot read the project's documents, it throws its `DocError`. The function catches it and returns the one line `cannot read the docs — <the engine's message>`.

**`msg status [--root <dir>]`** finds the project with `withProject` of `src/core/projects.ts`, as `sync` does, and `src/cli.ts` gains the case. It prints the project's lines. With none it prints `nothing half done in <project name>`. It returns `0` in both cases. A refusal of finding the project is one line on standard error and exit code `1`, as for the other commands.

**`msg status --all`** needs no current project, and `src/cli.ts` gains the boolean option `all`. It goes through `listHomes()` of `src/core/homes.ts`, and in each home through the direct child folders that hold `project.yml`, sorted by name, which is how `msg homes` finds the projects of a home. It reads no `.msg-local.json`, so a project whose repository path is gone is listed like any other. For each project it prints the heading `<home's folder name>/<project name>`, then the project's lines indented by two spaces, or `  nothing half done`. With no project in any home it prints `no project in <homes folder> — register a repository with msg add-repo <path>`. `--root` is not read. It returns `0` always.

**Usage text and README.** `src/usage.ts` gains the line for `msg status [--all] [--root <dir>]`. `README.md` gains the command in "Commands" and a short text in "Projects" that says what it lists, what it leaves out, what `--all` does, and that it always exits `0`.

### Front-end

None. The item has no screen.

### Technical References

- None. The brief asked for no research.

## As built

- `--all` is its own function, `statusAll()`, so `--root` is never read with it.
- `msg homes` and `msg status --all` share one list of a home's projects, `listProjects` in `src/core/projects.ts`.
- Folders are listed in name order, so `100-` sorts before `99-`. The engine lists its folders the same way.
- A `test-script.md` in a numbered tasks folder is listed even when no roadmap item has that number. A task the engine reports as a problem, such as a file with no acceptance heading, is not listed.

## Blockers

- The engine does not export the pattern it reads a checkbox with: `CHECKBOX_RE` at `templates/scripts/roadmap-sync.mjs:45` is a constant of the file, and it never reads `test-script.md` at all. The brief forbids editing anything under `templates/` in this run. The boxes of a task file are therefore read through the engine's `loadTasks`, and the open steps of `test-script.md` are counted in `src/commands/status.ts` with the same pattern, written once more with a comment that names the engine's line. A later run that may edit the engine can export the pattern and remove the copy.
