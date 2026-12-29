# 25 — Describe the flow and prove it on a sample project

**Depends on:** 24 · **Status:** done · **Estimate:** 5 · **Merged:** 2026-12-29

## Context

The README still described msg as a planning tool with eighteen skills. After items 18 to 24 it is a development harness, and a person meets it in a different order: install, create a home, start a project, read the standards, take a feature from idea to build, fix what is wrong, improve the docs.

This item rewrites the README in that order. It also runs the whole flow once on a sample project, in real sessions, to see what works.

## Technical Details

### Back-end

`proofs/sample.sh` creates a home and an opinionated project in a temporary folder, builds the working repository of its first item, takes one small idea through idea, design, item and tasks, and builds it. It then checks a fresh clone by itself, with no model. Nothing is deployed.

The run found four faults, and this item repairs three of them:

- The proof that a test failed often quoted a heading in place of the reason.
- The first item of an opinionated project built only one of the two scripts the stack doc names.
- The reviewer of a breakdown let six criteria about a script be only read, so no test of them was seen to fail.

The fourth, an item built before the one it depends on, is part of item 23.

### Front-end

None.

## Acceptance

- [x] The README follows the order a person meets msg, and says how an existing project and home move to this version.
- [x] `proofs/sample.sh` takes a new opinionated project to a repository whose checks pass in a fresh clone, and one idea to its first accepted task.
- [x] The sample run is recorded step by step in the run log of prompt 45, with what worked and what did not.
- [x] The proof that a test failed quotes the line that gives the reason.
- [x] The reviewer turns a criterion that is only read into one a test proves, where a small test can.
- [x] `npm run typecheck`, `npm run format:check`, `npm run build` and `npm test` pass.

## Blockers

None.
