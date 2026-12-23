# Goal: Post every code review comment as Problem Statement, Proposed Solution and Additional Context

**Status:** executed on 2026-12-23
**Rating:** —

## Context

`msg-code-review` and `msg-stack-review` post each finding with a `## Problem`
sentence and a collapsed "Extra Context" block. A person learns what is wrong,
but not how to fix it. The new template, shared by a colleague, has three parts:

- **Problem Statement** — a short sentence for humans, to understand the context
  and the problem.
- **Proposed Solution** — a short sentence for humans, to understand how to fix
  it.
- **Additional Context** — any further information that is relevant for LLMs.

Both skills build their comments in `commentBody` in
`templates/skills/msg-code-review/review.mjs`, so the layout changes in one
place. The first and the third part already exist under other names. The second
one does not: no agent writes a solution today, and `reviewer-brief.md` tells the
reviewer to state what a fix has to change "as a fact about the code and never
as a design". So the agents' reports need a new field too:

- **The reviewer** writes a `solution` line for each finding, after `problem`.
- **The validator** reads it with the finding and checks that it would fix the
  problem without breaking something else. When the problem is real but the
  solution is wrong, it still confirms the finding, and writes a `solution` line
  of its own that replaces the reviewer's. The second validator does the same.

In a stack, `fix` is already a field: the places a script reads to choose the
pull request. It stays as it is, and `solution` is separate from it.

## Constraints

1. Both skills post the same template, from the one `commentBody`. It also covers
   the findings that go in the body of a review because their line is outside the
   diff.
2. `solution` is required on every finding, in both groups. For a `remove`, it
   says what to delete and, when something still backs the behaviour, what does.
3. `solution` is one sentence in plain words, held to the rules of `problem`: it
   makes sense alone, has no file path, no "consider" and no "you might want to".
   It says what to do, not a patch.
4. `check-draft` and the round checks enforce it as they do `problem`: present,
   one sentence, backticks closed. A name in backticks has to exist in the code,
   so a name the fix would introduce is written without backticks. The same
   checks hold for a `solution` the validator writes.
5. The `must-fix` or `remove` label stays, in front of the problem sentence.
6. In a stack, the "Where to fix" line moves under Proposed Solution, because it
   is about the fix. Its words do not change, and the script still writes it.
7. Additional Context stays collapsed and keeps `Affects`, `Proof` and, in a
   stack, the note about line numbers. `evidence` is still never posted.
8. The hidden markers do not change. A new run still finds and replaces the
   comments an earlier version posted, including those from before the markers.
9. The final report in the terminal, the sorting of findings, the placement in a
   stack and the number of agents stay as they are.
10. Update every example and rule in the briefs that the new field touches,
    `stack-brief.md` included, and the README where it describes a comment. Leave
    no brief that forbids what the `solution` line asks for: `affects` keeps
    stating facts, `solution` proposes.
11. Update the tests that pin the comment body, and add cases for: a missing
    `solution`, one of two sentences, a validator's `solution` replacing the
    reviewer's, and "Where to fix" in its new place. `gh` stays a stub.

## Tone

For the briefs and the README: direct, clear, avoiding jargon, explaining like a
teacher addressing a beginner. Match the files as they are: short sentences, a
rule followed by its reason.

## Output

Changes to `review.mjs`, the briefs, the tests and the README. A posted comment
looks like this, after its hidden marker:

```markdown
## Problem Statement

**must-fix:** <one sentence>

## Proposed Solution

<one sentence>

**Where to fix:** <only in a stack, when the origin and the fix differ>

<details>
<summary><strong>Additional Context</strong></summary>

<only in a stack, when needed: the note about line numbers>

### Affects

<the `affects` line>

### Proof

<the validator's proof>

</details>
```

## Examples

The template, as the user's colleague shared it:

```
Problem Statement: a short sentence for humans to read and understand the context and issue/problem
Proposed Solution: a short sentence for humans to read and understand how to fix the highlighted issue
Additional Context: any topics and further information that are relevant for LLMs
```
