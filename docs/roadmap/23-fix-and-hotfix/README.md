# 23 — Fix and hotfix

**Depends on:** 22 · **Status:** done · **Estimate:** 5 · **Merged:** 2026-12-29

## Context

Two things happen after a build that msg had no answer for. The person tries the feature and something is wrong. Or something already shipped is broken and cannot wait for a roadmap item.

A fix repairs what was just built. It runs on the feature's own branch: no new branch, no new item. It looks at the problem first, says what it would change, then does it. The fix is one more task of the item it repairs.

A hotfix repairs what shipped. It starts a `hotfix/` branch from the target branch and always adds or updates a test, so the problem cannot come back unseen. It ends with a question to the person: merge it now, open a pull request, or leave the branch.

Both stay as history: a fix as a task file, a hotfix as a roadmap item.

## Technical Details

### Back-end

`msg fix new <NN>` adds a task of kind `fix` to the item, and `msg fix ready` checks it and reopens the build. The same build machine runs it, so the red check is the proof that the new test fails without the fix and passes with it.

`msg hotfix new` opens an item of kind `hotfix` with one task, and `msg hotfix ready` starts its branch. A hotfix has two steps, the problem and the build. It refuses a project that has no test command, because a hotfix never skips its test.

An item is shipped when the target branch holds every commit of its build, found by its hash or by the `Task:` line of its message. msg works that out when it runs, so nothing has to be stamped by hand and no hook has to see the merge. `msg ship <NN>` records it, and `--anyway` does for a squash merge that left no trace. `msg ship <NN> --merge` merges a hotfix, and never pushes.

An item that depends on another starts its build only once that one has shipped: its branch starts from the target branch, which does not hold the other's work before. The sample project of item 25 showed the gap.

### Front-end

None.

## Acceptance

- [x] `msg fix new` refuses an item that was never built and one whose branch is gone, and otherwise adds a fix task and reopens the build.
- [x] A fix builds on the existing branch, and its red check fails without the fix.
- [x] `msg hotfix new` refuses a project with no test command and a dirty tree; its build starts `hotfix/NN-slug` from the target branch.
- [x] A hotfix whose change comes with no failing test is not accepted.
- [x] An item whose branch was merged into the target branch is shipped and no longer open; an unmerged one is not.
- [x] `msg ship --merge` merges a hotfix into the target branch and never pushes. When the merge conflicts, nothing is changed.
- [x] `msg build` refuses an item that depends on one that has not shipped, and `msg next` and `msg status` say what it waits for.
- [x] A real session repairs a planted bug with `/msg:fix`, and another with `/msg:hotfix`.

## Blockers

None.
