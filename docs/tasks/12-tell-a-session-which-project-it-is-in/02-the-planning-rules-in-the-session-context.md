# 02 — The planning rules, rewritten, end the context

**Roadmap:** [12](../../roadmap/12-tell-a-session-which-project-it-is-in/README.md) · **Scope:** back-end · **Depends on:** 01

**Tier:** standard — a text to rewrite against nine decided rules, read by the command and held under a size limit

## Context

This project is a command-line tool called msg. It supports a way of planning software work in documents, and the work is carried out by an AI coding assistant in a session a developer starts inside a code repository. The assistant follows the rules it has been told, so the rules of the workflow have to be told to it in every session.

They used to be a block of text that an installer wrote into a file at the top of the code repository, which the assistant reads when it starts there. The block is still in this project, as a template, but nothing writes it anywhere any more, and most of what it says is no longer true. It says the planning documents are at the top of the code repository; they are now in a home, a separate git repository of the developer's own, in one folder for each code repository, called a project. It names two targets of a `Makefile` that no home has. It describes a guard that stopped a merge when a task was half accepted, and a second one that marked a finished item; both are being removed, because a merge in the code repository no longer carries any planning document.

The slice before this one built a command, `msg context`, that prints where the project's documents are. This slice gives the command its second half: the rules. The template is moved to a new name that says what it now is, and rewritten to say what is true. The planning documents are in the project folder. Requirements are recorded before a roadmap item is opened. A number is never reused. Only the program that computes the tables writes them. Planning documents are committed in the home. A branch is created in the code repository before the first edit of code. A task is accepted by ticking every box and writing its part of a script of steps to run by hand. Nothing stops a merge any more; a command lists what was left half accepted. A finished item's breakdown is put away only after its branch was merged, on a dated line a person writes.

The command appends this text unless it is asked for the short form. The whole output must stay under ten thousand characters, because that is the most the assistant's program lets a hook add to a session, and a later slice hands the text over that way. A test holds it there for a project with every kind of rule document.

## Technical details

- **Back-end** — `templates/project/claude-block.md` is moved with `git mv` to `templates/project/session-context.md` and rewritten. It has no `{{areas}}` placeholder and no `msg-roadmap:start` or `msg-roadmap:end` marker.
- **Back-end** — it says, each as a short part: the project folder holds `project.yml`, the manifest, and the planning folders, and the repository's root holds none of them; requirements are recorded with `/msg:pre-roadmap` before `/msg:roadmap-plan-item` opens an item; numbers are permanent and never reused; only the engine writes tables, with `msg sync` after a box is ticked, a status changes or a document is added; planning documents are committed in the home, not in the code repository.
- **Back-end** — and: a branch is created in the code repository before the first code edit, named with the roadmap item's number; accepting a task is ticking every box under its acceptance criteria and writing its section of `docs/tasks/<item>/test-script.md`, and a ticked box is never unticked, rewritten or deleted; nothing gates a merge, and `msg status` lists what was left half accepted; a breakdown is retired after its branch shipped, on a `**Merged:** <date>` or `**Landed:** <date>` line written by hand on the roadmap item's header, then `msg sync` and `/msg:roadmap-sync`.
- **Back-end** — it names no `make` target, no `CLAUDE.md`, no `.claude/` path, no installer and no hook by file name, and writes every skill as `/msg:<name>`.
- **Back-end** — `src/commands/context.ts` reads the file at run time with `readProjectTemplate` of `src/core/templates.ts` and prints it after the commands, unless `--short` is given.
- **Back-end** — `src/usage.ts` and the README's "Commands" say that `msg context` ends with the planning rules and that `--short` leaves them out. The two README sentences that say `templates/` holds what `msg add-repo` writes and the engine (the opening and "Development") also name the text `msg context` prints.
- **Back-end** — the tests that read `claude-block.md` (`test/unit/docs.test.ts`, `test/unit/description.test.ts`, `test/integration/pack.test.ts`) read `session-context.md`, or are deleted where what they pinned is gone. A test of the text checks the words a rule depends on, never one test for each sentence.

## Acceptance criteria

- [ ] `(integration)` `msg context` ends with the planning rules, after the commands, and `msg context --short` prints the same text without them
- [ ] `(integration)` for a project created with every area, the whole output of `msg context` is under 10,000 characters
- [ ] `(unit)` the planning rules name `msg sync`, `msg status`, `/msg:pre-roadmap`, `/msg:roadmap-plan-item`, `**Merged:**` and `**Landed:**`, and hold no `make roadmap-`, no `CLAUDE.md`, no `.claude/`, no `{{` and no `msg-roadmap:` marker
- [ ] `(integration)` the packed tarball lists `templates/project/session-context.md` and no `claude-block.md`
- [ ] `(read)` the text says each of the nine rules of the Technical details, and names no installer, no gate that stops a merge and no hook that stamps a marker
- [ ] `(read)` `templates/project/claude-block.md` is gone, and no second copy of its text is left in `templates/`
- [ ] `(read)` the usage text and the README say that `msg context` ends with the planning rules and that `--short` leaves them out

## References

- [Roadmap item](../../roadmap/12-tell-a-session-which-project-it-is-in/README.md) — the full picture; its Technical References record that a hook's added context is capped at 10,000 characters

## Implement with

No project skill covers this; work directly from this file.
