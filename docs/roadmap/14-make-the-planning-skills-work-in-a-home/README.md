# 14 — Make the planning skills work in a home

**Depends on:** 13 · **Status:** done · **Estimate:** 8 · **Merged:** 2026-12-29

## Context

This project is a command-line tool called msg. It supports a way of planning software work in documents: a log of requirements, roadmap items, task files with acceptance criteria, and rule documents that record how a project is built. Most of that planning is done with an AI coding assistant, Claude Code. msg ships a plugin for the assistant, and the larger part of the plugin is a set of skills. A skill is a file of instructions the assistant follows when the developer asks for one job by name: turn an idea into requirements, plan a roadmap item, break it into tasks, review the tasks, bring the tables up to date, draw a diagram of a request, and so on.

The skills were written when msg installed itself into each code repository. They all begin the same way: read the manifest, a file called `project.yml`, at the top of the repository, then read and write the planning documents in the `docs` folder beside it. They recompute tables with two commands the installer added to the repository's build file, and when the manifest is missing they tell the developer to run the installer.

None of that is true any more. The planning documents live in a home, a git repository of the developer's own, with one folder for each code repository; such a folder is called a project. The code repository holds no msg file at all. A skill that looks for the manifest at the top of the repository finds nothing and stops, or worse, writes a document where no document belongs. The installer it points at no longer exists, and neither do the two build commands: the tables are recomputed by a command of msg itself.

This item rewrites the instructions so that the skills work where the documents are now. Every skill that reads or writes planning documents starts by finding the project folder. A session is told that folder when it starts, and a command of msg prints it when the session was not told. When msg does not know the repository, the skill stops, repeats what msg said, and writes nothing. From then on the manifest and every planning document are read from the project folder, while code is still read from the code repository the session works in. A document that points at code names it by its path from the top of the code repository, because the two no longer share a folder; a link from one planning document to another stays as it was.

Writing documents into another repository raises a question the old skills never had: who commits them. Until now the planning documents were committed with the code. Now each skill that wrote documents ends by committing them in the home, and only them. It commits on whatever branch the home is on, never creates a branch there, never pushes, and never touches a file it did not write, so other work in the home is left alone. It sets no author: the home carries its own git identity, which may differ from the one used for the code. When a skill runs as a step of an unattended run, it leaves the commit to whatever called it.

A few skills change beyond that. The one that writes API contracts no longer falls back to writing a file at the top of a repository when it finds no manifest. The one that breaks an item into tasks no longer describes a check that used to block a merge, because that check is gone; it says that nothing blocks a merge and that a msg command lists what was left half accepted. The one that brings tables up to date says that the date which retires an item's task files is written by hand once the item's branch has been merged. The one that adapts the rule documents reads the technology from the code repository and writes the documents in the project folder. The two that write prompt files write them into the project, and where there is no project they give the prompt in the conversation and write nothing.

Every change here is to instructions, not to code. A test cannot prove that instructions are good, but it can hold the few words each rule depends on, so that a later edit does not quietly bring an old command back.

## Technical Details

### Back-end

The project has no rule doc for the back-end. `docs/naming.md` is the only rule doc and holds no rule yet, so the work follows the files under `plugin/skills/` and the conventions in `CLAUDE.md`. Every change is to the text of a `SKILL.md` under `plugin/skills/`, to `test/unit/skills.test.ts` and to `README.md`; no file under `src/` changes. The names of things are as the session context of `msg context` prints them: the project folder (its line starts `- Project folder:`), the home, the code repository. The skills of code review (`code-review`, `stack-review`, `address-review`), `autopilot` and the agents under `plugin/agents/` are not changed here: later items rewrite them.

**Finding the project.** Each of the nine planning skills, `pre-roadmap`, `roadmap-plan-item`, `roadmap-task-breakdown`, `roadmap-task-review`, `roadmap-sync`, `docs-adapt`, `api-contracts`, `sequence-diagrams` and `wireframes`, replaces its "read `project.yml` first" passage with one that says, in these words or close to them: find the project folder first; the session context names it on its `Project folder:` line; when the context does not hold it, run `msg where`, which prints it; when `msg where` refuses, stop, repeat its error line and write nothing; `project.yml` and every planning path the skill names are inside the project folder; "the repository" means the code repository, where code, a `package.json` or a served API description is read. A project folder with no `project.yml` means stop and say so; no skill names an installer for it.

**Commands and words that are gone.** In the fourteen skills of this item, the nine above and `write-prompt`, `write-prompt-slides`, `brainstorm`, `grill-me` and `commit`, `msg sync` stands where `make roadmap-sync` stood and `msg sync --check` where `make roadmap-check` stood. None of the fourteen names `npx @lucas-gomide/msg-cli`, `msg init`, `add-area`, `migrate-roadmap`, `msg uninstall`, a `Makefile`, `scripts/roadmap-sync.mjs` or a vendored engine.

**References to code.** Where a skill tells its reader to cite code, in a Blockers bullet, a Pattern bullet or a `file:line`, it says the path is written from the code repository's root. A link between two planning documents stays relative, as the task template's `../../roadmap/NN-slug/README.md` is.

**Committing.** Eleven skills write planning documents: the nine planning skills, `write-prompt` and `write-prompt-slides`. Each gains a last part, headed "Commit what you wrote", that says: end by committing, in the home, the documents this skill wrote; commit on the branch the home is on, and never create a branch there or push; stage only the paths this skill wrote, the tables `msg sync` rewrote included, and never a file it did not write, so that other changes in the home stay as they are; write the message as `<type>: summary`; set no name, email or author, because the home's own git settings carry the identity; when the commit fails, print git's message and leave the files; when the caller said the run is unattended, do not commit, the caller does. A skill that another skill invoked commits its own paths, so `roadmap-plan-item`, which invokes the three artifact skills, commits the item's `README.md` and the tables last.

**Skill by skill.** `api-contracts` loses its standalone fallback: with no project it stops, as every planning skill does, and writes no `openapi.json` at a repository's root. It looks for the API description the application serves in the code repository and for the contracts of other items in the project folder. `roadmap-task-breakdown` says `test-script.md` sits in `docs/tasks/<item>/`, beside the task files. It drops the passage on an item in the old single-file shape and the passage on the `acceptance-criteria-gate.sh` hook; in their place it says nothing blocks a merge and `msg status` lists a task left half accepted. `roadmap-sync` says `msg sync` does the computing, drops the passage on the two build targets and the vendored engine and the passage on the `retire-breakdown-post.sh` hook, and says the marker that retires a breakdown, `**Merged:** <date>` or `**Landed:** <date>`, is written by hand after the item's branch was merged in the code repository, then `msg sync`, then the folder is retired with a commit in the home. `docs-adapt` says `msg add-repo` is what leaves a project with its rule docs, reads the stack from the code repository, writes the rule docs and `project.yml` in the project folder, and to add an area says to add the line under `areas:` in `project.yml` and create the doc, by hand. `write-prompt` and `write-prompt-slides` write into `docs/prompts/` of the project folder and number from the files there; with no current project they give the prompt in the conversation, write no file, and say `msg add-repo <path>` registers the repository. `brainstorm` and `grill-me` change only where they name another skill, if they still name one wrongly. `commit` says it commits the code repository only, and that planning documents are committed in the home by the skill that wrote them.

**Tests.** `test/unit/skills.test.ts` gains one block for the skills in a home. It reads the files under `plugin/skills/` and holds the words the rules depend on, never a sentence: each of the nine planning skills names `msg where` and `Project folder`; each of the eleven that write holds the heading "Commit what you wrote" and the words `never push`, in whatever case; none of the fourteen holds one of the gone commands and words listed above; `api-contracts` holds no `standalone`; `roadmap-task-breakdown` and `roadmap-sync` name neither removed hook; `write-prompt` and `write-prompt-slides` name `msg add-repo`; `commit` holds `code repository`. A test already in that file that pins a sentence this item removes is changed or removed with it.

**README.** The part "The workflow" gains a short paragraph: the planning skills find the project folder, read and write the planning documents there, and commit what they wrote in the home, never in the code repository.

### Front-end

None. The item has no screen.

### Technical References

- None. The brief asks for no research on this item.

## As built

- The skills name the paths in both `git add` and `git commit`, so a file someone else had already staged in the home is not taken along.

## Blockers

- Whether a session started in a code repository may write in the home without asking depends on the developer's Claude Code settings; `README.md` holds nothing on it yet, and the item that describes installing the plugin writes that part. The skills are written as if the write is allowed.
