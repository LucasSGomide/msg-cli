# Goal: Add a msg-address-review skill that settles each review comment on your pull request with you, fixes what you accept, and replies

**Status:** executed on 2026-12-23
**Rating:** —

## Context

`msg-code-review` and `msg-stack-review` write review comments. Nothing helps the
author who receives them, from those skills or from a person. The author has to
judge each comment, fix some, and answer all of them by hand.

It is a skill and not an agent, because the author decides on each comment and a
sub-agent cannot stop to ask. Both review skills run on `review.mjs`, which
already reads a pull request, a stack and the comments on them.

The branch guard hook blocks code edits until the session creates a branch.
Addressing feedback is not new work: it belongs on the branch of the pull request.

## Constraints

1. Works on one pull request or on a stack. Given a pull request, it handles that
   one's comments. Given a stack link, or `--stack`, those of the whole stack.
2. The author answers for each comment, and the skill replies in the terminal with
   one of the three templates under Output: decided, not sure, or nothing said.
3. A decision the skill agrees with goes ahead. One it disagrees with is asked
   about once, and then the author's word is final. Nothing is fixed or answered
   on GitHub before the author has decided on it.
4. One fresh sub-agent judges the comments the author left open, so that the
   session that wrote the code is not the only judge of it.
5. **A comment that already has a reply from the author is left alone**: a second
   round neither addresses it nor replies again, even when somebody wrote after
   that reply. The list only says which ones those are. Resolved threads are left
   out too.
6. Fixes are pushed first and the replies come after, so that "Addressed" is true
   when it is read. Once every comment is decided, a normal push and the replies
   need no further question. Never force-push without asking.
7. In a stack, a fix goes on the pull request of the comment, unless a higher one
   rewrites the same lines: then on that one. It reaches the pull requests above
   by merging, never by rebasing.
8. The thread of an addressed comment is resolved after the reply. One that was not
   addressed, or is not a problem, stays open for the reviewer.
9. The branch guard lets this skill edit without creating a branch, but only on
   the branches of the pull request or stack it checked out. `main` stays guarded.
10. The mechanical steps go in `review.mjs`. The skill is portable, for both
    harnesses, and works when installed alone.
11. Tests use the stubbed `gh`. Nothing real is posted.

## Tone

Direct, clear, avoiding jargon, like the other skills: short sentences, a rule
followed by its reason.

## Output

A skill under `templates/skills/msg-address-review/`, the new commands in
`review.mjs`, the branch guard change, tests and the README.

In the terminal, for each comment:

```
The author decided:
Recommendation: Address | Not Address | Not a problem

The author is not sure:
Problem: <one sentence for humans>
Solution: <one sentence: how it solves the problem>
Scenario: <one sentence: how it happens>

The author said nothing:
Problem: <one sentence for humans>
Recommendation: Address | Not Address | Not a problem
```

On GitHub:

```
Addressed:
Status: Addressed
Solution: <one sentence: how it was solved>

Not addressed:
Status: Not Addressed
Reason: <one sentence: why it was not addressed>

Not a problem:
Status: Not Addressed
Reason: <one sentence: why it is not a problem>
```

## Examples

`/msg-address-review 42` lists C1 to C4. The author answers "C1 address, C2 not
sure, C3 not a problem". The skill gives a recommendation for C1 and C3, explains
C2, recommends something for C4, and waits for C2 and C4.
