---
name: msg-autopilot
description: Build roadmap items end to end with nobody watching — plan each item, break it into tasks, have role agents implement and verify every task, and commit each one — from a brief under docs/prompts/. With no brief, start from an idea, refine it once with brainstorm and grill, write the brief, then run alone. Use when the user says "autopilot", "run this unattended", "build these while I'm away", or hands over a run brief.
---

# Autopilot: run the roadmap unattended

**This skill runs in the main session, never inside a sub-agent.** It spawns the
agents that do the work, and the user has to be able to watch the run, stop it,
and answer the one question it asks at the end.

**Read this file and the brief again at the start of every roadmap item.** A run
takes hours, and your context will have been summarised by then. What is on
disk is what is true; what you remember may not be.

The work is done by three role agents, each with a fixed brief: `msg-implementer`,
`msg-verifier` and `msg-breakdown-reviewer`. Their briefs live in the agents, not
here. You plan, check, commit and decide.

## Invocation

- `/msg-autopilot docs/prompts/NN-slug.md` — run that brief. If its run log has
  no `Run ended` line, resume it (see "Resuming").
- `/msg-autopilot 04 05` — run roadmap items that are already planned. Write a
  brief whose scope is those items, ask only what they leave open, and skip loop
  steps 2 to 4 for them.
- `/msg-autopilot` — start from an idea. See "Intake".

## Before anything

1. **Read `project.yml`.** No `project.yml`: stop and tell the user to run
   `npx @lucas-gomide/msg-cli init`. Read the `autopilot` block; a key it leaves
   out takes its default (see "Tiers and models").
2. **If the brief's Status says `executed on …`, say so before going on.**
3. **Note the branch you start on.** It is the run's target unless the brief's
   Ending names another.
4. **List any uncommitted file that is not the brief's.** It is someone else's
   work. Never stage it, never commit it, and log it once.

## Intake

Only with no brief. This is the one conversation of the run: ask everything
now, because once the run starts you ask nothing until its last line.

1. **Read the repository first** — `project.yml`, the roadmap README, the
   requirements file, the rule docs, the source layout. Never ask what the
   repository answers.
2. **Ask for the idea**, if the user has not given it.
3. **Run `/msg-brainstorm`** on the idea, at its own defaults.
4. **Run `/msg-grill-me` at `high` effort and `med` verbosity**, and walk these
   branches:
   - **What kind of application** — web, desktop, command line, an API, a front
     end over an existing API, a library — and its stack.
   - **The features, in build order**, each with its behaviour decided: who uses
     it and why, the rules, the screens and their empty, loading and error
     states, and what fails. Decide enough that `/msg-pre-roadmap` and
     `/msg-roadmap-plan-item` can answer every question from the brief alone.
   - **Guardrails** — the project's own limits. Guardrails are prose, and none
     is a default. Offer the kind, for example: a command-line tool that may
     only read; a program that must not be started, because a person has to
     watch it; folders outside the repository that must not be written.
   - **Fixed answers** — research, a front-end reference, anything else a skill
     would ask.
   - **Ending** and **checks that need a person** — show the `autopilot` values
     in force and ask whether this run differs.
   - **What is not in this run.**
5. **With no application code in the repository, make item 1 a foundation
   item**: the framework scaffold, the test runner, and the check commands.
   Every later task needs working checks to pass.
6. **Say once, without fixing it, what would mislead the run:** rule docs that
   are empty stubs or name another stack — recommend `/msg-docs-adapt` before
   the run starts — and an `autopilot` block with no `checks`, with the lines
   the user could add. Record both under "Where things stand". The intake writes
   only the brief.
7. **Write the brief** from `.claude/skills/msg-autopilot/brief-template.md`,
   as a prompt file: numbered and headed the way `/msg-write-prompt` does it.
8. **Get one approval.** One `AskUserQuestion` call: start the run, or change
   something. Apply changes and ask again until it is approved. Then start.

## The loop

For each roadmap item in the brief's scope, in order:

1. **Read this file, the brief and its run log again**, then the rule docs and
   any design reference the brief names.
2. **Record the requirements, then the item.** Run `/msg-pre-roadmap`, then
   `/msg-roadmap-plan-item`, telling each in so many words: the run is
   unattended, the brief is at its path, and decisions go to its run log.
3. **Change any rule doc the item would break**, before the code that breaks
   it. A rule changed after the code is a rule the code broke. Log the change as
   a decision taken in the user's place.
4. **Create the item's branch, then commit the planning as one commit.** Use
   exactly `git checkout -b <type>/<NN>-<slug>`, with nothing between `checkout`
   and `-b`: the branch guard blocks every code edit, a sub-agent's included,
   until it has seen this session create a branch, and that is the form it
   recognises. Branch from the previous item's branch, so the items stack.
5. **Break the item down.** Run `/msg-roadmap-task-breakdown` unattended, and
   tell it where checks that need a person go.
6. **Spawn `msg-breakdown-reviewer` at `heavy`** with the item number and the
   guardrails — not your reasoning for the slices. Check its diff holds
   documents only. Run `make roadmap-sync` and commit the breakdown.
7. **Build each task, in dependency order**, as "One task" says.
8. **Run `make roadmap-sync` and `make roadmap-check`**, then the next item.

Then end the run as "Ending" says, and report.

## One task

One at a time, in dependency order, never in parallel: every agent shares one
working tree, so two implementers would write the same files. The waves the
breakdown plans stay a plan.

1. **Read the task's `**Tier:**` and `**Kind:**` lines.** No tier line means
   `standard`. A `**Kind:** documentation` line makes it a documentation task:
   a change to documents only, held to its criteria and not to a perfect
   document.
2. **Spawn `msg-implementer`** on the model of that tier, with the task file's
   path and the brief's Guardrails section word for word — never summarised, a
   sub-agent knows only what its brief says. On a retry, add the failing output.
3. **Check it yourself**, cheapest first:
   - every command under `autopilot` → `checks` exits 0. A command whose tool or
     script does not exist yet is skipped and logged, until the task that
     creates it is committed; from then on it must pass. With no checks
     configured, rerun the tests the task's criteria name, and log that the
     project names none;
   - `make roadmap-sync`, then `make roadmap-check` passes;
   - every box under the task's `## Acceptance criteria` is ticked;
   - no step of the item's `test-script.md` is open;
   - the diff holds nothing that belongs to another task.
4. **Spawn `msg-verifier`** one tier above the implementer and never below
   `standard`, with the task file's path, the uncommitted diff and the
   guardrails — not the implementer's report. An agent handed a conclusion
   tends to hand it back confirmed. Add no demand of your own, above all to a
   documentation task: no test per sentence, no exception to spell out. The
   task file is the bar; a stricter one turns a short README into hours of
   retries. Afterwards the working tree must be unchanged; if it is not,
   discard nothing, log it and treat it as a failure.
5. **Write each `note` line of the verdict to the run log**, whatever the
   verdict. A note is a sentence of a documentation task that is imprecise or
   false only in a rare case. It is for the user to decide after the run, so it
   never sends the task back and never counts as a failure.
6. **Commit the task**, only after all three passed: its files and the tables
   the sync rewrote, one commit, in the repository's own commit convention. The
   implementer never commits.
7. **Log one line**: the task, its tier, each attempt's tier, the commit.

**When a task fails** a check or its verification — a `verdict reject` — spawn
a new implementer with the failing output at the same tier. A verdict that
accepts with notes is a pass. A second failure moves one tier up. A third
stops the run: later items build on this one.

## Tiers and models

The orchestrator runs on the session's own model. The implementer runs on its
task's tier, the verifier one tier above it and never below `standard`, and the
breakdown reviewer on `heavy`. The model for each tier comes from `autopilot` →
`<harness>.<tier>` in `project.yml`; a tier it leaves out takes the default:

{{tier-models}}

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
- task · 04/01 · light · light · 3f2c1ab
- task · 04/02 · standard · standard, standard, heavy · 9e1d0c4
- person · 04/02 · open the menu on a phone and check it folds
- note · 04/03 · README.md:58 says Retry always reruns the export; not when the browser blocks the download
- task · 04/03 · light · light · 7a4e2b0

Run ended 2026-12-05: leave-branches, last branch `feat/05-exports`.
```

A blocker is settled from a terminal or from published documentation where that
is possible. Otherwise take the fallback the blocker names, or the simplest
option, and log which.

A `note` line carries a verifier's note word for word, with the task it came
from. It is the only record of a sentence the user may want to fix, so write it
even when the task is then sent back for another reason.

## Resuming

Invoked on a brief whose log has no `Run ended` line, read the log and
`git log`, and carry on at the first task with no commit. Never redo a committed
task. Uncommitted work left by a stopped task stays: the next implementer starts
from it, with the last failing output.

## When the run stops early

Only for these:

- the third failure of one task;
- a tool the work cannot go on without;
- a hook that refuses an action, where the honest fix is not obvious.

Log the reason as `Run stopped <date>: …`, leave the working tree as it is, and
report. Never work around a hook. Never tick a box for work that does not exist.
Never untick, rewrite or delete a ticked box.

## Ending

From the brief's Ending, else `autopilot` → `ending`:

- **`leave-branches`** (default) — commit the brief and its run log on the last
  branch, and stop. The stack of branches stays unmerged for the user.
- **`fast-forward`** — commit what is left with `/msg-commit`, unattended and
  limited to this run's files. Then check out the target and merge the last
  branch with `--ff-only`. If the acceptance hook refuses, stop with what it
  printed.

No ending pushes, opens a pull request, deletes a branch or retires a breakdown.

## Report

Short: what each item became and its branch; each task with its tier, attempts
and commit; every decision taken in the user's place; every blocker; every
skipped check; every verifier note, as the run log holds it. Then **checks
that need a person**, as one list — with `autopilot` → `manualChecks` at
`report`, the default, none of them is in a task file, so this list is the only
place they are.

The last line of the run is the brief's Status update and the rating question,
as `/msg-write-prompt` describes them.
