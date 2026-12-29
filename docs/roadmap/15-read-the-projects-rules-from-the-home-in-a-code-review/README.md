# 15 — Read the project's rules from the home in a code review

**Depends on:** 14 · **Status:** done · **Estimate:** 5 · **Merged:** 2026-12-29

## Context

This project is a command-line tool called msg. It supports a way of planning software work in documents: roadmap items, task files with acceptance criteria, and rule docs that say how the code of a project is to be written. Most of the work is done by an AI coding assistant, Claude Code, and msg ships a plugin for that assistant. One part of the plugin is a code review. A developer asks for a review of a change, and the assistant starts fresh agents that have not seen the change before: one looks for problems, another tries to refute each finding.

Everything in that review that has one right answer is done by a script the plugin ships, not by an agent. Before any agent starts, the script copies the code into a temporary folder, runs the project's checks there, and collects the rules the change is held to. Those rules are the project's own: the rule doc of each area, the task files and the roadmap entry of the item the branch was created for, and the brief of an unattended run that built it. The script learns where they are from the project's manifest, a file called `project.yml`, which also lists the commands that check the code. Until now it looked for that file in the code repository, because that is where msg used to install itself.

The planning documents have since moved. They now live in a home, a git repository of the developer's own, with one folder for each code repository; such a folder is called a project folder. The code repository holds no manifest, no rule docs and no task files any more. A review started today therefore finds nothing. It falls back to the scripts of the package and to whatever linter settings lie at the root, holds the change to no rule of the project, and says nothing about it. The author reads a review that looks complete and is not.

This item makes the script find the project folder and read from there. msg has a command that prints the project folder of a code repository, and the script runs it once at the start. When it answers, the manifest, the rule docs, the task files, the roadmap entry and the brief are all read from that folder, and copied into the temporary folder of the run as they are today, so that the agents read them the same way. What the script reads from the code repository itself does not change: the instruction files of each folder the change touches still come from the code.

When there is no project, the review still runs. That happens when msg is not installed, when the repository is not registered in any home, or when it is registered in two homes and msg refuses to choose. The script goes on with no manifest, as it does today for a repository that never used msg, and the report the developer reads at the end says in one line that no msg project was found and why. The silence is what this item removes.

One more source moves. The review also holds a change to what msg's clean-up agent calls not needed, so that a review and a clean-up agree. The script used to read that agent's file from the code repository, where the old installation had put it. The plugin now ships the agent, so the script reads the file from the plugin it is itself part of.

The three skills that drive the script are corrected in the few sentences this touches. They say that the manifest is the one in the project folder. The skill that reviews a branch says to name the target branch when the work is headed for another branch than the default one, because the place it used to learn that from, an instruction file msg wrote into the repository, is no longer written.

## Technical Details

### Back-end

The project has no rule doc for the back-end. `docs/naming.md` is the only rule doc and holds no rule yet, so the work follows the code of `plugin/skills/code-review/review.mjs` and the conventions in `CLAUDE.md`. The brief's guardrails hold throughout: every test points `HOME`, `MSG_HOMES` and `GIT_CONFIG_GLOBAL` at temporary locations and sets `GIT_CONFIG_NOSYSTEM=1`, no test starts Claude Code, no test reaches the network, and no dependency is added.

**Finding the project.** `prepare` in `plugin/skills/code-review/review.mjs` runs `msg where --root <repo>` once, right after it has found the root of the repository with `topOf`. When the command exits `0`, the folder it prints is the project folder. When `msg` cannot be started because it is not on the `PATH`, there is no project and the reason is the words "`msg` is not on the `PATH`". When it exits with another code, there is no project and the reason is the first line msg wrote to stderr, without its leading `error: `. The function that does this is exported, so that a unit test can call it with a folder.

**Reading the manifest from the project folder.** `findChecks` and `gatherRules` stop looking for `project.yml` in the copy of the code and in the repository. With a project folder they read `<project folder>/project.yml`; with none there is no manifest. `findChecks` keeps its order: the `--check` options, then `autopilot` → `checks` of the manifest, then the scripts of `package.json`.

**Reading the planning files from the project folder.** In `gatherRules`, the doc of each area under `areas`, the `.md` files of the item's folder under the tasks folder and under the roadmap folder, and each file of `docs/prompts/` whose run log names the item are looked up in the project folder and copied to `rules/<path from the project folder>` in the run folder, with the labels they have today. A path that `looksSecret` is still left out. The item's number is read from the names of the branches under review; the changed files are no longer searched for it, because a planning file is no longer part of a change. The `CLAUDE.md` and `AGENTS.md` of each touched folder, and with no manifest the contributing guide and the linter settings at the root, are read from the copy of the code or from the repository exactly as today.

**The cleaner's rules.** The loop over `.claude/agents/msg-cleaner.md` and `.codex/agents/msg-cleaner.toml` is removed. The script copies `agents/cleaner.md` of the plugin, which is two folders above the script's own folder, to `rules/plugin/agents/cleaner.md`, with the label `what msg calls not needed`. When that file does not exist, nothing is added. `plugin/skills/code-review/reviewer-brief.md` calls that file the project's; its sentence is corrected to say it is msg's.

**Saying that there is no project.** The record of a run (`RunRecord`) gains the reason, empty when a project was found. `reportText` adds one line to the top of the report when the reason is not empty: `**No msg project was found:** <reason>.` followed by `The review used no project rules.` on the same line. It stands with the other top lines, so a report of a failed round holds it too.

**Tests.** `test/integration/code-review.test.ts` runs the script with a `PATH` it controls. The cases that write a `project.yml` into the repository are rewritten: the repository is registered in a home under a temporary `MSG_HOMES`, with `msg` served from `dist/cli.js` as `test/integration/address-review.test.ts` does, and the manifest, the rule doc, the task file, the roadmap entry and the brief are written in the project folder. New cases cover: a project's rule doc and checks reach the run folder; no `msg` on the `PATH` gives the report line and a review that still runs; a repository that is not registered gives the line with msg's refusal; a repository registered in two homes gives the line with that refusal; the plugin's `agents/cleaner.md` is among the rules, and a `.claude/agents/msg-cleaner.md` in the repository is not. The cases that have no manifest keep a `PATH` on which `msg` refuses or is missing, and their expected reports gain the line where they print a whole report. `test/integration/stack-review.test.ts` runs `prepare` as well, so it gets a controlled `PATH` and the same line in the whole report it prints. `test/unit/review-script.test.ts` follows any signature it calls.

**The three skills.** `plugin/skills/code-review/SKILL.md` says for `--target`: pass it when the work targets another branch than the remote's default, as the user or the project's instructions say; it no longer names `CLAUDE.md` as the place. For `--check` it says the checks come from `autopilot` → `checks` in `project.yml` of the project folder. `plugin/skills/stack-review/SKILL.md` and `plugin/skills/address-review/SKILL.md` say the same of `project.yml` where they name it. Neither gains a `--target`: the base of a pull request comes from GitHub. `test/unit/skills.test.ts` checks that each of the three names the project folder beside `project.yml`.

**README.** The part "Code review" says that the project's rules and checks are read from the project folder `msg where` prints, that the review still runs when there is none, and what the report then says.

### Front-end

None. The item has no screen.

### Technical References

- None. The brief asked for no research.

## As built

- An empty reason means a project was found, so `prepare` always writes one when it was not, also when `msg` fails and prints nothing.
- An area whose doc is empty or is a folder is skipped. Copying it would have crashed `prepare`.
- The review tests run with a `PATH` of one temporary folder, through `test/tools/review-env.ts`, so they never reach the `msg` installed on the machine.

## Blockers

- `prepare` of `plugin/skills/code-review/review.mjs` fails when the working tree changes while it reads it (`differences(tree, treeState(repo))`). Running `msg where` writes nothing into the repository, so the check is not affected; a test of a registered repository proves it.
- `msg where` reads `.msg-local.json` of each home under `MSG_HOMES`. A review started from a linked worktree of the repository passes the worktree's root to `--root`; whether msg finds the project from there is what `src/core/projects.ts` decides, and the script reports a refusal as "no msg project" either way.
