# 04 — Catch duplication, stale docs and redundant tests

**Depends on:** — · **Status:** done · **Estimate:** 8 · **Merged:** 2026-12-23

## Context

This project is a command-line tool called msg. It installs skills into other projects. A skill is a set of written instructions that an assistant such as Claude Code or Codex follows. Two of these skills review code. One reviews a single change. The other reviews a stack, which is a chain of pull requests where each one is built on the one below.

Both work the same way. A small program prepares a copy of the code and hands out the work to fresh assistants, one after the other. The first, the scout, lists what has to be read. The second, the reviewer, looks for problems. The third, the validator, tries to prove each problem wrong. Only what survives is posted on the pull request. The reviewer and the validator each follow a written brief, and the program checks that their reports have the right form.

Today the reviewer may report two groups of findings. One holds what must be fixed, such as a bug. The other holds what can be removed. The brief tells it to stay silent about everything else. That keeps reviews short, but it also hides useful things. On a real stack, our review posted one finding. A colleague's review of the same code posted eighteen, and the author accepted fifteen of them. Most of the fifteen were of a sort that our brief does not allow.

They fell into a few kinds. The change had copied its own code several times: three classes that differed only in their names, and one small function pasted into four files. Some tests proved what other tests already proved. A list of terms no longer matched the code, and two descriptions of pull requests claimed something the code did not do. This item makes our review find these too.

It does so with a third group, for things that should be fixed although nothing breaks. The group is narrow on purpose. It holds copied code, and written text that the change made false. Matters of taste, such as a better name, stay out of the review as before. Redundant tests, and small layers that only pass a call on, join the group of things to remove. Where a finding makes the code shorter, it says by how many lines, because that tells the author at a glance what the fix is worth.

The colleague's review also made mistakes, and those mark where ours must stop. It warned about a case that cannot happen. It called a test repetitive although each of its rows checked a different connection in the code. It objected to a habit that every similar part of the project shares. The brief will name each of these limits, so that the reviewer does not repeat the mistakes.

Two of the accepted findings also worked against each other. One asked to delete a test, and the other added code that only this test covered. Nobody noticed until the author did the work. The validator sees all the findings at once, so it will compare them. When one fix would spoil another, it says so in both places and corrects the instruction that would do the harm.

The proof under each comment becomes shorter as well. One or two sentences are enough to say what was tried and what the tests did. The longer trace is kept in the record of the run, where it can be looked up, but it is not posted.

What stays the same matters too. The number of assistants, the models they run on and the shape of a comment do not change. The main page of the project will describe the new group, so that a person who receives such a comment knows what it means.

## Technical Details

### Back-end

The two skills share `reviewer-brief.md`, `validator-brief.md`, `scout-brief.md` and `review.mjs` in `templates/skills/msg-code-review/`. The stack skill adds `stack-brief.md` in `templates/skills/msg-stack-review/`. Every change is made there, never in the installed copies under `.claude/`.

**Groups and kinds.** `parseReview` in `review.mjs` accepts the groups `must-fix`, `should-fix` and `remove`, and `parseAnswers` accepts those and `optional`. `KINDS` gains `duplication`, `docs-accuracy`, `type-safety` and `edge-case`. A report is refused when a `should-fix` finding has a kind other than `duplication` or `docs-accuracy`, and when a finding of one of those two kinds is in another group.

**Lines saved.** `parseReview` refuses a finding of the group `remove` or the kind `duplication` whose `affects` line does not end with the count, such as `−106 lines`, with or without a full stop. A plain hyphen counts as the minus sign, and `1 line` is accepted. A fix that saves nothing says `−0 lines`.

**Agreement.** In `sortFindings`, a finding that the reviewer and the validator put in `should-fix` and `remove`, either way round, is confirmed and keeps the reviewer's group, because both say it has to change. `must-fix` against any other group stays a disagreement for the user. `optional`, `refuted` and `unproven` drop a `should-fix` finding as they drop a `remove` finding. Only a refuted `must-fix` goes to the second validator, as today.

**Order.** `post` and `reportText` list findings in the order must-fix, should-fix, remove, whatever order the reviewer wrote them in, and the counts in the report include `should-fix`.

**What the reviewer looks for.** `reviewer-brief.md` asks for copies the diff makes of itself and of the repository: a class, a function, a type or a test block where one shared piece would do. It asks for a thin wrapper, which is a function, a class or a layer with one caller that only passes its arguments on, under `remove`. It asks for docs the change makes false, and for claims in the pull request description or a commit message that the code does not meet. Validation of input from outside with no test that fails without it counts as a `test-gap`. A `type-safety` or `edge-case` finding needs an input that can really happen and the wrong result. Before a repeated test case is called redundant, the reviewer checks whether each row goes through its own wiring. What every sibling already does is the convention, unless a rule doc says otherwise. All of it is in our own words.

**Docs for the check.** `scout-brief.md` asks for the glossary or domain terms file the project names, and for the README and rule docs of each folder the diff touches. A pick of these carries the label `doc`, which `parsePicks` accepts.

**Docs findings in a stack.** A docs finding outside the diff already goes in the body through `buildReview`. In `placeFinding`, a `docs-accuracy` finding whose own lines the stack never touched goes on the lowest pull request that touched one of its `fix` places. `stack-brief.md` tells the reviewer to name, on the `fix` line of such a finding, the doc line and the code line that makes it wrong. Every other placement stays as it is.

**The validator.** `validator-brief.md` says how to test each new kind, and asks for one pass over all findings together. When one fix changes the premise of another, both proofs say so and the `solution` line of the one that would break is corrected. `parseAnswers` refuses a `proof` of more than two sentences, and accepts one optional `evidence` line for each answer, which holds the longer trace. It is kept in the record of the run and never posted or shown in the report.

**The skills and the README.** Both `SKILL.md` files and the "Code review" part of `README.md` name the three groups where they name two today. Tests in `test/` cover each check that changes.

The project has no rule doc for the back-end. `docs/naming.md` holds no rule yet, so the work follows the code around it and the conventions in `CLAUDE.md`.

### Front-end

None. The item has no screen.

### Technical References

- None. The brief asked for no research.

## As built

- The lines saved need a sign, except for the bare text `1 line`. Otherwise "lines 1-106 lines" would pass as a count.
- A missing note that a rule doc requires, and a claim that only the description or a commit message makes, are both `docs-accuracy`, so that each finding has one group.
- A copied test block is `duplication` only when all its tests are needed. Otherwise it is `test-remove`.
- The validator's own tests for `mvp` and `test-gap` had to change too, or it would have refuted every thin wrapper and every missing test for outside input.
- A proof names the other finding of a clash by its place, because a posted comment shows no finding number.
- `countSentences` misses a break before a sentence that opens with a name in backticks, so a proof can pass with more than two sentences.

## Blockers

- None.
