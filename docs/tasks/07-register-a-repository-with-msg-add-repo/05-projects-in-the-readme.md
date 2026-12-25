# 05 — Describe projects in the README

**Roadmap:** [07](../../roadmap/07-register-a-repository-with-msg-add-repo/README.md) · **Scope:** back-end · **Depends on:** 04

**Tier:** light — a document, written from commands that exist

**Kind:** documentation — README.md

## Context

This project is a command-line tool called msg. Its main page tells a new reader what the tool is and which commands it has. The page already explains homes: git repositories of the developer's own that hold their planning documents, kept outside every code repository and tied to one git identity. It lists the commands that create a home, attach a remote copy to it, and list the homes on the machine.

Since then two commands were added, and the page does not mention them. The first registers a code repository in a home. It creates a folder for it there, called a project, and fills it with the starting set of planning documents. It works out from the repository's own code which rule documents the project needs, or asks when the repository is new. It remembers where the repository is on this machine, and it writes nothing into the repository. The second command prints the folder of the project that belongs to the place the developer is standing in, whether that is the code repository or the home.

A reader who has just created a home has no way to learn from the page what to do next. This slice adds that. It lists the two commands with the others, and it adds a short section that explains what a project is and how one comes to exist: what the registering command asks and what it decides by itself, what it creates and where, where it records the repository's place and why that record stays on one machine, and what it refuses. The refusal that matters most to a reader is the one about identity: a repository that commits with another email address than the home is not registered. The section also says how the second command finds a project.

The section is written from the commands as they are built. It describes what they do and how to use them, in the order a reader needs it. It does not list every error line or every edge of every option; the help text of the tool and the commands themselves do that.

It is its own slice because it changes a document only, and because it has to be written after the commands exist so that it describes what was really built.

## Technical details

- **Back-end** — `README.md`: "Commands" gains `msg add-repo <path>` with its options and `msg where [--root <dir>]`, each with a short paragraph like the commands already there.
- **Back-end** — `README.md` gains a section "Projects" after "Homes". It says what a project is and that it lives at `<home>/<name>`; that `msg add-repo <path>` is run inside a home; what it asks (the name, new or existing, and for a new repository the shape, auth and seeding) and what it infers for an existing one; what it creates; that the repository's path is recorded in the home's `.msg-local.json`, which git ignores; that it commits the project folder alone and writes nothing into the repository; that it refuses a repository whose git email is not the home's; and that `msg where` finds the project from inside the repository, a worktree of it, or the project folder.
- **Back-end** — the facts come from `src/usage.ts`, `src/commands/add-repo.ts`, `src/commands/where.ts`, `src/core/projects.ts` and `src/core/shapes.ts`. No other part of `README.md` is reworded.

## Acceptance criteria

- [x] `(read)` "Commands" in `README.md` lists `msg add-repo <path>` with `--name`, `--new`, `--existing`, `--shape`, `--auth`, `--no-auth`, `--seed`, `--no-seed` and `-y`, and `msg where [--root <dir>]`
- [x] `(read)` `README.md` has a "Projects" section that says what a project is, that it is a folder of a home, and that `msg add-repo <path>` is run inside the home
- [x] `(read)` the section says what `add-repo` asks, that an existing repository's shape and areas are inferred from its `package.json` files and paths, and what it creates
- [x] `(read)` the section names `.msg-local.json` as where the repository's path is recorded, says that nothing is written into the repository, and says that a repository whose git email differs from the home's is refused
- [x] `(read)` the section says that `msg where` prints the project's folder from inside the repository, a worktree of it, or the project folder in the home

## References

- [Roadmap item](../../roadmap/07-register-a-repository-with-msg-add-repo/README.md) — the full picture

## Implement with

No project skill covers this; work directly from this file.
