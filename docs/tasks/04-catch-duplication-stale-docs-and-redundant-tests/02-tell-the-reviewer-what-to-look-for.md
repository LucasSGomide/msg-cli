# 02 — Tell the reviewer what to look for

**Roadmap:** [04](../../roadmap/04-catch-duplication-stale-docs-and-redundant-tests/README.md) · **Scope:** back-end · **Depends on:** 01

**Tier:** heavy — the wording of the brief decides what every later review finds, and the placement of a finding changes

## Context

The review skills of this project send a fresh assistant, the reviewer, to look for problems in a change. It follows a written brief. Before it starts, another assistant, the scout, lists what the reviewer should read, and a small program copies those parts for it.

The previous slice made room for a new group of findings. This slice tells the reviewer what belongs there, and where to stop. It should notice when a change copies its own code, for example three classes that differ only in their names. It should notice a small layer that does nothing but pass a call on. It should notice a list of terms, a guide or a description of the pull request that says something the code does not do.

It also gets clear limits, because a colleague's review that found these things made mistakes as well. A test that runs the same check on several rows is not repetitive when each row goes through a different connection in the code. A habit that every similar part of the project shares is not a mistake. A risk that no present caller can run into is not a finding.

To compare documents with the code, the reviewer has to have them at hand. So the scout now also picks the project's list of terms, and the guides that lie in the folders the change touches.

The last part concerns stacks, which are chains of pull requests where each is built on the one below. A document that became false is often not part of any of them. Such a finding should go on the lowest pull request that made the document false, because that is where the author can correct it first. Today it could land higher up.

It is one slice because all of it serves a single result: the reviewer finds these things and they arrive in the right place.

## Technical details

- **Back-end** — every change to a skill is made under `templates/skills/`, never in the installed copies under `.claude/`.
- **Back-end** — `reviewer-brief.md` asks for copies the diff makes, of itself or of the repository: a class, a function, a type or a test block where one shared piece would do. The bullet in step 6 about "a copy of logic the repository already has" moves into this, so that a copy has one group.
- **Back-end** — `reviewer-brief.md` asks, under `remove`, for a thin wrapper: a function, a class or a layer with one caller that only passes its arguments on to the code below, so that calling the inner code directly loses nothing. Its kind is `mvp`.
- **Back-end** — `reviewer-brief.md` asks for docs accuracy: a doc the change makes state a wrong fact (a glossary, a README, a note a rule doc requires), and a claim in the pull request description or a commit message that the code does not do. The place of such a claim is the code line that shows it is false, and the `problem` says which description or commit makes it. Two overlaps are settled in the brief, so that each finding has one group: a missing note that a rule doc requires is `docs-accuracy`, not `rule`; and Step 3 keeps its must-fix for what the stated goal or a criterion asks for, while a claim that only the description or a commit message makes is `docs-accuracy`.
- **Back-end** — `reviewer-brief.md`, step 5: validation of input from outside that no test covers counts as crucial behaviour. A repeated case or a parameterised test is redundant only after checking that its rows do not each go through their own wiring: a map entry, a route, a variant.
- **Back-end** — `reviewer-brief.md`: what the code already does for every sibling is the existing convention and no finding, unless a rule doc says otherwise. A loose type that no current caller can misuse is no finding.
- **Back-end** — `scout-brief.md` gains the label `doc`, for the glossary or domain terms file the project names, and the README and rule docs of each folder the diff touches. `parsePicks` in `review.mjs` accepts it.
- **Back-end** — `placeFinding` in `review.mjs`: a `docs-accuracy` finding whose own lines the stack never touched goes on the lowest pull request that touched one of its `fix` places. When the stack touched none of them, it goes on the top one, as today. Every other placement stays as it is. `stack-brief.md` asks for the doc line and the code line that makes it wrong on the `fix` line of such a finding.
- **Back-end** — `templates/skills/msg-stack-review/SKILL.md` says, under "Your part", that the script chooses the earliest pull request where no higher one changes the same lines. It gains this one exception, and so does the comment above `placeFinding`.
- **Back-end** — every new rule is in our own words and in the plain style of the brief. No text is copied from the colleague's skill.

## Acceptance criteria

- [ ] `(integration)` lines the scout picks with the label `doc` reach the reviewer's files
- [ ] `(unit)` in a stack, a `docs-accuracy` finding on a doc no pull request touches goes on the lowest one that touched the code line on its `fix` line, also when a higher one changes that line again
- [ ] `(unit)` a finding of another kind with the same places still goes on the highest of them
- [ ] `(integration)` a `docs-accuracy` finding on a doc outside the diff is posted in the body of the review, with its place in front
- [ ] `(read)` `reviewer-brief.md` asks for copies inside the diff, thin wrappers, false docs, false claims in a description or a commit message, and untested validation of outside input
- [ ] `(read)` `reviewer-brief.md` states the three limits: rows with their own wiring, the convention of every sibling, and a case that cannot happen
- [ ] `(read)` `scout-brief.md` asks for the glossary, and the README and rule docs of each touched folder
- [ ] `(read)` `stack-brief.md` says what the `fix` line of a docs finding holds, and the stack skill's `SKILL.md` names the exception in where a finding goes

## References

- [Roadmap item](../../roadmap/04-catch-duplication-stale-docs-and-redundant-tests/README.md) — the full picture

## Implement with

No project skill covers this; work directly from this file.
