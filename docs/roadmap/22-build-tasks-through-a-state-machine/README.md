# 22 — Build tasks through a state machine

**Depends on:** 21 · **Status:** done · **Estimate:** 8 · **Merged:** 2026-12-29

## Context

`/msg:autopilot` let a model run the build: spawn an implementer, judge the verifier's answer, retry, tick the boxes, commit. A measured run spent 41% of its agent time on rounds that changed nothing: a task rejected for a sentence with no test, the checks run twice, a documentation task sent back three times. And a run that stopped could not say where it was.

This item puts the loop in code. `msg build` prints the one action that is due. A session does it and reports back. Code decides everything else: the order, the red check, the checks, whether a verdict rejects, the retries, the ticks and the commits.

## Technical Details

### Back-end

`msg build <NN>` keeps the build in the item's state file: the branch, each task's attempts and their outcome, the evidence of the red check, the commit.

The red check is how test first is held in code. When an implementer is done, code sets every changed file aside except the tests, runs the tests and expects them to fail, puts the change back and expects them to pass. Tests that pass without the change prove nothing, and the attempt fails.

The verifier reports straight to code, as JSON: one verdict per criterion with its evidence, and findings of four kinds only (a bug, a security problem, data loss, a broken rule the task cites). Code rejects for a criterion not met or a finding. Anything else the verifier would like changed is an extra: it cannot reject, and a clean-up at the end may remove it.

A task gets three attempts. A retry is told every earlier failure. The third runs one tier up. After that the build stops with the reasons, and `msg build` picks it up later from the same point, in any session.

The checks run once per attempt. A documentation task has no red check and is held to its criteria.

`project.yml` names the commands in a `build` block, which replaces `autopilot`.

### Front-end

None.

## Acceptance

- [x] `msg build` creates the item's branch from the target branch and refuses a dirty tree.
- [x] An attempt fails when nothing changed, when no test came with a behaviour criterion, and when the tests pass with the change set aside.
- [x] The red check restores the tree exactly, also when the test run fails.
- [x] A verdict that misses a criterion or names an unknown kind of finding is refused; a finding against a rule the task does not cite becomes an extra.
- [x] Code rejects only for a criterion not met or a finding, and accepts otherwise: it ticks the boxes and commits the code repository, then the home.
- [x] After three failed attempts the build stops, and `msg build --retry` gives the task three more.
- [x] Running `msg build` again at any point prints the same action.
- [x] A clean-up that adds more lines than it removes is refused and set aside.
- [x] A real session builds a real task with `/msg:build`: red check, verifier, both commits. Stopped in between, a new session finishes it.

## Blockers

None.
