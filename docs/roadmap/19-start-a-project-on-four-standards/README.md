# 19 — Start a project on four standards docs

**Depends on:** 18 · **Status:** done · **Estimate:** 5 · **Merged:** 2026-12-29

## Context

A project started with msg got up to eight rule docs: architecture and stack for the API, the same two for the web app, plus design, naming, sign-in and one more for whatever else. Nobody reads eight docs before a change, and the same rule ended up in two of them. And `msg add-repo` did two different jobs under one name: it registered a repository that exists, and it described a project that does not exist yet.

This item gives a project four standards docs — naming, architecture, stack, design — each covering the whole project, and two commands for the two ways a project starts.

`msg link <path>` registers a repository that exists. `msg new <path>` starts a project: it creates the folder and the git repository when they are missing, asks how to start (opinionated or empty), what the project is (API, web app or both), whether it has sign-in, and which database. An opinionated start writes the four docs filled in for those answers. An empty start writes four stubs. Either way msg writes standards, never code.

## Technical Details

### Back-end

The four templates live in `templates/standards/`. One file holds every variant of a doc, in blocks: `<!-- when: api auth -->` to `<!-- end -->`. `src/core/standards.ts` keeps the blocks whose flags hold for the answers, and fills the placeholders `{{app}}`, `{{region}}`, `{{stages}}` and `{{stage_list}}`. So there is one file per doc, not one per combination.

A rule is one list item with an id: `N-3`, `A-12`, `S-4`, `D-7`. The numbers are fixed in the template and never reused. A project that leaves a variant out has gaps in its numbers, and a rule keeps its id for good.

`project.yml` gains three things: `target` (the branch work lands on), `standards` (the four docs), and `project` (how it started and what it is). The old `areas` block is no longer written. Every reader still accepts it, so a project on the old docs keeps working.

`msg add-repo` is removed. `msg link` also attaches a repository to a project folder that came with a cloned home, which nothing could do before.

Tests that only pinned the wording of a skill, an agent, a template or the README are deleted. They broke on every edit and proved nothing about behaviour.

### Front-end

None.

## Acceptance

- [x] For every combination of answers `msg new` allows, the four docs render with no block marker and no placeholder left, rule ids unique across the four, every cited id defined, and no doc over 230 lines.
- [x] `msg new` creates a missing folder and repository, makes the first commit under the home's identity, and refuses a repository that has commits and a folder that is not empty.
- [x] An opinionated start writes the rendered docs and the `project` block; an empty start writes four stubs.
- [x] `msg link` registers a repository, finds its target branch, refuses one with no commit, and attaches a repository to a project folder that has no path on this machine.
- [x] `msg check` and `msg context` name the four standards docs, and still read a manifest that has `areas`.
- [x] A real session started in a project that `msg new` made is told its four standards docs and its target branch.

## Blockers

- The DynamoDB variant is written from documentation. No project has been built on it.
