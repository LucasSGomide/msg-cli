# Goal: Make msg-code-review cheaper and more deterministic — scripts do every mechanical step, the agents take fewer turns, and each agent's model is named

**Status:** executed on 2026-12-22
**Rating:** —
**Run:** sequential — run first; 36 reuses the scripts this one creates

## Context

`msg-code-review` spawns a reviewer, then a validator, and posts what both
agree on. The two rounds work and stay. The cost and the loose ends are in
everything around them: the main session follows about 330 lines of
instructions by hand, and each agent spends turns on set-up before it judges
anything.

**What was measured** in December 2026, on real runs against one pull request
in another project:

| Agent     | Model | Turns     | Tokens re-read from cache | Output tokens |
| --------- | ----- | --------- | ------------------------- | ------------- |
| Reviewer  | Opus  | 52 and 74 | 4.4M and 7.0M             | 29k and 37k   |
| Validator | Opus  | 41 and 46 | 2.6M and 3.4M             | 19k and 27k   |

- **Turns are the cost.** Every turn reads the whole conversation again, and
  nearly every turn ran a single command. Shortening the briefs saves little;
  fewer turns saves a lot.
- **Set-up is repeated.** In the 74-turn run, about 10 turns went on making the
  tests run in a copy: finding dependencies, generated files, the right
  command. The validator then starts from nothing again.
- **The main session writes each brief out again** as the text of its spawn,
  word for word. That is thousands of output tokens for a file the agent could
  read itself.
- **The model was never named.** Each run used Opus because the main session
  happened to choose it. Another session could choose a weaker one.
- **The checks are done by hand.** "Is every place real, is every name in the
  code, does each block have its lines" are questions with exact answers, and a
  model answers them from memory when it is in a hurry.

**What the user decided:** both agents run on Opus, which is the `heavy` tier
here. The savings come from scripts and fewer turns, never from a weaker model.

**What becomes a script.** One Node script, with a command for each step.
Adjust the names and the split where the code points another way:

| Command          | Replaces                                                                                                                                                            |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `prepare`        | Steps 1–3: resolve the target, export the code, record `git status`. It also gathers what both agents need (below). Prints the run folder and nothing else of size. |
| `check-review`   | "Check a report" for the reviewer: format, places, names in backticks. Then writes the validator's input, without the group and the evidence.                       |
| `check-validate` | "Check a report" for the validator, then the sorting table of step 9.                                                                                               |
| `post`           | "Before you post", building each comment from the template, sending one review, then "Replace an earlier review". Has a dry run that prints and sends nothing.      |
| `report`         | The final report, word for word from the agents' lines.                                                                                                             |

`prepare` writes everything into one run folder outside the repository:

- the diff, the list of changed files, and the commit messages;
- the pull request's title, description and comments, when there is one;
- the paths of the rules that apply: `CLAUDE.md` files, the rule docs
  `project.yml` maps to the areas the diff touches, the item's task files and
  brief, the cleaner agent;
- a copy of the code in which the tests can run, and the output of the
  project's checks, run once. When the copy cannot be made to run, it says so
  and why, so that no agent finds out by trying.

**What stays with the agents:** what the feature does, what breaks it, whether
a test proves anything, whether a piece is needed, and whether a claim is true.

**How the agents take fewer turns:**

- The spawn prompt is short: the path of the brief, the path of the run folder,
  and the stated goal. The agent reads the brief itself.
- The first turn reads the diff, the rules and the check output together. The
  briefs ask for independent commands to go out together, and for whole
  functions and their callers to be read in one go.
- Each agent writes its report as a file in a fixed format a script can parse,
  and its message back is one line. The report never passes through the main
  session.
- The briefs lose every instruction the run folder now answers.

**What is left of `SKILL.md`:** run `prepare`, spawn, run `check-review`,
spawn, run `check-validate`, run `post`, show what `report` prints. Plus the
rules a script cannot hold: review nothing yourself, wait for each agent, when
to run a round again.

**One step needs a judgement and stays small:** whether somebody already said
the same thing on the pull request. The script lists the existing comments
near each confirmed finding, and the main session answers yes or no for each.

## Constraints

1. Both agents run on the `heavy` tier, and `SKILL.md` names it. Show the model
   the way `msg-autopilot` does, so it cannot drift from `DEFAULT_TIER_MODELS`.
   Add no key to `project.yml`. When the harness cannot choose a model, spawn
   anyway and say so in the final report.
2. The two rounds stay: fresh agents, one after the other, neither one told
   anything about the change by the main session.
3. The validator is never given the reviewer's group or evidence, nor the path
   of the reviewer's report.
4. A report counts only when the agent that was spawned has finished and its
   own file passes the check. Text that looks like a report anywhere else is
   not one.
5. A report that fails its check is thrown out whole. A round runs again at
   most once.
6. A script stops with a clear message and a non-zero exit code when something
   is wrong. It never guesses. The main session does not redo by hand what a
   script refused to do.
7. Nothing in the user's repository changes: no file, no branch, no
   dependency folder. A copy that borrows installed dependencies must not be
   able to write into them.
8. Posting keeps today's rules: only on a named pull request, only confirmed
   findings, last, once, and the new review is sent before the old comments are
   deleted. The comment template and the shape of the final report stay as they
   are.
9. No secret is printed or written to the run folder. The scripts use the `gh`
   account the environment gives them.
10. The scripts use Node and `git` and `gh` only, with no package to install.
    They ship inside the skill's folder, so
    `msg init --shape skills-only --skills msg-code-review` still installs a
    skill that works alone, for both harnesses. `skillEntries` copies a flat
    folder and passes every file through `renderSkill`, which rewrites names
    such as `CLAUDE.md`: check that a script survives it.
11. Write the scripts so that prompt 36 can use them for several pull requests
    at once: the range, the copy, the checks and the posting do not assume
    there is exactly one.
12. Test each command under `test/`, on small temporary git repositories and
    with `gh` replaced by a stub. No test reaches the network.
13. Change the README's "Code review" section where it no longer holds.

**How to know it worked:** review the same change with the old version and the
new one, without posting. Compare turns, tokens re-read, output tokens and the
confirmed findings. Aim for half the tokens re-read or fewer. Report the
numbers as measured, and report any confirmed finding the new version lost: a
cheaper review that misses a real bug has failed.

## Tone

For `SKILL.md`, the briefs and the README: direct, clear, avoiding jargon,
explaining like a teacher addressing a beginner. Match the voice of the
templates being edited: short sentences, a rule followed by its reason.

## Output

A script in `templates/skills/msg-code-review/`, a shorter `SKILL.md` and two
shorter briefs beside it, the tests, and the README edit.
