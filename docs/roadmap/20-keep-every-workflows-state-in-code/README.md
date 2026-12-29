# 20 — Keep every workflow's state in code

**Depends on:** 19 · **Status:** done · **Estimate:** 8 · **Merged:** 2026-12-29

## Context

Until now a skill decided what came next. It read the docs, guessed where the work stood, and went on. A session that stopped half way left nothing behind that said where it was, so the next session guessed again, and sometimes repeated a step or skipped one.

This item moves that knowledge into code. A feature goes through fixed steps: idea, design, validate, item, tasks, review, build. Each roadmap item has a small state file that only `msg` writes. `msg next` says which step is due. `msg done` checks the step's result and records it. A skill does the one thing that is due and reports back.

It also changes what a roadmap item and a task look like. An item is one document that grows step by step: the problem, the user needs and requirements with ids, the design, the rules it follows, the work. A task has three sections: context, acceptance criteria, references. Tasks are never deleted: they are the history of what was built.

## Technical Details

### Back-end

`docs/roadmap/NN-slug/state.json` records each step with the time it was recorded. `src/core/workflow.ts` is the one place that decides what is due, from that file and the files around it.

Each step has a gate in `src/core/gates.ts`. The idea gate checks that every requirement names a user need. The design gate refuses a page that holds a script or loads an outside file. The validate step stamps the design's hash, so a design changed later is due for validation again. The item gate checks that every rule id the item cites is defined in the standards docs. The tasks gate checks each task's shape and that every requirement is proved by a criterion.

`msg item new` and `msg task new` hand out numbers and write the skeletons. `msg done` commits the planning docs in the home, under the home's identity.

The engine gets a status `planning` and loses retirement: a task folder stays for good. The roadmap table shows each item's kind in place of an estimate.

The branch guard no longer keeps a flag for each session. It refuses a code edit only while the repository is on its target branch. So a new session on a feature branch that already exists can edit, which the old guard refused.

An opinionated `msg new` opens item 01, "Build the working repository", written through its Work section and waiting for its tasks.

### Front-end

None.

## Acceptance

- [x] `msg item new` opens an item with the next free number, its skeleton and its state, and commits it in the home.
- [x] `msg next` names the step that is due for every state an item can be in, with and without a web app, and when a validated design changed.
- [x] `msg done` refuses a step out of order, lists every problem its gate finds, and on success records the step and commits the home.
- [x] `msg task new` writes a task with three sections, and the tasks gate refuses a requirement no criterion proves.
- [x] `msg status` and the session context list each open item with its step and the command that continues it.
- [x] The engine keeps a `planning` item out of the ready queue and never asks for a task folder to be retired.
- [x] The branch guard refuses a code edit on the target branch and allows it on any other, in a session that did not create the branch.
- [x] An opinionated `msg new` seeds item 01, and that item passes the item gate for every combination of answers.
- [x] A real session is told the open item and its step, and drives one step with `msg done`.

## Blockers

None.
