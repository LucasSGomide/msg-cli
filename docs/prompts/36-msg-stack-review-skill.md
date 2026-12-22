# Goal: Add a msg-stack-review skill that reviews a stack of pull requests as one change and posts each finding on the pull request where the fix causes no conflict

**Status:** not executed
**Rating:** —
**Run:** sequential — depends on 35

## Context

A stack is a chain of pull requests, each one built on the one below. Together
they usually make one feature. Reviewing them one at a time costs a full review
each, and it gets things wrong: a reviewer who sees only the middle of the
stack cannot tell that a function is used higher up, or that a bug was already
fixed there.

`msg-stack-review` reads the stack as a single change, from the base branch to
the top, with one reviewer and one validator. It is a new skill, not an option
of `msg-code-review`: the invocation, the question about the goal and the
posting all differ. It reuses the scripts and the briefs prompt 35 leaves
behind.

**What the user decided:**

1. **GitHub says what the stack is.** GitHub has stacks of its own, and the API
   returns them. These calls were tried on 2026-12-22 and work:
   - `repos/{owner}/{repo}/stacks/<number>` — the base branch and the pull
     requests in order, bottom first, each with its state and its base and head
     commits. The number is the one in a `/stack/<number>` link.
   - `repos/{owner}/{repo}/stacks?pull_request=<n>` — the stack that holds that
     pull request, or an empty list.
2. **The user confirms the goal before the review starts.** The skill drafts it
   from the titles and descriptions of the pull requests, plus anything the
   user wrote after the link: **one direct sentence for the goal**, then **a
   bullet for each must-have**. Must-haves are results somebody can see or
   rely on, never pieces of code:
   - Good: "The database saves the delivery slots of an order correctly."
   - Bad: "Method `findSlots` added to the DAO."

   This is the only question of the run. What the user approves is what both
   agents receive as the goal.

3. **A stack is always merged whole.** So a fix may sit in any of its pull
   requests, and the best place is the one that is easiest to handle: the
   earliest pull request where the fix causes no conflict higher up.
4. **The comment says so.** When the problem comes from one pull request and is
   better fixed in another, the comment sits on the second and names the first.

**How the goal is used.** A must-have the code does not deliver is a
`must-fix`. A piece that no must-have needs is a candidate for `remove`. "Not
used yet in this pull request" is never a finding when a higher one uses it.

**How a script places a finding**, as a starting point:

1. The agents review the top of the stack, so every place is a line in the top
   version of the code.
2. The reviewer adds one line to each finding: the places a fix has to change,
   as `file:line` or a range. The validator checks that line with the rest.
3. For each of those lines, `git blame` over the stack's commits gives the last
   pull request that changed it. No pull request above that one touches the
   line. Lines right beside it can still conflict, so look a few lines around
   it as well.
4. The **fix** pull request is the highest one found that way. With no overlap
   higher up, that is simply the one that wrote the line.
5. The **origin** pull request is the earliest one in the stack that brought in
   the lines the finding is about, from the history of those lines.
6. The line number is translated from the top version to the fix pull request's
   own version, because that is where the comment goes.

When the origin and the fix differ, the script adds one fixed line to the
comment, under the problem:

```markdown
**Where to fix:** the issue comes from #<origin>, but fixing it here, in #<fix>, avoids conflicts: this pull request changes the same lines.
```

**Invocation:** `/msg-stack-review <stack link, or the link or number of any pull request in it>`,
followed by an optional goal in the user's words.

**Final report:** the one of `msg-code-review`, with the findings grouped by the
pull request they were posted on, bottom first, and the origin named where it
differs.

## Constraints

1. One reviewer and one validator for the whole stack, never a pair for each
   pull request. Both on the `heavy` tier, as prompt 35 sets it.
2. The stack comes from GitHub's own stack data. A pull request that is in no
   stack stops the run, and the message points at `/msg-code-review`.
3. Pull requests of the stack that are already merged are left out of the
   review and get no comment.
4. When a pull request does not contain the commits of the one below it, stop
   before spawning anything and say which one needs a rebase. The placement
   would be wrong.
5. The goal is confirmed before the first agent is spawned. The draft uses only
   the text of the pull requests and the user's words, never what this
   conversation knows about the change.
6. The script chooses the pull request for a finding, never an agent and never
   the main session. The same stack and the same finding always give the same
   place.
7. A finding is posted once, on one pull request. A line outside that pull
   request's diff goes in the body of its review, as `msg-code-review` does.
8. Each pull request with findings gets one review, and the others get none.
   Before the first one is sent, every head commit is still the one that was
   reviewed; if any moved, nothing is posted anywhere.
9. When sending fails part way, stop. The report says which pull requests got
   their review and which did not.
10. Everything prompt 35 fixes about rounds, checks, posting, secrets and the
    user's working tree holds here too. A second run replaces the comments an
    earlier run of this skill left on any pull request of the stack.
11. The shared scripts and briefs have one source under `templates/`. Copies
    that are kept equal by hand drift apart.
12. The skill is portable, for both harnesses: installing `msg-stack-review`
    alone gives a skill that works. Register it in `SKILLS` and
    `PORTABLE_SKILLS`, and update the tests that list them.
13. Test the placement on small temporary git repositories: a line only one
    pull request touches; a line a higher one rewrites; a neighbouring line a
    higher one changes; a fix that spans two pull requests; a removed line; a
    renamed file. `gh` is a stub, and no test reaches the network.
14. `msg-code-review` keeps working as prompt 35 left it, also on one pull
    request of a stack.

## Tone

For `SKILL.md`, the briefs and the README: direct, clear, avoiding jargon,
explaining like a teacher addressing a beginner. Match the voice of
`msg-code-review`: short sentences, a rule followed by its reason.

## Output

A new skill under `templates/skills/msg-stack-review/`, the stack commands added
to the shared scripts, whatever the installer needs to ship shared files, the
tests, and a short part in the README's "Code review" section.
