# 04 — Ask whether a repository is new or existing

**Roadmap:** [07](../../roadmap/07-register-a-repository-with-msg-add-repo/README.md) · **Scope:** back-end · **Depends on:** 03

**Tier:** standard — flags and questions added to a command that exists, with every rule written out

## Context

This project is a command-line tool called msg. It keeps the planning documents of a code repository in a folder of their own, called a project, inside a home, which is a git repository of the developer's own. One command registers a code repository: it creates the project folder and fills it with a starting set of documents, among them one rule document for each area of the code. So far that command treats every repository as one that already has code. It reads the repository to work out which areas it has, and it leaves the rule documents empty.

That is wrong for a repository that was just created. There is no code to read, so the tool would decide the project is only documents, and the developer would get no rule documents for the server or the front end they are about to build. An empty rule document is also the wrong start for new code: the tool ships with defaults that a new project can adopt.

This slice adds the one question the command asks: is this repository new or existing? The developer can answer it in advance with an option. Without an answer, the tool takes a sensible default: a repository that has at least one commit is existing, and one with none is new.

For an existing repository nothing changes. The tool works the areas out by itself and asks nothing more.

For a new repository the tool asks three things. It asks what kind of project it is: a server, a web front end, both, or documents only. It offers what it found in the repository as the default, which for an empty repository is documents only. Where the kind of project can have sign-in, it asks whether this one does, and the default is yes. And it asks whether the rule documents should start from the defaults that ship with the tool, where the default is no. Each of the three can be answered in advance with an option. Without a terminal, or when the developer said to ask nothing, the defaults are taken.

The options that describe a new project make no sense for an existing one, where the tool reads the answers from the code. Giving them there is treated as a mistake in the command line and not silently ignored, so that a developer who asks for one shape never quietly gets another. Options that contradict each other are a mistake in the same way.

It is its own slice because the command is complete and useful for existing repositories without it.

## Technical details

- **Back-end** — `src/cli.ts` gains the options `new`, `existing`, `shape`, `auth`, `no-auth`, `seed` and `no-seed`, passed to `src/commands/add-repo.ts`. The command line is checked first: `--new` with `--existing`, `--auth` with `--no-auth`, `--seed` with `--no-seed`, and a `--shape` that `isShape` of `src/core/shapes.ts` does not know are wrong arguments.
- **Back-end** — new or existing is `--new` or `--existing`. Without either the default is existing when `git rev-parse --verify HEAD` succeeds in the repository, else new; on a terminal and without `-y` it is asked with that default selected, by a new question in `src/prompts.ts`. It is settled after the name, and before the check of the home's `.msg-local.json`, which stays the last one before anything is written.
- **Back-end** — existing: as the command does now. Any of `--shape`, `--auth`, `--no-auth`, `--seed` and `--no-seed` is then a wrong argument.
- **Back-end** — new: the shape is `--shape`, else asked with `askShape` and the shape `inferProject` found selected, else that shape. Where `supportsAuth(shape)` holds, auth is `--auth` or `--no-auth`, else asked with `askAuth`, else included; `--auth` or `--no-auth` with a shape that has no auth is a wrong argument. Seeding is `--seed` or `--no-seed`, else asked with `askSeed`, else not seeded. A question is asked only on a terminal and without `-y`.
- **Back-end** — the output of a new repository has `shape <shape>` without ` (inferred)`, no `sign`, `signs` or `skipped` line, and `rule docs seeded with the defaults` when they were seeded.
- **Back-end** — the wrong-argument lines, exit `2`, with nothing created: `error: --new and --existing contradict each other`, and the same line for the other two pairs; `error: unknown shape '<value>'. Known: api, web, both, docs-only`; `error: --shape, --auth and --seed describe a new project — pass --new, or leave them out`; `error: --auth and --no-auth mean nothing for the shape <shape>`.
- **Back-end** — `src/usage.ts` gains `--new`, `--existing`, `--shape <api|web|both|docs-only>`, `--auth`, `--no-auth`, `--seed` and `--no-seed` in the option block of `add-repo`. Tests use temporary `HOME`, `MSG_HOMES` and `GIT_CONFIG_GLOBAL` as the other tests of the command do.

## Acceptance criteria

- [x] `(integration)` with `-y`, a repository with no commit is registered as new, with `shape docs-only` and no `(inferred)`, `sign` or `signs` line, and a repository with a commit is registered as existing
- [x] `(integration)` `--new --shape api --no-auth --seed -y` creates the areas of `api` without auth, writes each rule doc with the content of its file under `templates/docs/`, and prints `rule docs seeded with the defaults`
- [x] `(integration)` `--new --shape web -y` includes auth and leaves the rule docs empty
- [x] `(integration)` `--new -y` without `--shape`, on a repository that declares a server framework, takes the shape `api` found there, prints `shape api` without `(inferred)`, and prints no `sign`, `signs` or `skipped` line
- [x] `(integration)` `--existing` on a repository with no commit infers the shape and prints `(inferred)`; `--existing` with `--shape`, with `--auth`, with `--no-auth`, with `--seed` and with `--no-seed` each return `2` with the line that names `--new`, and create nothing; so does a repository with a commit, `-y` and `--shape`
- [x] `(integration)` `--new --existing`, `--auth --no-auth`, `--seed --no-seed`, an unknown `--shape`, and `--new --shape docs-only --auth` each return `2` with their line and create nothing
- [x] `(unit)` on a terminal and without `-y`, new or existing is asked with the default that the repository's commits give; for a new repository the shape is asked with the inferred shape selected, auth is asked only where the shape has it, and seeding is asked; a flag answers its question in advance
- [x] `(unit)` on a terminal, an existing repository is asked nothing about shape, auth or seeding
- [x] `(read)` the usage text lists `--new`, `--existing`, `--shape`, `--auth`, `--no-auth`, `--seed` and `--no-seed` for `add-repo`

## References

- [Roadmap item](../../roadmap/07-register-a-repository-with-msg-add-repo/README.md) — the full picture

## Implement with

No project skill covers this; work directly from this file.
