# 04 — api-contracts, sequence-diagrams and wireframes work in a home

**Roadmap:** [14](../../roadmap/14-make-the-planning-skills-work-in-a-home/README.md) · **Scope:** back-end · **Depends on:** 03

**Tier:** standard — three skills are rewritten, and one loses a fallback that wrote a file where none belongs

**Kind:** documentation — `plugin/skills/api-contracts/SKILL.md`, `plugin/skills/sequence-diagrams/SKILL.md`, `plugin/skills/wireframes/SKILL.md`

## Context

This project is a command-line tool called msg. It supports planning software work in documents, and most of that planning is done with an AI coding assistant, Claude Code. msg ships a plugin for the assistant, and much of the plugin is a set of skills: files of instructions the assistant follows when the developer asks for one job by name.

The skills were written when msg installed itself into each code repository. They tell the assistant to read a manifest called `project.yml` at the top of the repository and to keep the planning documents in the `docs` folder beside it. That is no longer where anything is. The planning documents live in a home, a git repository of the developer's own, with one folder for each code repository; such a folder is called a project, and the manifest is inside it. The code repository holds no msg file. A session of the assistant is told at its start which folder its project is, and the command `msg where` prints it when the session was not told.

This slice rewrites the three skills that write the artifacts of a roadmap item. A roadmap item is a folder: a main document and, beside it, a contract for each API endpoint the item adds, a diagram of each new request, and a wireframe of each screen. One skill writes each kind. They are usually invoked by the skill that plans the item, and a developer can also ask for one directly.

After this slice all three begin by finding the project folder and stop, writing nothing, when msg does not know the repository. They read the manifest, the roadmap item and the rule documents from the project folder, and they write their artifact into the item's folder there. What the first two read about the application itself, its routes and the API description it serves, still comes from the code repository the session works in. Each ends by committing what it wrote in the home, under the same rules as the other planning skills, and leaves the commit to its caller in an unattended run.

The contract skill changes in one more way. It used to have a fallback: with no manifest it wrote a contract file at the top of whatever repository it was in. That made sense when a project could lack msg. Now it would put a planning document into a code repository, which nothing in msg may do. The fallback is removed, and with no project the skill stops like the others. The skill also looks in two places that used to be one: the description the application serves is in the code repository, and the contracts other items already wrote are in the project folder.

A test holds the few words these rules depend on. An earlier slice wrote it; this one adds its three skills.

## Technical details

- **Back-end** — in each skill of this task, the "read `project.yml` first" passage becomes one that says, in these words or close to them: find the project folder first; the session context names it on its `Project folder:` line; when the context does not hold it, run `msg where`, which prints it; when `msg where` refuses, stop, repeat its error line and write nothing; `project.yml` and every planning path the skill names are inside the project folder; "the repository" means the code repository, where code, a `package.json` or a served API description is read. A project folder with no `project.yml` means stop and say so; no installer is named.
- **Back-end** — in each skill of this task, `msg sync` stands where `make roadmap-sync` stood and `msg sync --check` where `make roadmap-check` stood. None names `npx @lucas-gomide/msg-cli`, `msg init`, `add-area`, `migrate-roadmap`, `msg uninstall`, a `Makefile`, `scripts/roadmap-sync.mjs` or a vendored engine. Where a skill tells its reader to cite code, it says the path is written from the code repository's root; a link between two planning documents stays relative.
- **Back-end** — each skill of this task that writes documents gains a last part headed "Commit what you wrote" that says: end by committing, in the home, the documents this skill wrote; commit on the branch the home is on, never push, and never create a branch there; stage only the paths this skill wrote, the tables `msg sync` rewrote included, and never a file it did not write, so other changes in the home stay as they are; write the message as `<type>: summary`; set no name, email or author, because the home's own git settings carry the identity; when the commit fails, print git's message and leave the files; when the caller said the run is unattended, do not commit, the caller does. Each of the three commits its own artifact also when `roadmap-plan-item` invoked it, unless it was told the run is unattended.
- **Back-end** — `api-contracts` loses its standalone fallback: with no project it stops, as above, and writes no `openapi.json` at a repository's root; with a project but no folder for the item it stops too. The fallback is named in three places, "Locate context", step 1 of the flow and the end of "Format", and goes from all three. It writes `docs/roadmap/NN-slug/openapi.json` in the project folder.
- **Back-end** — `api-contracts` looks for the OpenAPI description the application serves in the code repository, and for the contracts of other roadmap items in the project folder. Its one `find` over the current folder becomes one search in each place, and the served description still comes first.
- **Back-end** — `sequence-diagrams` reads the item's `README.md` and `openapi.json` from the project folder and the served description and routes from the code repository. `wireframes` reads the item's `README.md` from the project folder. Both write in the item's folder there, and both still stop when the item lacks the section they draw from.
- **Back-end** — the block for the skills in a home in `test/unit/skills.test.ts`, which an earlier task wrote, gains this task's skills in its lists, and one or two words for what is particular to them, named in the criteria below. It holds words, never a sentence. A test already in that file that pins a sentence this task removes is changed or removed with it.
- **Back-end** — nothing else in a skill is reworded: a sentence that is still true stays as it is, and no file under `src/`, `plugin/agents/` or another skill's folder changes. The skills are written as if writing in the home is allowed; none says anything about permission settings.

## Acceptance criteria

- [x] `(read)` `api-contracts`, `sequence-diagrams` and `wireframes` each begin by finding the project folder from the session context or `msg where`, say to stop, repeat the refusal and write nothing when `msg where` refuses, and end with the part "Commit what you wrote", holding every rule of the commit, the unattended case included
- [x] `(read)` `api-contracts` has no fallback that writes `openapi.json` at a repository's root, and says where it looks for the served description and for other items' contracts
- [x] `(read)` each of the three says its artifact is written in the item's folder in the project folder, and `sequence-diagrams` says the application's routes are read from the code repository
- [x] `(unit)` each of the three skills names `msg where` and `Project folder`, holds the heading "Commit what you wrote" and the words `never push`, and holds none of the gone commands and words; `api-contracts` holds no `standalone`, in whatever case

## References

- [Roadmap item](../../roadmap/14-make-the-planning-skills-work-in-a-home/README.md) — the full picture, with the change for every skill

## Implement with

No project skill covers this; work directly from this file.
