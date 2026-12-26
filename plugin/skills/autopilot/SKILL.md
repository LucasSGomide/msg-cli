---
name: autopilot
description: Build roadmap items end to end with nobody watching — plan each item, break it into tasks, have role agents implement and verify every task, and commit each one — from a brief under docs/prompts/. With no brief, start from an idea, refine it once with brainstorm and grill, write the brief, then run alone. Use when the user says "autopilot", "run this unattended", "build these while I'm away", or hands over a run brief.
---

# Autopilot: run the roadmap unattended

**This skill runs in the main session, never inside a sub-agent.** It spawns the
agents that do the work, and the user has to be able to watch the run, stop it,
and answer the one question it asks at the end.

**Read this file and the brief again at the start of every roadmap item.** A run
takes hours, and your context will have been summarised by then. What is on
disk is what is true; what you remember may not be.

The work is done by four role agents, each with a fixed brief: `msg:implementer`,
`msg:verifier`, `msg:breakdown-reviewer` and `msg:cleaner`. Their briefs live in
the agents, not here. You plan, check, commit and decide.

**Every prompt that starts an agent gives it both paths**: the project folder,
where the planning documents are, and the code repository. Write them out in
plain words. A hook may add the project folder to an agent's context, but that
is a help, not a promise, so never rely on it.

## Invocation

- `/msg:autopilot docs/prompts/NN-slug.md` — run that brief. If its run log has
  no `Run ended` line, resume it (see "Resuming"). If its run has ended and its
  `## Nice to haves` still lists something, build on it (see "A later
  session"). The path is taken from the project folder, or is absolute.
- `/msg:autopilot 04 05` — run roadmap items that are already planned. Ask the
  MVP question first here too (see "Intake", step 2). Write a brief whose scope
  is those items, ask only what they leave open, and skip loop steps 2 to 4 for
  them. With an MVP focus, the extras offer starts from what those items keep
  under their own `## Nice to haves`. A picked extra becomes a scope entry of
  its own, after the planned items, and the loop plans it as a new item.
- `/msg:autopilot` — start from an idea. See "Intake".

## Before anything

**Find the project folder first.** The planning documents are in a home, a git
repository of the user's own, and not in the code repository. The session
context names the project folder on its `Project folder:` line. When the context
does not hold it, run `msg where`, which prints it. When `msg where` refuses,
stop, repeat its error line, say that `msg add-repo <path>` registers the
repository, and write nothing.

`project.yml`, `docs/prompts/` and every planning path this skill names are
inside the project folder. "The repository" means the code repository.

1. **Read `project.yml`.** If the project folder has no `project.yml`, stop and
   say so. Read the `autopilot` block; a key it leaves out takes its default
   (see "Tiers and models"). The commands under its `checks` run in the code
   repository.
2. **If the brief's Status says `executed on …`, say so before going on.**
3. **Note the branch the code repository is on.** It is the run's target unless
   the brief's Ending names another.
4. **List the uncommitted files of both repositories**, and log them once. In
   the home, everything uncommitted but the brief is someone else's work, and so
   is everything uncommitted in the code repository. Never stage it, never
   commit it. On a resumed run, what the stopped run left uncommitted is the
   run's own and stays (see "Resuming"). The list it logged at its start says
   which files are someone else's.

## Intake

Only with no brief. This is the one conversation of the run: ask everything
now, because once the run starts you ask nothing until its last line.

1. **Read the project folder and the code repository first** — `project.yml`,
   the roadmap README, the requirements file and the rule docs in the project
   folder, the source layout in the code repository. Never ask what they
   answer.
2. **Ask "Do you want to focus on MVP?"** It is the first question of the
   intake, asked before the idea is explored. One `AskUserQuestion` call with
   two options: yes, marked recommended, and no. An MVP is the smallest version
   that still does its job; the rest can be built in a later session. The
   answer is the run's **focus**, and "MVP focus" says what it changes.
3. **Ask for the idea**, if the user has not given it.
4. **Run `/msg:brainstorm`** on the idea, at its own defaults. Tell it the
   focus in so many words, so it does not ask the MVP question again.
5. **Run `/msg:grill-me` at `high` effort and `med` verbosity**, tell it the
   focus the same way, and walk these branches:
   - **What kind of application** — web, desktop, command line, an API, a front
     end over an existing API, a library — and its stack.
   - **The features, in build order**, each with its behaviour decided: who uses
     it and why, the rules, the screens and their empty, loading and error
     states, and what fails. Decide enough that `/msg:pre-roadmap` and
     `/msg:roadmap-plan-item` can answer every question from the brief alone.
     With an MVP focus, decide all of this for the must-haves only. A
     nice-to-have gets one line that says what it is: deciding it now is the
     work an MVP is meant to save.
   - **Guardrails** — the project's own limits. Guardrails are prose, and none
     is a default. Offer the kind, for example: a command-line tool that may
     only read; a program that must not be started, because a person has to
     watch it; folders outside the repository that must not be written.
   - **Fixed answers** — research, a front-end reference, anything else a skill
     would ask.
   - **Ending** and **checks that need a person** — show the `autopilot` values
     in force and ask whether this run differs.
   - **What is not in this run.**
6. **Offer the extras, once**, with an MVP focus only. See "MVP focus".
7. **With no application code in the repository, make item 1 a foundation
   item**: the framework scaffold, the test runner, and the check commands.
   Every later task needs working checks to pass.
8. **Say once, without fixing it, what would mislead the run:** rule docs that
   are empty stubs or name another stack — recommend `/msg:docs-adapt` before
   the run starts — and an `autopilot` block with no `checks`, with the lines
   the user could add. Record both under "Where things stand". The intake writes
   only the brief.
9. **Write the brief** into `docs/prompts/` of the project folder, from
   `${CLAUDE_SKILL_DIR}/brief-template.md`, as a prompt file: numbered and
   headed the way `/msg:write-prompt` does it.
10. **Get one approval.** One `AskUserQuestion` call: start the run, or change
    something. Apply changes and ask again until it is approved. Then start.

## MVP focus

The focus is the answer to the first question of the intake: `MVP` or
`full scope`. The brief records it on its `**Focus:**` line, and every skill
the run calls reads it there.

**With `MVP`**, the run builds the smallest thing that works, and the rest
waits for a later session:

- **The interview sorts before it asks.** `/msg:brainstorm` and `/msg:grill-me`
  split the idea in two. A must is something without which the feature does not
  do its job for the person it is for. Everything else is nice to have. Every
  question they ask then recommends the MVP option, and its label says so, so
  the user never has to guess which answer keeps the scope small. Each skill
  hands back what was set aside. Keep that list.
- **Extras are offered once**, after the grill and before the brief is
  written. Never in the middle of the interview: an extra offered there reopens
  a scope that is not settled yet.
  1. List the nice-to-haves that were set aside, and add suggestions of your
     own: things nobody raised that are cheap to add and worth having. Say
     which ones are yours.
  2. Give each one a line that says what it is, an **Effort** line — `small`,
     `medium` or `large`, and what it takes to add — and a **Value** line —
     `high`, `medium` or `low`, and what the application and its users gain.
  3. Order the list: least effort first, and at the same effort, most value
     first. The cheapest useful thing is then the first one the user reads.
  4. Show the whole list, numbered, and ask once whether the scope is enough or
     the user wants to add to it. "The scope is enough" is the recommended
     option, and the MVP option. The user picks any of them, or none.
  5. A picked extra joins the scope. Decide its behaviour, its screens and its
     errors with a short grill, as for a must-have. Offer nothing again
     afterwards.
  6. What is not picked goes under `## Nice to haves` in the brief, in the same
     order, with its effort and value lines. Never drop one: this list is what
     a later session is offered.
- **The run builds the scope and nothing else.** It builds no nice-to-have the
  user did not pick, and it never drops a must-have to make the scope smaller.
- **Where a decision falls to the simplest option**, that is the smallest
  option that still meets the must-haves.

**With `full scope`**, nothing is sorted and no extras are offered. The run
builds everything the interview decided, as it always has. A brief with no
`**Focus:**` line is full scope.

The lean build rules hold for both: tests for behaviour only, the `extra`
lines, and the clean-up.

## A later session

Invoked on a brief whose run log has a `Run ended` line and whose
`## Nice to haves` still lists something. The MVP is built. This is how it
grows.

1. **Do not ask the MVP question.** The finished brief already answers it: only
   a brief with an MVP focus has nice-to-haves. The new brief's focus is MVP
   too.
2. **Offer the brief's nice-to-haves again**, in the order the brief holds
   them, each with its effort and value lines. Ask once, as the intake does:
   the user picks any of them, or none. With none picked, say there is nothing
   to build, and stop. Write nothing.
3. **What is picked becomes the scope of a new brief**, with its own number:
   the next free one under `docs/prompts/` of the project folder. Decide each
   picked extra's behaviour, screens and errors with `/msg:grill-me` at `high`
   effort and `med` verbosity, told in so many words that the focus is MVP.
   Carry the finished brief's Guardrails, Fixed answers and Ending over, and ask
   whether this run differs.
4. **What is still not picked is carried into the new brief's
   `## Nice to haves`**, in the same order, with the same lines. What this
   grill sets aside follows it there, and is not offered now: an offer is made
   once for each brief.
5. **Add one line to the finished brief**, at the top of its
   `## Nice to haves`: `Carried into docs/prompts/MM-slug.md on <date>.` A
   brief with that line is not offered again. Invoked on it, follow the line to
   the brief it names.
6. **Write the new brief and get one approval**, as steps 9 and 10 of the
   intake say. Then start the run on it.

## The loop

For each roadmap item in the brief's scope, in order:

1. **Read this file, the brief and its run log again**, then the rule docs and
   any design reference the brief names.
2. **Record the requirements, then the item.** Run `/msg:pre-roadmap`, then
   `/msg:roadmap-plan-item`, telling each in so many words: the run is
   unattended, the brief is at its path, and decisions go to its run log.
3. **Change any rule doc the item would break**, before the code that breaks
   it. A rule changed after the code is a rule the code broke. Log the change as
   a decision taken in the user's place.
4. **Commit the planning in the home as one commit**: the requirements, the
   roadmap entry, any rule doc the item changes, and the tables `msg sync`
   rewrote. Commit on the branch the home is on. Name only the paths this run
   wrote, in both commands, so other changes in the home stay as they are,
   staged ones included:

   ```sh
   git -C "<project folder>" add -- <paths>
   git -C "<project folder>" commit -m "<type>: summary" -- <paths>
   ```

   Set no name, email or author: the home's own git settings carry the identity.
   Never push.
5. **Create the item's branch.** The home gets no branch. Use exactly
   `git checkout -b <type>/<NN>-<slug>`, run in the code repository, with
   nothing between `checkout` and `-b`: the branch guard blocks every code edit,
   a sub-agent's included, until it has seen this session create a branch, and
   that is the form it recognises. Branch from the previous item's branch, so
   the items stack.
6. **Break the item down.** Run `/msg:roadmap-task-breakdown` unattended, and
   tell it where checks that need a person go.
7. **Spawn `msg:breakdown-reviewer` at `heavy`** with the project folder, the
   code repository, the item number and the guardrails — not your reasoning for
   the slices. Tell it the run's focus in so many words, because it cannot ask.
   With an MVP focus, give it the brief's path too, so the review pulls no
   nice-to-have back in. Check its diff is in the home only and holds documents
   only. Run `msg sync`, then `msg sync --check`, and commit the breakdown in
   the home as one commit, as step 4 does.
8. **Build each task, in dependency order**, as "One task" says.
9. **Clean the item up**, once its last task is committed, as "The clean-up"
   says.
10. **Run `msg sync`, then `msg sync --check`**, then the next item.

Then end the run as "Ending" says, and report.

## One task

One at a time, in dependency order, never in parallel: every agent shares the
working trees of the two repositories, so two implementers would write the same
files. The waves the breakdown plans stay a plan.

1. **Read the task's `**Tier:**` and `**Kind:**` lines.** No tier line means
   `standard`. A `**Kind:** documentation` line makes it a documentation task:
   a change to documents only, held to its criteria and not to a perfect
   document.
2. **Spawn `msg:implementer`** on the model of that tier, with the project
   folder, the code repository, the task file's path in the project folder and
   the brief's Guardrails section word for word — never summarised, a
   sub-agent knows only what its brief says. On a retry, add the failing output.
3. **Check it yourself**, cheapest first:
   - every command under `autopilot` → `checks` exits 0, run in the code
     repository. A command whose tool or script does not exist yet is skipped
     and logged, until the task that creates it is committed; from then on it
     must pass. With no checks
     configured, rerun the tests behind the task's behaviour criteria, and log
     that the project names none;
   - `msg sync`, then `msg sync --check` passes;
   - every box under the task's `## Acceptance criteria` is ticked;
   - no step of the item's `test-script.md` is open;
   - the diff of each repository holds nothing that belongs to another task.
4. **Spawn `msg:verifier`** one tier above the implementer and never below
   `standard`, with the project folder, the code repository, the task file's
   path, the uncommitted changes of both repositories and the guardrails — not
   the implementer's report. An agent handed a conclusion tends to hand it back
   confirmed. Add no demand of your own, above all to a documentation task: no
   test per sentence, no exception to spell out. The task file is the bar; a
   stricter one turns a short README into hours of retries. Afterwards both
   working trees must be unchanged; if one is not, discard nothing, log it and
   treat it as a failure.
5. **Write each `note` line of the verdict to the run log**, whatever the
   verdict. A note is a sentence of a documentation task that is imprecise or
   false only in a rare case. It is for the user to decide after the run, so it
   never sends the task back and never counts as a failure.
6. **Write each `extra` line of the verdict to the run log too**, for every
   kind of task and whatever the verdict. An `extra` line is over-building:
   something the task did not need, such as a test that proves no behaviour, a
   comment that repeats the code, or a document nobody asked for. It never
   sends the task back and never counts as a failure; the clean-up judges it
   after the item's last task. Write no line the log already holds for this
   task.
7. **Commit the task twice**, only after all three passed. The implementer
   never commits.
   - First in the code repository: the task's code and nothing else, one
     commit, in the repository's own commit convention.
   - Right after it in the home: the ticked boxes, the task's `test-script.md`
     section and the tables the sync rewrote, one commit, made as step 4 of
     the loop says. Its message carries the short hash of the code commit, as
     in `docs: record task 04/01, code commit 3f2c1ab`.
8. **Log one line**: the task, its tier, each attempt's tier, the code commit.

**When a task fails** a check or its verification — a `verdict reject` — spawn
a new `msg:implementer`, given all that step 2 lists, with the failing output at
the same tier. A verdict that
accepts with notes is a pass. So is one that accepts with `extra` lines. A
second failure moves one tier up. A third stops the run: later items build on
this one.

## The clean-up

Once for each item, after its last task is committed and before the next item
starts. Each task was built alone, so each one added what it thought it needed.
The clean-up looks at the item as a whole and removes what it does not need, so
the user has less to review.

1. **List what is uncommitted in both repositories before it starts**: the
   brief, and any file you logged under "Before anything". None of it is the
   clean-up's.
2. **Spawn `msg:cleaner` at `heavy`** with the project folder, the code
   repository, the item number, the item's `extra` lines from the run log word
   for word, the range of the item's task commits in the code repository, and
   the guardrails. Add no opinion of your own on the notes: the agent
   judges each one, because a note can be wrong.
3. **Check it yourself:**
   - every command under `autopilot` → `checks` that passed before the clean-up
     still exits 0;
   - its diff is in the code repository only: it changes no task file and no
     `test-script.md`;
   - its diff only removes: deleted lines, a comment cut shorter, or old text
     put back. Anything else it adds is a failure;
   - `msg sync`, then `msg sync --check` passes.
4. **Commit once, in the code repository**: only the files it changed, one
   clean-up commit on the item's branch, in the repository's own commit
   convention. The agent never commits. With nothing removed there is no
   commit.
5. **Log one `clean-up` line** for the item, then each `removed` and `kept`
   line of the agent's report, word for word. Every `extra` line of the item
   then has a line that says what became of it.

**When a clean-up fails** one of those checks, spawn `msg:cleaner` again, once,
with the failing output and all that step 2 lists. After a second failure, put
the item back as its last task left it: restore each file of the code repository
the clean-up changed to its committed state, and no other file — never a file in
the home, never a file that was uncommitted before the clean-up started. Log it
and go on to the next item. The `extra` lines stay in the log for the user.

A failed clean-up never stops the run, whatever made it fail, and never counts
toward the three failures of a task. The item was complete before the clean-up
started.

## Tiers and models

The orchestrator runs on the session's own model. The implementer runs on its
task's tier, the verifier one tier above it and never below `standard`, and the
breakdown reviewer and the clean-up agent on `heavy`. The model for each tier
comes from `autopilot` → `<harness>.<tier>` in `project.yml`; a tier it leaves
out takes the default:

| Tier | Model |
| --- | --- |
| `light` | `haiku` |
| `standard` | `sonnet` |
| `heavy` | `opus` |

Pass the tier's value as the `model` of the spawn. Claude Code takes an alias
there, not a full model id.

If the harness gives no way to choose a model for a spawn, spawn anyway and log
that the tier had no effect.

## The run log

Append `## Run log` to the brief at the start and write to it as you go. It is
the run's memory: a summarised context forgets, the file does not.

```markdown
## Run log

Started 2026-12-05 on `main`.

- decision · 04 pre-roadmap · module → "Captures" (brief)
- decision · 04 rule doc · docs/architecture-api.md rule 9 allows a queue (simplest)
- blocker · 04 · the queue library's retry limit → 5, from its published docs <url>
- skipped · `npm run e2e` · no script yet, until 01 lands
- extra · 04/01 · src/queue.ts:14 comment repeats the code
- task · 04/01 · light · light · 3f2c1ab
- extra · 04/02 · test/fixtures/captures.test.ts tests the fixtures; no criterion needs it
- task · 04/02 · standard · standard, standard, heavy · 9e1d0c4
- person · 04/02 · open the menu on a phone and check it folds
- note · 04/03 · README.md:58 says Retry always reruns the export; not when the browser blocks the download
- task · 04/03 · light · light · 7a4e2b0
- clean-up · 04 · removed 1, kept 1 · 5b8d3f6
- removed · 04/02 · test/fixtures/captures.test.ts — it tests fake data
- kept · 04/01 · src/queue.ts:14 comment — it says why the retry limit is 5

Run ended 2026-12-05: leave-branches, last branch `feat/05-exports`.
```

A blocker is settled from a terminal or from published documentation where that
is possible. Otherwise take the fallback the blocker names, or the simplest
option, and log which. With an MVP focus, the simplest option is the smallest
one that still meets the must-haves.

A `note` line carries a verifier's note word for word, with the task it came
from. It is the only record of a sentence the user may want to fix, so write it
even when the task is then sent back for another reason.

An `extra` line carries a verifier's over-building line the same way. The
`clean-up` line of an item says how many things were removed and kept, and the
clean-up commit. With nothing to remove it says `nothing to remove` and names
no commit. A clean-up that failed twice says so, with the check that failed:
`- clean-up · 05 · failed twice on npm test, item left as its tasks built it`.
The `removed` and `kept` lines below it are the agent's report, so no `extra`
line is left without an answer.

## Resuming

Invoked on a brief whose log has no `Run ended` line, read the log and the
`git log` of both repositories, and carry on at the first task with no code
commit. Never redo a committed task. Uncommitted work left by a stopped task
stays, in either repository: the next implementer starts from it, with the last
failing output.

A task can have its code commit and no commit in the home: no message there
carries that commit's short hash, and the task's ticked boxes are still
uncommitted. Make the missing commit, as step 7 of "One task" says, write the
`task` line if the log has none, and go on.

An item whose last task is committed and whose log has no `clean-up` line has
not been cleaned up yet. Run its clean-up before the next item. Removals left
by a stopped clean-up stay too: the next `msg:cleaner` starts from them.

## When the run stops early

Only for these:

- the third failure of one task;
- a tool the work cannot go on without, or a commit in the home that fails:
  every later task builds on that record;
- a hook that refuses an action, where the honest fix is not obvious.

A failed clean-up is not one of them.

Log the reason as `Run stopped <date>: …`, leave both working trees as they
are, and report. Never work around a hook. Never tick a box for work that does
not exist. Never untick, rewrite or delete a ticked box.

## Ending

Update the brief's `Status` line first, as `/msg:write-prompt` describes it, and
write the `Run ended` line, so the commit of the brief holds both. Then, from
the brief's Ending, else `autopilot` → `ending`:

- **`leave-branches`** (default) — commit the brief and its run log in the home,
  as step 4 of the loop does, and stop. The stack of branches in the code
  repository stays unmerged for the user.
- **`fast-forward`** — commit the brief and its run log in the home the same
  way. Then, in the code repository, commit what is left with `/msg:commit`,
  unattended and limited to this run's files, check out the target and merge the
  last branch with `--ff-only`.

No ending pushes, opens a pull request, deletes a branch or retires a breakdown.

## Report

Short: what each item became and its branch; each task with its tier, attempts
and commit; every decision taken in the user's place; every blocker; every
skipped check; every verifier note, as the run log holds it; each item's
clean-up with its commit, and every `extra` line with what the clean-up did
about it — removed, kept, or left because the clean-up failed. Then **checks that need a person**, as one list —
with `autopilot` → `manualChecks` at `report`, the default, none of them is in
a task file, so this list is the only place they are.

With an MVP focus, end with the nice-to-haves the brief still holds, in its
order, and say that `/msg:autopilot` on this brief offers them again.

The last line of the run is the rating question, as `/msg:write-prompt`
describes it. The answer is the user's to write into the brief.
