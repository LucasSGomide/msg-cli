# 04 — Describe the new group in the README

**Roadmap:** [04](../../roadmap/04-catch-duplication-stale-docs-and-redundant-tests/README.md) · **Scope:** back-end · **Depends on:** 03

**Tier:** light — a document, with its content decided

**Kind:** documentation — README.md

## Context

The two review skills of this project now find more than before. They report copied code, documents that a change made false, tests that prove nothing new, and small layers that only pass a call on. A new group of findings, between the things that must be fixed and the things that can be removed, holds the first two.

The main page of this project, its README, has a part that explains how a review works. It says who does what, what the reviewer looks for and what a posted comment contains. That part still describes only two groups. A person who gets a comment from the new group, or who decides whether to use the skill, would look there first and not find it.

This slice brings that part up to date. A reader should learn which three groups there are and what the new one holds. They should learn that matters of taste are still not reported. They should also learn that a finding says how many lines its fix saves, where it makes the code shorter, and that the validator compares the findings with each other. A few sentences are enough. The rest of the part is still true and stays as it is.

It is its own slice because the page can only describe the review correctly once all of the changes exist.

## Technical details

- **Back-end** — in "Code review" of `README.md`, the entry on the reviewer names what it looks for now, duplication and docs the change made false included, and keeps saying that it reports no optional change.
- **Back-end** — the same part names the three groups, `must-fix`, `should-fix` and `remove`, where it says what is posted, and says that a duplication or a removal ends with the lines it saves.
- **Back-end** — the entry on the validator says that it also checks the findings against each other.
- **Back-end** — "A stack of pull requests" says that each finding goes on the earliest pull request where no higher one changes the same lines. It gains the one exception: a finding about a doc the stack never touched goes on the lowest pull request that made the doc wrong.

## Acceptance criteria

- [x] `(read)` `README.md` names the groups `must-fix`, `should-fix` and `remove`, and says what `should-fix` holds
- [x] `(read)` `README.md` says that the reviewer looks for duplication and for docs the change made false
- [x] `(read)` `README.md` says that the validator checks the findings against each other
- [x] `(read)` `README.md` says that a duplication or a removal names the lines its fix saves
- [x] `(read)` `README.md` says on which pull request of a stack a finding about an untouched doc goes

## References

- [Roadmap item](../../roadmap/04-catch-duplication-stale-docs-and-redundant-tests/README.md) — the full picture

## Implement with

No project skill covers this; work directly from this file.
