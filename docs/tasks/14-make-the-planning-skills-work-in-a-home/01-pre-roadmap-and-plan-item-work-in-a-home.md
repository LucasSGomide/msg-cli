# 01 — pre-roadmap and roadmap-plan-item work in a home

**Roadmap:** [14](../../roadmap/14-make-the-planning-skills-work-in-a-home/README.md) · **Scope:** back-end · **Depends on:** —

**Tier:** heavy — sets the pattern the later slices copy: the passage that finds the project, the part on committing, and the test block they extend

**Kind:** documentation — `plugin/skills/pre-roadmap/SKILL.md`, `plugin/skills/roadmap-plan-item/SKILL.md`

## Context

This project is a command-line tool called msg. It supports planning software work in documents, and most of that planning is done with an AI coding assistant, Claude Code. msg ships a plugin for the assistant, and much of the plugin is a set of skills: files of instructions the assistant follows when the developer asks for one job by name.

The skills were written when msg installed itself into each code repository. They tell the assistant to read a manifest called `project.yml` at the top of the repository and to keep the planning documents in the `docs` folder beside it. That is no longer where anything is. The planning documents live in a home, a git repository of the developer's own, with one folder for each code repository; such a folder is called a project, and the manifest is inside it. The code repository holds no msg file. A session of the assistant is told at its start which folder its project is, and the command `msg where` prints it when the session was not told.

This slice rewrites the first two skills of the planning workflow. One turns a feature idea into rows of the requirements log. The other turns a recorded feature into a roadmap item: a folder with a main document and, where they apply, an API contract, diagrams and wireframes, each written by a skill it invokes. After this slice both begin by finding the project folder and stop, writing nothing, when msg does not know the repository. They read the manifest, the requirements log and the roadmap from the project folder, and the second recomputes the tables with `msg sync`, a command of msg itself, in place of two commands the old installer added to a build file.

Both skills also gain an ending. The documents they write are now in another repository than the code, so nothing commits them unless the skill does. Each ends by committing what it wrote in the home, and only that: on the branch the home is on, with no new branch, no push, and no author set, because the home has a git identity of its own. In an unattended run the skill leaves the commit to whatever called it.

A test cannot say whether instructions are good. It can hold the few words each rule depends on, so a later edit does not quietly bring an old command back. This slice writes that test for its two skills, in a form the later slices extend with one line for each skill.

## Technical details

- **Back-end** — in each skill of this task, the "read `project.yml` first" passage becomes one that says, in these words or close to them: find the project folder first; the session context names it on its `Project folder:` line; when the context does not hold it, run `msg where`, which prints it; when `msg where` refuses, stop, repeat its error line and write nothing; `project.yml` and every planning path the skill names are inside the project folder; "the repository" means the code repository, where code, a `package.json` or a served API description is read. A project folder with no `project.yml` means stop and say so; no installer is named, so the words in `pre-roadmap` on "an install that predates" the `requirementsFile` key go, and a missing key still stops it.
- **Back-end** — in each skill of this task, `msg sync` stands where `make roadmap-sync` stood and `msg sync --check` where `make roadmap-check` stood. None names `npx @lucas-gomide/msg-cli`, `msg init`, `add-area`, `migrate-roadmap`, `msg uninstall`, a `Makefile`, `scripts/roadmap-sync.mjs` or a vendored engine. Where a skill tells its reader to cite code, it says the path is written from the code repository's root; a link between two planning documents stays relative.
- **Back-end** — each skill of this task that writes documents gains a last part headed "Commit what you wrote" that says: end by committing, in the home, the documents this skill wrote; commit on the branch the home is on, never push, and never create a branch there; stage only the paths this skill wrote, the tables `msg sync` rewrote included, and never a file it did not write, so other changes in the home stay as they are; write the message as `<type>: summary`; set no name, email or author, because the home's own git settings carry the identity; when the commit fails, print git's message and leave the files; when the caller said the run is unattended, do not commit, the caller does.
- **Back-end** — `roadmap-plan-item` invokes `api-contracts`, `sequence-diagrams` and `wireframes`; it says each of them commits its own paths, that it tells them when the run is unattended, and that it commits the item's `README.md` and the tables `msg sync` rewrote last. An exploration or a ditched record is committed by the same rules, and so is the ditched doc a revival deletes. Its table of what a roadmap item's folder holds says `test-script.md` is in `docs/tasks/<item>/`, beside the task files, not in the item's folder.
- **Back-end** — `test/unit/skills.test.ts` gains one block for the skills in a home, written so that a later task adds a skill to a list and not a new test. It reads the files under `plugin/skills/` and holds words, never a sentence: each planning skill of this task names `msg where` and `Project folder`; each holds the heading "Commit what you wrote" and the words `never push`, in whatever case; none holds one of the gone commands and words. A test already in that file that pins a sentence this task removes is changed or removed with it.
- **Back-end** — nothing else in a skill is reworded: a sentence that is still true stays as it is, and no file under `src/`, `plugin/agents/` or another skill's folder changes. The skills are written as if writing in the home is allowed; none says anything about permission settings.

## Acceptance criteria

- [x] `(read)` `pre-roadmap` and `roadmap-plan-item` each begin by finding the project folder from the session context or `msg where`, say to stop, repeat the refusal and write nothing when `msg where` refuses, and say to stop when the project folder has no `project.yml`
- [x] `(read)` both read `project.yml`, the requirements file and the roadmap from the project folder, `roadmap-plan-item` runs `msg sync` and `msg sync --check` where it ran the two `make` commands, and it says a path to code is written from the code repository's root
- [x] `(read)` both end with the part "Commit what you wrote", which holds every rule of the commit: the home's branch, only the paths written, the `<type>: summary` message, no identity set, no push, no new branch, git's message on failure, and no commit when the run is unattended
- [x] `(unit)` each of the two skills names `msg where` and `Project folder`, holds the heading "Commit what you wrote" and the words `never push`, and holds none of `npx @lucas-gomide/msg-cli`, `make roadmap-sync`, `make roadmap-check`, `msg init`, `add-area`, `migrate-roadmap`, `msg uninstall`, `Makefile`, `scripts/roadmap-sync.mjs` and `vendored`

## References

- [Roadmap item](../../roadmap/14-make-the-planning-skills-work-in-a-home/README.md) — the full picture, with the change for every skill

## Implement with

No project skill covers this; work directly from this file.
