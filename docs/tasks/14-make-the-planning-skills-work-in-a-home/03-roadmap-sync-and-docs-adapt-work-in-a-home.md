# 03 — roadmap-sync and docs-adapt work in a home

**Roadmap:** [14](../../roadmap/14-make-the-planning-skills-work-in-a-home/README.md) · **Scope:** back-end · **Depends on:** 02

**Tier:** standard — two skills are rewritten around commands and files that changed, with each replacement decided

**Kind:** documentation — `plugin/skills/roadmap-sync/SKILL.md`, `plugin/skills/docs-adapt/SKILL.md`

## Context

This project is a command-line tool called msg. It supports planning software work in documents, and most of that planning is done with an AI coding assistant, Claude Code. msg ships a plugin for the assistant, and much of the plugin is a set of skills: files of instructions the assistant follows when the developer asks for one job by name.

The skills were written when msg installed itself into each code repository. They tell the assistant to read a manifest called `project.yml` at the top of the repository and to keep the planning documents in the `docs` folder beside it. That is no longer where anything is. The planning documents live in a home, a git repository of the developer's own, with one folder for each code repository; such a folder is called a project, and the manifest is inside it. The code repository holds no msg file. A session of the assistant is told at its start which folder its project is, and the command `msg where` prints it when the session was not told.

This slice rewrites two skills that keep a project's documents in order. The first brings the tables of the planning documents up to date after a change, and retires the task files of a roadmap item once its work has shipped. The second adapts the rule documents, which record how a project is built, to the technology the project really uses.

After this slice both begin by finding the project folder, stop when msg does not know the repository, and end by committing what they wrote in the home, under the same rules as the other planning skills.

The first skill describes a script inside the repository and two commands in its build file. Both are gone: the tables are recomputed by `msg sync`, and `msg sync --check` reports what is stale without writing. The skill also describes a hook that wrote a date on a roadmap item when its branch was merged. That hook has been removed. The skill now says the developer writes that line by hand after the item's branch was merged in the code repository, then runs `msg sync`, and then the skill retires the folder with a commit in the home.

The second skill says an installer left the rule documents behind and names commands that add an area or uninstall msg. None of them exists. It now says `msg add-repo`, which registers a repository, is what writes the rule documents; that the technology is read from the code repository while the documents are written in the project folder; and that an area is added by hand, with one line in the manifest and one new document.

A test holds the few words these rules depend on. An earlier slice wrote it; this one adds its two skills.

## Technical details

- **Back-end** — in each skill of this task, the "read `project.yml` first" passage becomes one that says, in these words or close to them: find the project folder first; the session context names it on its `Project folder:` line; when the context does not hold it, run `msg where`, which prints it; when `msg where` refuses, stop, repeat its error line and write nothing; `project.yml` and every planning path the skill names are inside the project folder; "the repository" means the code repository, where code, a `package.json` or a served API description is read. A project folder with no `project.yml` means stop and say so; no installer is named.
- **Back-end** — in each skill of this task, `msg sync` stands where `make roadmap-sync` stood and `msg sync --check` where `make roadmap-check` stood. None names `npx @lucas-gomide/msg-cli`, `msg init`, `add-area`, `migrate-roadmap`, `msg uninstall`, a `Makefile`, `scripts/roadmap-sync.mjs` or a vendored engine. Where a skill tells its reader to cite code, it says the path is written from the code repository's root; a link between two planning documents stays relative.
- **Back-end** — each skill of this task that writes documents gains a last part headed "Commit what you wrote" that says: end by committing, in the home, the documents this skill wrote; commit on the branch the home is on, never push, and never create a branch there; stage only the paths this skill wrote, the tables `msg sync` rewrote included, and never a file it did not write, so other changes in the home stay as they are; write the message as `<type>: summary`; set no name, email or author, because the home's own git settings carry the identity; when the commit fails, print git's message and leave the files; when the caller said the run is unattended, do not commit, the caller does. `roadmap-sync` commits its own paths also when another skill invoked it, unless it was told the run is unattended.
- **Back-end** — `roadmap-sync` says `msg sync` does the computing, and drops the passage on the two build targets, the vendored engine and "whatever gate the project runs". The output it tells its reader to read is that of `msg sync`, and where the skill says "the script" it names `msg sync`. The one fact of the dropped passage that is still true stays, as a sentence about `msg sync --check`: it also fails on a path in `project.yml` that points at nothing.
- **Back-end** — `roadmap-sync` drops the passage on the `retire-breakdown-post.sh` hook. It says the marker, `**Merged:** <date>` or `**Landed:** <date>`, is written by hand on the roadmap item's header after the item's branch was merged in the code repository; then `msg sync` lists the folder under `retire`; then the folder is retired, `## As built` first, with a commit in the home. The sentence that leaves the version-control command open goes: the home is a git repository, and the deleted folder is part of that commit.
- **Back-end** — `docs-adapt` says `msg add-repo` leaves a project with its rule docs, in its frontmatter `description` and wherever the text says `init`; it reads `package.json`, lockfiles, config files and the source layout from the code repository, and writes the rule docs and `project.yml` in the project folder. To add an area it says to add the line under `areas:` in `project.yml` and create the doc, by hand. Its sentences on `add-area`, `--seed` and `msg uninstall` are removed, and it runs `msg sync --check` where it ran `make roadmap-check`.
- **Back-end** — the block for the skills in a home in `test/unit/skills.test.ts`, which an earlier task wrote, gains this task's skills in its lists, and one or two words for what is particular to them, named in the criteria below. It holds words, never a sentence. A test already in that file that pins a sentence this task removes is changed or removed with it.
- **Back-end** — nothing else in a skill is reworded: a sentence that is still true stays as it is, and no file under `src/`, `plugin/agents/` or another skill's folder changes. The skills are written as if writing in the home is allowed; none says anything about permission settings.

## Acceptance criteria

- [ ] `(read)` `roadmap-sync` and `docs-adapt` each begin by finding the project folder from the session context or `msg where`, say to stop, repeat the refusal and write nothing when `msg where` refuses, and end with the part "Commit what you wrote", holding every rule of the commit, the unattended case included
- [ ] `(read)` `roadmap-sync` says `msg sync` and `msg sync --check` do what the two build targets did, and that the marker which retires a breakdown is written by hand after the item's branch was merged in the code repository, followed by `msg sync` and a commit in the home
- [ ] `(read)` `docs-adapt` says `msg add-repo` leaves a project with its rule docs, that the stack is read from the code repository and the rule docs are written in the project folder, and that an area is added by hand with a line under `areas:` and a new doc
- [ ] `(unit)` each of the two skills names `msg where` and `Project folder`, holds the heading "Commit what you wrote" and the words `never push`, and holds none of the gone commands and words; `roadmap-sync` holds neither `retire-breakdown` nor `acceptance-criteria-gate`

## References

- [Roadmap item](../../roadmap/14-make-the-planning-skills-work-in-a-home/README.md) — the full picture, with the change for every skill

## Implement with

No project skill covers this; work directly from this file.
