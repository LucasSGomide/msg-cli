# 01 — Add the should-fix group

**Roadmap:** [04](../../roadmap/04-catch-duplication-stale-docs-and-redundant-tests/README.md) · **Scope:** back-end · **Depends on:** —

**Tier:** heavy — it sets the groups and kinds that the other tasks build on, across the script and both skills

## Context

This project ships two skills that let an assistant review code. A small program does the mechanical part of both. It hands out the work, reads the reports that come back, refuses a report in the wrong form, posts the findings on the pull request and prints a summary at the end.

Today every finding belongs to one of two groups: things that must be fixed, and things that can be removed. This slice adds a third group between them, for things that should be fixed although nothing breaks. It holds only two sorts of finding: code that was copied where one shared piece would do, and written text that the change made false. The program refuses anything else in that group, so it cannot become a place for matters of taste.

The slice also adds four new labels that say what sort of problem a finding is. And it makes the program ask for a number: when a finding is about copied code, or about something to remove, it has to end with the count of lines that the fix saves. The author then sees at once what the fix is worth.

The findings come out in a fixed order, the most serious group first, on the pull request and in the summary. When the two assistants that judge a finding choose different groups, but both say that the code has to change, the finding is still posted. When only one of them calls it a must, the user decides, as today.

This is its own slice because everything after it needs the new group to exist. What the reviewer should look for, and how a finding is tested, come in the next slices.

## Technical details

- **Back-end** — every change to a skill is made under `templates/skills/`, never in the installed copies under `.claude/`. New rules in a brief are in our own words and its plain style; no text is copied from the colleague's skill.
- **Back-end** — `KINDS` in `templates/skills/msg-code-review/review.mjs` gains `duplication`, `docs-accuracy`, `type-safety` and `edge-case`. No severity is added.
- **Back-end** — `parseReview` accepts `must-fix`, `should-fix` and `remove`; `parseAnswers` accepts those and `optional`. `parseReview` refuses `should-fix` with a kind other than `duplication` or `docs-accuracy`, and refuses those two kinds in another group. The messages name the rule.
- **Back-end** — `parseReview` refuses a finding of the group `remove` or the kind `duplication` whose `affects` line does not end with the lines its fix saves: `−106 lines`, with `−` or `-`, `1 line` accepted, a full stop after it accepted. `−0 lines` is valid.
- **Back-end** — `sortFindings`: `should-fix` against `remove`, either way round, is confirmed and keeps the reviewer's group. `must-fix` against another group stays a divergence. A `should-fix` finding that is `optional`, `refuted` or `unproven` is dropped, as a `remove` one is. `toSettle` does not change.
- **Back-end** — `post` and `reportText` list findings must-fix first, then should-fix, then remove, whatever order the report has, and the counts include `should-fix`. Comments keep the layout of `commentBody`.
- **Back-end** — `reviewer-brief.md` ("Sorting", "Report" and its example) and `validator-brief.md` ("Group each confirmed finding" and its example) define the three groups and the new kinds. `should-fix` holds two things and nothing else: duplication, which is a class, a function, a type or a test block that the diff copies, from the diff or from the repository, where one shared piece would do; and docs and description accuracy, which is a doc the change makes state a wrong fact (a glossary, a README, a note a rule doc requires), or a claim in the pull request description or a commit message that the code does not do. A redundant test and a thin wrapper go in `remove`. The lines saved stand last on the `affects` line of every `duplication` and `remove` finding. What fits none of the groups is still not reported: readability, naming, a design question, a nice to have. The sentence "There is no third group" goes. The example of the reviewer brief gains a `should-fix` finding. A `type-safety` or `edge-case` finding needs an input that can really happen and the wrong result it gives.
- **Back-end** — `stack-brief.md` and both `SKILL.md` files, descriptions included, name the three groups where they name two today. Text that is still true is not reworded.

## Acceptance criteria

- [ ] `(unit)` a report with a `should-fix` finding of kind `duplication` and one of kind `docs-accuracy` is accepted
- [ ] `(unit)` a report is refused when `should-fix` has another kind, and when `duplication` or `docs-accuracy` is in another group
- [ ] `(unit)` `type-safety` and `edge-case` are accepted as kinds of a `must-fix` finding
- [ ] `(unit)` a `remove` or `duplication` finding whose `affects` line does not end with the lines saved is refused, each accepted form of the count passes (`−106 lines`, `-106 lines`, `1 line`, `−0 lines`, a full stop after it), and a `must-fix` or `docs-accuracy` finding without a count is accepted
- [ ] `(unit)` a validator's answer `confirmed should-fix` is accepted
- [ ] `(integration)` a finding one side calls `should-fix` and the other `remove` is confirmed under the reviewer's group, and `must-fix` against `should-fix` is a divergence
- [ ] `(unit)` a `should-fix` finding that the validator calls `optional`, `refuted` or `unproven` is neither confirmed nor a divergence
- [ ] `(integration)` a posted review and the final report list must-fix, should-fix, remove, also when the reviewer wrote them in another order, and the report counts each group
- [ ] `(unit)` the examples in the reviewer, validator and stack briefs pass the script's own check
- [ ] `(read)` both briefs define the three groups and the kinds, and both `SKILL.md` files name the three groups

## References

- [Roadmap item](../../roadmap/04-catch-duplication-stale-docs-and-redundant-tests/README.md) — the full picture

## Implement with

No project skill covers this; work directly from this file.
