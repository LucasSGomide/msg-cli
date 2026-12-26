# 02 — roadmap-task-breakdown and roadmap-task-review work in a home

**Roadmap:** [14](../../roadmap/14-make-the-planning-skills-work-in-a-home/README.md) · **Scope:** back-end · **Depends on:** 01

**Tier:** standard — two skills are rewritten, and the breakdown skill loses two passages whose replacements are decided

**Kind:** documentation — `plugin/skills/roadmap-task-breakdown/SKILL.md`, `plugin/skills/roadmap-task-review/SKILL.md`

## Context

This project is a command-line tool called msg. It supports planning software work in documents, and most of that planning is done with an AI coding assistant, Claude Code. msg ships a plugin for the assistant, and much of the plugin is a set of skills: files of instructions the assistant follows when the developer asks for one job by name.

The skills were written when msg installed itself into each code repository. They tell the assistant to read a manifest called `project.yml` at the top of the repository and to keep the planning documents in the `docs` folder beside it. That is no longer where anything is. The planning documents live in a home, a git repository of the developer's own, with one folder for each code repository; such a folder is called a project, and the manifest is inside it. The code repository holds no msg file. A session of the assistant is told at its start which folder its project is, and the command `msg where` prints it when the session was not told.

This slice rewrites the two skills that deal with task files. One breaks a roadmap item into task files, each a small piece of work with acceptance criteria written as checkboxes. The other reviews such a breakdown against its roadmap item and fixes the gaps it finds. After this slice both begin by finding the project folder, stop when msg does not know the repository, read the manifest and every document from the project folder, and end by committing what they wrote in the home, under the same rules as the other planning skills. In an unattended run they leave the commit to whatever called them.

The breakdown skill changes in three more places. It says where the hand-run test script of an item sits: in the item's task folder, beside the task files. It loses a passage about roadmap items kept as one file instead of a folder, which pointed at a command that no longer exists. And it loses its description of a hook that used to block a merge when a task was accepted only half way. That hook has been removed, because a merge in the code repository no longer carries task files. In its place the skill says that nothing blocks a merge and that the command `msg status` lists a task left half accepted. The rule that a ticked checkbox is never unticked or rewritten stays word for word.

A test holds the few words these rules depend on. An earlier slice wrote it; this one adds its two skills.

## Technical details

- **Back-end** — in each skill of this task, the "read `project.yml` first" passage becomes one that says, in these words or close to them: find the project folder first; the session context names it on its `Project folder:` line; when the context does not hold it, run `msg where`, which prints it; when `msg where` refuses, stop, repeat its error line and write nothing; `project.yml` and every planning path the skill names are inside the project folder; "the repository" means the code repository, where code, a `package.json` or a served API description is read. A project folder with no `project.yml` means stop and say so; no installer is named.
- **Back-end** — in each skill of this task, `msg sync` stands where `make roadmap-sync` stood and `msg sync --check` where `make roadmap-check` stood. None names `npx @lucas-gomide/msg-cli`, `msg init`, `add-area`, `migrate-roadmap`, `msg uninstall`, a `Makefile`, `scripts/roadmap-sync.mjs` or a vendored engine. Where a skill tells its reader to cite code, it says the path is written from the code repository's root; a link between two planning documents stays relative.
- **Back-end** — each skill of this task that writes documents gains a last part headed "Commit what you wrote" that says: end by committing, in the home, the documents this skill wrote; commit on the branch the home is on, never push, and never create a branch there; stage only the paths this skill wrote, the tables `msg sync` rewrote included, and never a file it did not write, so other changes in the home stay as they are; write the message as `<type>: summary`; set no name, email or author, because the home's own git settings carry the identity; when the commit fails, print git's message and leave the files; when the caller said the run is unattended, do not commit, the caller does. Both skills invoke others (`roadmap-sync`, and the artifact skills in a review): each invoked skill commits its own paths, and is told so when the run is unattended.
- **Back-end** — `roadmap-task-breakdown` says `test-script.md` sits in `docs/tasks/<item>/`, beside the task files and the folder's `README.md`. Its passage on an item in the old single-file shape, with `msg migrate-roadmap`, is removed.
- **Back-end** — `roadmap-task-breakdown` loses the passage on the `acceptance-criteria-gate.sh` hook. In its place: nothing blocks a merge, and `msg status` lists a task left half accepted. The sentences on ticked checkboxes stay.
- **Back-end** — the block for the skills in a home in `test/unit/skills.test.ts`, which an earlier task wrote, gains this task's skills in its lists, and one or two words for what is particular to them, named in the criteria below. It holds words, never a sentence. A test already in that file that pins a sentence this task removes is changed or removed with it.
- **Back-end** — nothing else in a skill is reworded: a sentence that is still true stays as it is, and no file under `src/`, `plugin/agents/` or another skill's folder changes. The skills are written as if writing in the home is allowed; none says anything about permission settings.

## Acceptance criteria

- [x] `(read)` `roadmap-task-breakdown` and `roadmap-task-review` each begin by finding the project folder from the session context or `msg where`, say to stop, repeat the refusal and write nothing when `msg where` refuses, and say a path to code is written from the code repository's root
- [x] `(read)` both end with the part "Commit what you wrote", holding every rule of the commit, the unattended case included
- [x] `(read)` `roadmap-task-breakdown` says `test-script.md` sits in `docs/tasks/<item>/` beside the task files, says nothing blocks a merge and `msg status` lists a task left half accepted, and still says a ticked checkbox is never unticked, rewritten or deleted
- [x] `(unit)` each of the two skills names `msg where` and `Project folder`, holds the heading "Commit what you wrote" and the words `never push`, and holds none of the gone commands and words; `roadmap-task-breakdown` names `msg status` and holds none of `acceptance-criteria-gate`, `retire-breakdown` and `single-file`

## References

- [Roadmap item](../../roadmap/14-make-the-planning-skills-work-in-a-home/README.md) — the full picture, with the change for every skill

## Implement with

No project skill covers this; work directly from this file.
