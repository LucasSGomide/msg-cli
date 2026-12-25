# 03 — Describe msg status in the README

**Roadmap:** [09](../../roadmap/09-list-what-is-half-done-with-msg-status/README.md) · **Scope:** back-end · **Depends on:** 02

**Tier:** light — a document, written from a command that exists

**Kind:** documentation — README.md

## Context

This project is a command-line tool called msg. It supports planning software work in documents, and it keeps those documents in a home: a git repository of the developer's own, outside every code repository, with one folder, called a project, for each code repository the developer plans.

The main page of the project, its README, is where a developer learns which commands the tool has and what each one does. It has a list of commands near the top and a part about projects further down, which explains how the tool finds the project a developer is working in.

The tool has gained a command that lists what is half done. In a project, work is broken into tasks, and each task ends in a list of checkboxes that are ticked when the task is accepted. The command lists the tasks in which some boxes are ticked and some are not, with the count, and the scripts of hand-run steps that still have an open step. A task with no box ticked is left out. The command has a second mode that does the same for every project of every home on the machine, each under a heading made of the home's name and the project's name. It always ends successfully, because it informs and does not block.

Nothing in the README mentions this command yet. A developer who used to rely on a guard that stopped a merge when a task was half accepted now has no such guard, since the documents no longer travel with the code. This command is what replaces the guard's warning, and the README is the only place they will hear of it.

This slice adds the command to the README: one line in the list of commands, and a short text in the part about projects that says what it lists, what it leaves out, what the second mode does, and that it never fails on what it finds. It changes no other text that is still true, and it adds no new document.

It is its own slice, and the last, because it describes the command as the two slices before it built it.

## Technical details

- **Back-end** — `README.md`, "Commands": add `msg status [--all] [--root <dir>]` to the block of commands, with a short line or paragraph in the manner of the commands beside it.
- **Back-end** — `README.md`, "Projects": after the text on `msg sync` and `msg check`, add a short text that says `msg status` lists, for the current project, each task file whose acceptance boxes are partly ticked with its count, and each `test-script.md` with open steps; that a task with no box ticked is not listed; that `--all` does it for every project of every home under a `home/project` heading; and that it always exits `0`.
- **Back-end** — write each sentence from `src/commands/status.ts` and `src/usage.ts` as they are. Change no sentence of the README that is still true.

## Acceptance criteria

- [x] `(read)` "Commands" in `README.md` lists `msg status [--all] [--root <dir>]`
- [x] `(read)` `README.md` says that `msg status` lists the task files whose acceptance boxes are partly ticked, with the count, and each `test-script.md` with an open step, and that a task with no box ticked is not listed
- [x] `(read)` `README.md` says that `--all` covers every project of every home, each under a `home/project` heading
- [x] `(read)` `README.md` says that `msg status` exits `0` whatever it lists

## References

- [Roadmap item](../../roadmap/09-list-what-is-half-done-with-msg-status/README.md) — the full picture

## Implement with

No project skill covers this; work directly from this file.
