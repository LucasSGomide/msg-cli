# 16 — Run autopilot across the code repository and the home

**Depends on:** 15 · **Status:** done · **Estimate:** 8 · **Merged:** 2026-12-29

## Context

This project is a command-line tool called msg. It supports a way of planning software work in documents: roadmap items, task files with acceptance criteria, and briefs that say what a piece of work is to build. Most of the work is done by an AI coding assistant, Claude Code, and msg ships a plugin for that assistant. One part of the plugin is autopilot, a set of instructions that lets the assistant build several roadmap items with nobody watching. The developer hands over a brief and leaves. For each item the assistant records the requirements, plans the item, breaks it into tasks and builds the tasks one at a time. It does not do that work alone: it starts helper agents, each with a fixed job. An implementer writes one task. A verifier judges the result against the task file and changes nothing. A reviewer checks the breakdown before any code is written. A cleaner removes what an item turned out not to need. The assistant that runs the show checks each result itself, commits it, and keeps a log of the run inside the brief.

All of those instructions were written for one repository. The brief, the task files, the tables that list them and the code lay side by side, so one branch held all of it and one commit held a task's code together with the boxes it ticked. That is no longer where things are. The planning documents now live in a home, a git repository of the developer's own, with one folder for each code repository; that folder is called the project folder. The code repository holds code and nothing of msg. A run that follows the old instructions looks for the brief beside the code, stages task files in a repository that does not have them, and hands its agents paths that lead nowhere.

This item rewrites the instructions for two working trees. The run first finds the project folder, and stops with a pointer to the command that registers a repository when there is none. The brief and its log are in the project folder. The code repository gets what it always got: one branch for each item, stacked on the one before, one commit for each task and one for each clean-up. But a task's commit there now holds its code and nothing else. The home gets no branch. It gets a commit for an item's requirements and roadmap entry, one for its breakdown, and one for each task, made right after the task's code is committed and naming that commit, so the two histories can be read side by side. At the end the brief and its log are committed there too. Every commit in the home holds only what the run wrote, uses the identity the home is set up with, and is never pushed.

The helper agents are told the same in their own files. Each prompt that starts one gives it both paths in plain words, the project folder and the code repository, because the context a session is handed at its start may not reach a helper. An implementer writes code in one tree and ticks its boxes in the other, and commits in neither. A verifier is shown the uncommitted changes of both and must leave both as it found them. The reviewer's changes are in the home only, the cleaner's in the code only.

Two things follow from having two histories. A run that is stopped and started again reads the log and both histories, and when it finds a task whose code was committed and whose record in the home was not, it makes the missing commit and goes on. And a commit in the home that fails stops the run, because every later task builds on that record.

Nothing in the item changes the command-line tool. It is text: the autopilot instructions, the template a brief is written from, the five agent files, and the part of the README that describes an unattended run.

## Technical Details

### Back-end

The project has no rule doc for the back-end. `docs/naming.md` is the only rule doc and holds no rule yet, so the work follows the text of `plugin/skills/autopilot/SKILL.md` as it stands, the wording items 12 to 14 set for a project in a home, and the conventions in `CLAUDE.md`. The brief's guardrails hold throughout. Every task of this item is a documentation task: it changes skill, agent or README text, and its test checks the shape of a file and the words a rule depends on, never one test for each sentence. `.claude/skills/msg-autopilot/` and `.claude/agents/` are this repository's installed copy and are not changed.

**Finding the project, and where the brief is.** `plugin/skills/autopilot/SKILL.md` opens "Before anything" with the passage the planning skills use: the session context names the project folder on its `Project folder:` line; when it does not, `msg where` prints it; when `msg where` refuses, the skill stops, repeats the error line, names `msg add-repo <path>` and writes nothing. The sentence that sends the user to `npx @lucas-gomide/msg-cli init` goes. `project.yml`, `docs/prompts/` and every planning path are in the project folder. "Invocation" says the brief's path is taken from the project folder, or is absolute. "Intake" writes the brief into `docs/prompts/` of the project folder, from `${CLAUDE_SKILL_DIR}/brief-template.md`, and "A later session" numbers a new brief there.

**The two repositories at the start.** "Before anything" says: the branch the code repository is on is the run's target unless the brief's Ending names another; the uncommitted files of both repositories are listed and logged once; in the home, everything uncommitted but the brief is someone else's and is never staged.

**What is committed where.** The loop and "One task" say, in these words or close to them:

- In the code repository: one branch for each item, created with exactly `git checkout -b <type>/<NN>-<slug>` run in the code repository, from the previous item's branch; one commit for each task, holding the task's code and nothing else; one clean-up commit for each item.
- In the home: no branch, and never a push. One commit for an item's requirements and roadmap entry, with a rule doc the item changes. One for its breakdown, after the review. One for each task, holding the ticked boxes, the task's `test-script.md` section and the tables `msg sync` rewrote, made right after the task's code commit, with that commit's short hash in its message. One at the end for the brief and its run log.
- Each commit in the home is made as the planning skills make theirs: `git -C "<project folder>" add -- <paths>` and `git -C "<project folder>" commit -m "<type>: summary" -- <paths>`, only this run's paths, the home's own identity, no name, email or author set.
- A commit in the home that fails stops the run. "When the run stops early" lists it with a tool the work cannot go on without.

**Checks and the engine.** The commands under `autopilot` → `checks` run in the code repository. `msg sync`, then `msg sync --check`, stand wherever `make roadmap-sync` and `make roadmap-check` stood: in the loop, in "One task" and in "The clean-up".

**The agents.** Every spawn names its agent as `msg:<name>`: `msg:implementer`, `msg:verifier`, `msg:breakdown-reviewer`, `msg:cleaner`. Every spawn gives the agent the project folder and the code repository as two paths in the prompt itself, and the skill says why: the context a hook adds is a help, not a promise. The implementer is given the task file's path in the project folder. The verifier is given the uncommitted changes of both repositories, and afterwards both working trees must be unchanged. The breakdown reviewer's diff is in the home only and holds documents only. The cleaner's diff is in the code repository only, and its range of commits is a range of the code repository.

**The run log, resuming and the endings.** The `task` line of the run log keeps the code commit. "Resuming" reads the log and the history of both repositories; a task with a code commit and no commit in the home gets that commit made, and the run goes on. `leave-branches` commits the brief and its run log in the home and leaves the code branches. The brief's `Status` line is updated before that commit, so the commit holds it; the rating question stays the last line of the run. `fast-forward` does the same in the home, then merges in the code repository with `--ff-only`, as today. The sentence on the acceptance hook goes from the skill and from the README: neither ending names it.

**The brief template.** `plugin/skills/autopilot/brief-template.md` keeps its line `Run with /msg:autopilot docs/prompts/NN-slug.md`, and says in its "Where things stand" hint that the facts are checked in both the code repository and the project folder.

**The five agent files.** `plugin/agents/implementer.md`, `verifier.md`, `breakdown-reviewer.md`, `cleaner.md` and `review-agent.md` each say, in their own words, where the task file is, which tree holds what, and that the agent commits nothing.

- `implementer.md`: it is given the project folder and the code repository. `project.yml`, the task file, the rule docs and `test-script.md` are in the project folder; code and tests are in the code repository, where the checks run. It commits in neither.
- `verifier.md`: it is given both paths and the uncommitted changes of both. It reads the old code by exporting the base commit of the code repository. It edits nothing in either tree.
- `breakdown-reviewer.md`: the item and its task files are in the project folder; it edits documents there and nothing in the code repository; it commits nothing.
- `cleaner.md`: `project.yml` and the task files are in the project folder and are read, never edited; it removes in the code repository only; it commits nothing.
- `review-agent.md`: it works only in the run folder its prompt names, where the code and the project's rules are copies, and commits nothing. It has no task file.

**Tests.** `test/unit/skills.test.ts`, in its block on `/msg:autopilot`, checks the words the rules above depend on: `msg where` and `msg add-repo`; `msg sync --check` and no `make roadmap-`; the four `msg:<name>` agents; "short hash"; that no "acceptance hook" and no `npx @lucas-gomide/msg-cli` remain. `test/unit/roles.test.ts` checks that each of the five agent files names the project folder or the run folder, and says it makes no commit.

**README.** The part "Unattended runs" says a run works across the code repository and the home: where the brief is, what is committed in each, and that a commit in the home that fails stops the run. "The two endings" loses the sentence on the acceptance hook.

### Front-end

None. The item has no screen.

### Technical References

- None. The brief asked for no research.

## As built

- The planning is committed in the home before the item's branch is created in the code repository. The plan had both in one step, which a run on items already planned would have skipped, branch included.
- A resumed run knows that a record is missing in the home by two signs: no commit message there carries the code commit's short hash, and the task's ticked boxes are uncommitted.

## Blockers

- Whether the context of `SessionStart` reaches a sub-agent is not said by the Claude Code documentation, as the brief records under "Where things stand". The skill therefore gives both paths in every prompt and never relies on the hook.
- `plugin/hooks/branch-guard-post.sh` lifts the branch guard only for `git checkout -b` or `git switch -c` run in the code repository, with `cwd` or `git -C <dir>` naming it. The skill's branch command has to be run there, which is why the text says "run in the code repository".
