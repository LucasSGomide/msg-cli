# Goal: Add a msg-stack-review skill that reviews a stack of pull requests as one change and posts each finding on the pull request where the fix causes no conflict

**Status:** executed on 2026-12-22
**Rating:** —
**Run:** sequential — depends on 35, which is on `main`

## Context

A stack is a chain of pull requests, each one built on the one below. Together
they usually make one feature. Reviewing them one at a time costs a full review
each, and it gets things wrong: a reviewer who sees only the middle of the
stack cannot tell that a function is used higher up, or that a bug was already
fixed there.

`msg-stack-review` reads the stack as a single change, from the base branch to
the top, with the same agents one pull request gets. It is a new skill, not an
option of `msg-code-review`: the invocation, the question about the goal and the
posting all differ. It reuses the script and the briefs of `msg-code-review`.

**Where `msg-code-review` stands.** It went further than prompt 35 asked, so read
`templates/skills/msg-code-review/` and not that prompt:

- Four agents, fresh and one at a time: a **scout** (`light`) lists what the
  reviewer has to read; a **reviewer** (`heavy`) finds; a **validator**
  (`standard`) tries to refute; a **second validator** (`heavy`) runs only when
  the validator refuted a must-fix. A must-fix that is only `unproven` goes to
  the user under `Divergence`.
- They are spawned as `msg-review-agent`, which starts with few tools.
- `review.mjs` runs everything between them: `prepare`, `check-scout`,
  `check-review`, `check-validate`, `check-settle`, `post`, `report`. It keeps its
  state in a **record** folder no agent is told about.
- The state already holds a list of pull requests (`pulls`), but two parts still
  assume one: `prepare` reads a single one, and `post` sends **every** finding to
  each pull request in the list.
- Every finding already has an `affects` line.

**What the user decided:**

1. **GitHub says what the stack is.** GitHub has stacks of its own, and the API
   returns them. These calls were tried on 2026-12-22 and work:
   - `repos/{owner}/{repo}/stacks/<number>` — the base branch and the pull
     requests in order, bottom first, each with its state and its base and head
     commits. The number is the one in a `/stack/<number>` link. The answer is
     long, because each pull request carries a whole user record: pick the fields
     with `--jq`.
   - `repos/{owner}/{repo}/stacks?pull_request=<n>` — the stack that holds that
     pull request, or an empty list.

   The base commit it gives for the lowest pull request can be a newer tip of the
   base branch that the stack does not contain. That was so on the stack we tried.
   Start the range at the merge-base, as `readPull` does.

2. **The user confirms the goal before the review starts.** The skill drafts it
   from the titles and descriptions of the pull requests, plus anything the
   user wrote after the link: **one direct sentence for the goal**, then **a
   bullet for each must-have**. Must-haves are results somebody can see or
   rely on, never pieces of code:
   - Good: "The database saves the delivery slots of an order correctly."
   - Bad: "Method `findSlots` added to the DAO."

   This is the only question of the run. What the user approves is what every
   agent receives as the goal.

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
2. The `affects` line of a finding is free text: it says where the problem
   reaches and what a fix has to change, with places in backticks. A script needs
   the places a fix changes, and nothing else. Either give them a field of their
   own, or make the rule for reading them out of `affects` strict and checked by
   `check-draft`. The validator checks them with the rest.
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

**What a trial run taught.** On 2026-12-22 `msg-code-review` reviewed a real stack
of three pull requests (32 files, about 2,000 added lines) as one range, without
posting:

- One review of the whole stack works: 5 findings confirmed and 1 left open, in
  about 13 minutes of agent time. As a range, though, it had no goal and none of
  the pull requests' text. This skill supplies both.
- It cost about $2.40: reviewer $1.16, validator $0.73, second validator $0.51,
  scout $0.02. The rule that only a refuted must-fix goes to the second validator,
  and the validator's aim of five turns instead of 14, came after that run. They
  are not measured yet.
- What an agent has to read decides the cost, because every turn reads it again. A
  stack is bigger than one pull request, so keep handing it over in a few files of
  at most 28,000 bytes each, and never have an agent collect it with small
  commands.
- A fresh copy often lacks generated code, and then the checks fail on the base
  too. That took a second `prepare` with `--setup`. Look for that command in the
  project's instructions before the first `prepare`.
- A small model takes the first sentence of its prompt as the whole task: told to
  "print these files", it printed them and stopped. Open every prompt with the
  task and the report file that ends it.

**Invocation:** `/msg-stack-review <stack link, or the link or number of any pull request in it>`,
followed by an optional goal in the user's words.

**Final report:** the one of `msg-code-review`, with the findings grouped by the
pull request they were posted on, bottom first, and the origin named where it
differs.

## Constraints

1. One round of agents for the whole stack, never one for each pull request: the
   agents, their tiers and the rule for the second validator are the ones
   `msg-code-review` has on `main`.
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
10. Everything `msg-code-review` does about rounds, checks, posting, secrets and
    the user's working tree holds here too. A second run replaces the comments an
    earlier run of this skill left on any pull request of the stack, also on one
    that gets no finding this time.
11. The shared scripts and briefs have one source under `templates/`. Copies
    that are kept equal by hand drift apart. `review.mjs` reads its briefs from its
    own folder, so an installed `msg-stack-review` needs them beside the script.
12. The skill is portable, for both harnesses: installing `msg-stack-review`
    alone gives a skill that works. Register it in `SKILLS` and
    `PORTABLE_SKILLS`, and update the tests that list them.
13. Test the placement on small temporary git repositories: a line only one
    pull request touches; a line a higher one rewrites; a neighbouring line a
    higher one changes; a fix that spans two pull requests; a removed line; a
    renamed file; a base branch that moved on after the stack was made. `gh` is a
    stub, and no test reaches the network.
14. `msg-code-review` keeps working as prompt 35 left it, also on one pull
    request of a stack.
15. Try it once on a real stack with `post --dry-run`, and only on one the user
    names. Report the turns, tokens and cost of each agent, and where each finding
    would be posted. This repository is public: name no private repository, and
    quote none of its code or findings, in a file or a commit.

## Tone

For `SKILL.md`, the briefs and the README: direct, clear, avoiding jargon,
explaining like a teacher addressing a beginner. Match the voice of
`msg-code-review`: short sentences, a rule followed by its reason.

## Output

A new skill under `templates/skills/msg-stack-review/`, the stack commands added
to the shared scripts, whatever the installer needs to ship shared files, the
tests, and a short part in the README's "Code review" section.
