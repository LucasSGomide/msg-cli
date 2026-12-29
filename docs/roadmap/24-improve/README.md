# 24 — Improve a project's documents

**Depends on:** 23 · **Status:** done · **Estimate:** 3 · **Merged:** 2026-12-29

## Context

Standards docs rot. A rule gets said twice, then the two copies drift apart. A rule outlives the code it was about. Nothing in msg looked for this, and a project that started on the old rule docs had no way to reach the four.

`/msg:improve` is started by the person, never by a model. It reads the project's documents and the code, and leaves the documents shorter and truer. What changes no meaning it fixes itself. What changes meaning it asks about, one finding at a time. Where a document and the code disagree it shows both and lets the person decide. It never changes code.

## Technical Details

### Back-end

`msg check` learns the standards: rule ids are unique, every cited id is defined, and a doc that grew past its size gets a note.

A run keeps its findings in `docs/improve.md`, one checkbox each, so a stopped run goes on from the first open finding. `msg improve done` closes the run once every finding is settled or left with a reason, and commits it in the home. With nobody to answer, what a person must choose stays open, and so does the run.

For a project whose manifest still has `areas`, the skill writes the four docs from the old ones and replaces the block. This takes the place of `/msg:docs-adapt`, which is deleted: a new project adapts its docs by editing them, as the README says.

### Front-end

None.

## Acceptance

- [x] `msg check` fails on a rule id defined twice and on a cited id that no doc defines, and notes a doc over its size.
- [x] `msg improve start` opens a run and refuses a second; `msg improve done` refuses while a finding is open.
- [x] `msg status` shows an open improve run.
- [x] A real session, on a project with a planted duplicate rule, two rules that disagree and a rule the code breaks, settles the duplicate itself and leaves the rest for the person.
- [x] A real session moves a project from the old rule docs to the four, and every rule gets an id.

## Blockers

None.
