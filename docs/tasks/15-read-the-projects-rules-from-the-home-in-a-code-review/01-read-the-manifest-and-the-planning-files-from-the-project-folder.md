# 01 — Read the manifest and the planning files from the project folder

**Roadmap:** [15](../../roadmap/15-read-the-projects-rules-from-the-home-in-a-code-review/README.md) · **Scope:** back-end · **Depends on:** —

**Tier:** heavy — it changes where every review reads its rules from and rewrites the set-up the later tasks' tests build on

## Context

msg ships a code review for the AI coding assistant Claude Code. Before any reviewing agent starts, a script copies the code into a temporary folder, runs the project's checks there and collects the rules the change is held to. It learns both from the project's manifest, a file called `project.yml`: the manifest lists the commands that check the code, the rule doc of each area, and the folders where the planning documents are kept. From those folders the script takes the task files and the roadmap entry of the item the branch was created for, and the brief of an unattended run that built it.

The script looks for all of that in the code repository, because msg used to install itself there. It no longer does. The planning documents now live in a home, a git repository of the developer's own, with one folder for each code repository; that folder is called the project folder. A review started today finds no manifest, runs only the scripts of the package and holds the change to no rule of the project.

This slice makes the script ask msg where the project folder is and read from there. msg has a command that prints the project folder of a code repository. The script runs it once, when it prepares a review. When the command answers, the manifest, the rule docs, the task files, the roadmap entry and the brief are read from the project folder and copied into the temporary folder of the run under the same names as before, so the agents that read them notice no difference. When the command does not answer, because msg is not installed or refuses, the script goes on with no manifest, and keeps the reason for a later slice to print.

Two things stay as they are. The instruction files of each folder the change touches are part of the code, and are still read from the code. And a repository with no manifest still gets its contributing guide and its linter settings as rules.

It is one slice because the manifest and the planning files are found through the same question, and because the tests that cover them share one set-up: a temporary home with one registered repository. The later slices of this item add their cases to that set-up.

## Technical details

- **Back-end** — `plugin/skills/code-review/review.mjs` exports a function that runs `msg where --root <repo>` and returns the project folder, or no folder and a reason. Exit `0`: the folder msg printed, trimmed. `msg` not on the `PATH`: no folder, reason "`msg` is not on the `PATH`". Any other exit code: no folder, and the reason is the first line of msg's stderr without its leading `error: `.
- **Back-end** — `prepare` calls that function once, right after `topOf`, and hands the folder to `findChecks` and `gatherRules`. The reason is stored in the record of the run (`RunRecord`), empty when a project was found.
- **Back-end** — `findChecks` and `gatherRules` read `project.yml` only from the project folder. They no longer look for it in the copy of the code or in the repository. With no project folder there is no manifest. `findChecks` keeps its order: `--check`, then `autopilot` → `checks`, then the scripts of `package.json`.
- **Back-end** — in `gatherRules`, the doc of each area, the `.md` files of the item's folders under the tasks folder and the roadmap folder, and each file of `docs/prompts/` whose run log names the item are looked up in the project folder and copied to `rules/<path from the project folder>`, with the labels they have today. A path that `looksSecret` is left out, as today.
- **Back-end** — the item's number is read from the names of the branches under review only. The changed files are no longer searched for a planning path, because a planning file is no longer part of a change.
- **Back-end** — `CLAUDE.md` and `AGENTS.md` of each touched folder, and with no manifest the contributing guide and the linter settings at the root, are read from the copy of the code or from the repository exactly as today.
- **Back-end** — `test/integration/code-review.test.ts` gains a set-up for a registered repository: a home under a temporary `MSG_HOMES`, made with `msg init` and `msg add-repo`, and a `msg` on the script's `PATH` that runs `dist/cli.js`, as `test/integration/address-review.test.ts` does. The cases that write `project.yml`, a rule doc, a task file, a roadmap entry or a brief into the repository write them into the project folder. Every other case runs with a `PATH` the test controls, on which `msg` is missing or refuses, and never with the `msg` of the machine.
- **Back-end** — the case "finds the checks of each package the change touches when the root has none" also expects the item's number from a changed task file. That expectation goes, and the rest of the case stays.
- **Back-end** — `test/integration/stack-review.test.ts` runs `prepare` too, with the `PATH` of the machine. It gets a `PATH` without the machine's `msg` in the same way. `test/integration/address-review.test.ts` never runs `prepare` and stays as it is.
- **Back-end** — every run of the script or of `msg` in these two test files, and in the unit test of the new function, points `HOME`, `MSG_HOMES` and `GIT_CONFIG_GLOBAL` at temporary locations and sets `GIT_CONFIG_NOSYSTEM=1`, `NPM_CONFIG_UPDATE_NOTIFIER=false` and `NPM_CONFIG_OFFLINE=true`. No test starts Claude Code or reaches the network, and no dependency is added.
- **Back-end** — `test/unit/review-script.test.ts` gains the cases of the exported function that finds the project. It calls neither `findChecks` nor `gatherRules` today, so nothing else in it changes.

## Acceptance criteria

- [x] `(integration)` for a registered repository, `prepare` runs the commands under `autopilot` → `checks` of `project.yml` in the project folder
- [x] `(integration)` a `project.yml` in the repository itself is not read: with no project the checks come from the scripts of `package.json`
- [x] `(integration)` the rule doc of an area named in the project folder's `project.yml` is copied to `rules/<path>` in the run folder and listed in `context.md` with its label
- [x] `(integration)` the task files and the roadmap entry of the item the branch names, and a brief under `docs/prompts/` whose run log names that item, are copied from the project folder to `rules/`
- [x] `(integration)` with no project, a contributing guide at the root is listed as `project conventions`, even when the repository holds a `project.yml`
- [x] `(integration)` an area's doc whose name looks like a secret, such as `.env`, is not copied from the project folder
- [x] `(integration)` a `CLAUDE.md` of a touched folder is still listed from `code/` for a registered repository
- [x] `(unit)` the function that finds the project returns no folder and the reason "`msg` is not on the `PATH`" when `msg` is missing, and the first line of stderr without `error: ` when `msg` exits `1`
- [x] `(integration)` `prepare` on a registered repository ends without the error that the working tree changed while it was read
- [x] `(read)` no case of `code-review.test.ts` or `stack-review.test.ts` can reach the machine's own `msg`, home folder or homes

## References

- [Roadmap item](../../roadmap/15-read-the-projects-rules-from-the-home-in-a-code-review/README.md) — the full picture
- `docs/naming.md` — the one rule doc; it holds no rule yet

## Implement with

No project skill covers this; work directly from this file.
