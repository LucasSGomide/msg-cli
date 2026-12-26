# 05 — The prompt skills and commit say where they write

**Roadmap:** [14](../../roadmap/14-make-the-planning-skills-work-in-a-home/README.md) · **Scope:** back-end · **Depends on:** 04

**Tier:** standard — five skills and one README paragraph; two skills get a case with no project that the others do not have

**Kind:** documentation — `plugin/skills/write-prompt/SKILL.md`, `plugin/skills/write-prompt-slides/SKILL.md`, `plugin/skills/brainstorm/SKILL.md`, `plugin/skills/grill-me/SKILL.md`, `plugin/skills/commit/SKILL.md`, `README.md`

## Context

This project is a command-line tool called msg. It supports planning software work in documents, and most of that planning is done with an AI coding assistant, Claude Code. msg ships a plugin for the assistant, and much of the plugin is a set of skills: files of instructions the assistant follows when the developer asks for one job by name.

The skills were written when msg installed itself into each code repository. They tell the assistant to read a manifest called `project.yml` at the top of the repository and to keep the planning documents in the `docs` folder beside it. That is no longer where anything is. The planning documents live in a home, a git repository of the developer's own, with one folder for each code repository; such a folder is called a project, and the manifest is inside it. The code repository holds no msg file. A session of the assistant is told at its start which folder its project is, and the command `msg where` prints it when the session was not told.

This slice finishes the skills that are not part of the planning chain. Two of them write a prompt file: a structured request for a later session of the assistant, numbered and kept with the planning documents. One of the two is for a slide deck. Two others, one that explores an idea and one that questions a plan, write nothing. The last commits the developer's uncommitted changes as a tidy set of commits.

The two prompt skills used to write into a `docs/prompts` folder at the top of the repository. After this slice they write into that folder of the project, in the home, and number the new file from the files there. They end by committing the file in the home, under the same rules as the planning skills. Unlike those skills they are useful anywhere, so they do not stop when msg does not know the repository: they give the prompt in the conversation, write no file, and say that `msg add-repo` registers a repository.

The two interview skills work anywhere and write nothing, so they change only if they still name another skill wrongly. The commit skill gains one statement: it commits the code repository only. Planning documents are committed in the home by the skill that wrote them, so the developer is not surprised when the commit skill does not pick them up.

The README gains a short paragraph that says the same for a reader: the planning skills find the project folder, read and write there, and commit in the home, never in the code repository.

A test holds the few words these rules depend on. An earlier slice wrote it; this one adds its skills.

## Technical details

- **Back-end** — `write-prompt` and `write-prompt-slides` take the project folder from the session context, or from `msg where` when the context does not hold it, and write into `docs/prompts/` of that folder, numbering from the files there. When `msg where` refuses, they give the prompt in the conversation, write no file, and say `msg add-repo <path>` registers the repository; their sentence against pasting the contents into the chat then holds only when a file was written.
- **Back-end** — `write-prompt` and `write-prompt-slides` each gains a last part headed "Commit what you wrote" that says: end by committing, in the home, the documents this skill wrote; commit on the branch the home is on, never push, and never create a branch there; stage only the paths this skill wrote, the tables `msg sync` rewrote included, and never a file it did not write, so other changes in the home stay as they are; write the message as `<type>: summary`; set no name, email or author, because the home's own git settings carry the identity; when the commit fails, print git's message and leave the files; when the caller said the run is unattended, do not commit, the caller does.
- **Back-end** — `brainstorm` and `grill-me` are read for a wrong skill name or a gone command, corrected where one is found, and otherwise left as they are.
- **Back-end** — `commit` says it commits the code repository only, and that planning documents are committed in the home by the skill that wrote them. Its mention of a repository's own `CLAUDE.md` as a place a version-control convention may be stated stays, as does the same mention in the two prompt skills.
- **Back-end** — none of the five skills names `npx @lucas-gomide/msg-cli`, `make roadmap-sync`, `make roadmap-check`, `msg init`, `add-area`, `migrate-roadmap`, `msg uninstall`, a `Makefile`, `scripts/roadmap-sync.mjs` or a vendored engine.
- **Back-end** — `README.md`, in the part "The workflow", gains a short paragraph: the planning skills find the project folder, read and write the planning documents there, and commit what they wrote in the home, never in the code repository.
- **Back-end** — the block for the skills in a home in `test/unit/skills.test.ts`, which an earlier task wrote, gains this task's skills in its lists, and one or two words for what is particular to them, named in the criteria below. It holds words, never a sentence. A test already in that file that pins a sentence this task removes is changed or removed with it.
- **Back-end** — nothing else in a skill is reworded: a sentence that is still true stays as it is, and no file under `src/`, `plugin/agents/` or another skill's folder changes. The skills are written as if writing in the home is allowed; none says anything about permission settings.

## Acceptance criteria

- [ ] `(read)` `write-prompt` and `write-prompt-slides` say the file is written into `docs/prompts/` of the project folder, and that with no current project the prompt is given in the conversation, no file is written, and `msg add-repo <path>` registers the repository
- [ ] `(read)` both end with the part "Commit what you wrote", holding every rule of the commit, the unattended case included
- [ ] `(read)` `commit` says it commits the code repository only and that planning documents are committed in the home by the skill that wrote them
- [ ] `(read)` the README's part "The workflow" says the planning skills find the project folder, read and write the planning documents there, and commit them in the home, never in the code repository
- [ ] `(unit)` `write-prompt` and `write-prompt-slides` name `msg where` and `msg add-repo` and hold the heading "Commit what you wrote" and the words `never push`; `commit` holds `code repository`; none of the five skills holds one of the gone commands and words

## References

- [Roadmap item](../../roadmap/14-make-the-planning-skills-work-in-a-home/README.md) — the full picture, with the change for every skill

## Implement with

No project skill covers this; work directly from this file.
