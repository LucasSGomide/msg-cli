# 03 — Check findings against each other, with short proofs

**Roadmap:** [04](../../roadmap/04-catch-duplication-stale-docs-and-redundant-tests/README.md) · **Scope:** back-end · **Depends on:** 02

**Tier:** standard — two decided changes to one brief and one report format

## Context

In the review skills of this project, one assistant finds problems and a second one, the validator, tries to prove each of them wrong. The validator writes an answer for every finding, with a proof. The proof of each confirmed finding is posted on the pull request, folded away under the comment, so that whoever fixes the problem can see that it was really checked.

This slice changes three things about that second step. First, the validator learns how to test the new sorts of finding: copied code, documents that became false, loose types and unusual inputs. Each sort needs its own way of being proved wrong. For copied code, the copies may differ in a way that matters. For a document, the sentence may still be true.

Second, it looks at the findings together. On a real review, two accepted findings worked against each other. One asked to delete a test. The other added code that only this test covered. Following both would have left the new code without any test. The validator is the only one that sees all findings with fresh eyes, so it now looks for such pairs. It says so in the proof of both, and corrects the instruction that would do the harm.

Third, the proofs become short. One or two sentences say what was changed in the copy of the code and what the tests did, with their number. The program refuses a longer one. The full trace is still worth having when somebody doubts a result, so the validator may write it on a separate line. That line stays in the files of the run. It is never posted and never shown in the summary.

It is its own slice because all three changes concern the validator and the form of its answer, and nothing the reviewer does depends on them.

## Technical details

- **Back-end** — every change to a skill is made under `templates/skills/`, never in the installed copies under `.claude/`. New rules in a brief are in our own words and its plain style; no text is copied from the colleague's skill.
- **Back-end** — "How to test each kind" in `validator-brief.md` gains `duplication`, `docs-accuracy`, `type-safety` and `edge-case`: what would refute each one, and what confirms it. A repeated test case whose rows each go through their own wiring, a pattern every sibling follows, and a type no current caller can misuse are refuted. A claim about a commit message is checked against `commits.txt` in the run folder, which is not in what the validator is handed.
- **Back-end** — two existing tests in that part would refute what the reviewer is now asked for, so they gain a case. `mvp` confirms only when nothing uses the piece, and a thin wrapper has one caller: there, make the caller call the inner code directly in the copy, delete the wrapper and run the checks. `test-gap` lists what counts as crucial behaviour: validation of input from outside joins the list.
- **Back-end** — `validator-brief.md` gains a step after the answers are known: compare the confirmed findings. When the fix of one changes the premise of another, both proofs say so, and the one that would break gets a corrected `solution` line. This is a second reason for a `solution` line beside a wrong solution. A proof names the other finding by its place and what it asks for, never by its number, because a posted comment shows no number. This note counts within the two sentences of the proof.
- **Back-end** — `validator-brief.md` holds `proof` to one or two sentences that name the change made in the copy and what the tests did, with their count. Where nothing was run, as for a doc, they say what was read and where, as `file:line`. The longer trace goes on an optional `evidence` line. The example shows both. "As long as it needs to be" goes.
- **Back-end** — `parseAnswers` in `review.mjs` refuses a `proof` of more than two sentences, counted by `countSentences`, and accepts at most one `evidence` line for each answer.
- **Back-end** — the `evidence` line of an answer is in the report file that the record of the run keeps. `commentBody` and `reportText` never print it.
- **Back-end** — `stack-brief.md` says the same about proofs where it speaks of them.

## Acceptance criteria

- [x] `(unit)` an answer whose `proof` has three sentences is refused, and one with two is accepted
- [x] `(unit)` an answer with one `evidence` line is accepted, and one with two is refused
- [x] `(integration)` the `evidence` line of an answer is in neither the posted review nor the final report, and is still in the report file the record keeps
- [x] `(unit)` the example in the validator brief passes the script's own check
- [x] `(read)` `validator-brief.md` says how to test each of the four new kinds, a thin wrapper with its one caller, and a missing test for validation of outside input
- [x] `(read)` `validator-brief.md` asks to check the findings against each other, to say it in both proofs and to correct the `solution` that would break

## References

- [Roadmap item](../../roadmap/04-catch-duplication-stale-docs-and-redundant-tests/README.md) — the full picture

## Implement with

No project skill covers this; work directly from this file.
