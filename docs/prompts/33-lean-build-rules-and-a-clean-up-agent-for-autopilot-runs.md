# Goal: Make an autopilot run build lean — tests only for behaviour, few comments and documents, no edit that is not needed — and clean up after each roadmap item

**Status:** executed on 2026-12-18
**Rating:** —
**Run:** sequential — run first; 34 edits some of the same files

## Context

`msg-autopilot` builds roadmap items with nobody watching. `msg-implementer`
writes each task, the main session checks it, `msg-verifier` judges it, and the
task is committed.

On 2026-12-17 a run in another project built five roadmap items for a change
that was meant to be small: a form's pickers stop reading option lists copied
into the config and ask for their options while the form is on screen. The pull
request was 38 files, 2,759 lines added and 1,618 removed. Production code was
611 of the added lines. Tests were 1,841, two thirds of everything added. The
user could not review it.

A clean-up by hand the next day removed about 1,000 added lines and changed no
production code. Every check still passed. What was removed:

- **Tests that read text.** Five test files, 416 lines, read a markdown file or
  a config file, or searched the source for old names. Examples: a decision
  record "ends with a note holding the date 2026-12-17"; a notes file "has a
  part called Lookup sources and none called Dynamic lookups"; "no file names
  the removed function".
- **Tests of fake data.** 106 lines tested the fixtures that the other tests
  use.
- **The same behaviour proven several times.** One component test file had 29
  tests and 12 were enough. The rest tested what the search library does, small
  variations of one prop, a retry path, or a state that a form-level test
  already proved.
- **Edits to text that was still true.** Twelve input descriptions were
  reworded, and their `updated_at` dates changed with them, in two config
  files.
- **A document rewritten whole.** A part of a notes file was replaced. A dozen
  dated decisions that had nothing to do with the change were lost with it.
  Putting it back and editing 17 lines was enough.
- **A document nobody asked for.** A 50-line hand-off note for another team,
  with an 81-line test of its wording.
- **Comments that point nowhere.** Code comments cited rule numbers and roadmap
  item numbers from planning documents that are not in the repository's
  history, so a reviewer cannot follow them.

Nothing in the templates asks for this by name. It adds up from these lines:

- `templates/skills/msg-roadmap-task-breakdown/SKILL.md` — "Write them so a
  passing test can be pointed at each one", for every criterion. A
  documentation task's criteria each get "a short test that reads the
  document". `(manual)` "must be rare". The task files of that run carried
  criteria such as "`(integration)` a search for the old names finds nothing"
  and "`(unit)` the record ends with a dated note", and each became a test
  file.
- `templates/skills/msg-roadmap-task-review/SKILL.md` — "Under 3 usually means
  behaviors are missing — add them", and "whatever the project's rule docs make
  non-negotiable … must be asserted by a criterion". Both push the count of
  criteria up.
- `templates/agents/msg-implementer.md` — "Write the test for each acceptance
  criterion before its code" and "Tick a box only when a passing test backs
  it".
- `templates/agents/msg-verifier.md` — "For each acceptance criterion, find the
  test that backs it", and a ticked box with no test behind it is a finding.
- No template says anything about comments, or about leaving text alone that
  is still true.

Prompt 32 made a documentation task lighter, but it kept a test behind each of
its criteria.

**What the user decided:**

1. **Tests are for behaviour only.** A criterion gets a test only when it
   states something the running code does. A criterion about a document, about
   text in a config file, about code that was removed, or about fixtures is
   checked by reading the diff. No test is written for it.
2. **Over-building never sends a task back.** Extra tests, comments, a
   document nobody asked for, an edit to text that did not need it: the
   verifier notes each one, the orchestrator writes the notes to the run log,
   and the task is committed.
3. **A clean-up agent runs after each roadmap item.** When the item's last task
   is committed, a new agent is given that item's notes and its diff. It
   decides what the item really does not need, and removes it. The checks run
   again. The result is one clean-up commit on the item's branch, before the
   next item starts.
4. **These rules hold for every run.** They are not a setting.

**What to change, as a starting point.** Read the templates first and adjust
this where the text points another way:

- `msg-roadmap-task-breakdown` — tell two kinds of criteria apart. A behaviour
  criterion keeps its test level. A criterion that is not about behaviour gets
  a level of its own, checked by reading the diff or by running one command
  once, with no test. Pick a short name for that level. A documentation task's
  criteria take it. A task plans no new document unless the item names who
  reads it. No Technical details bullet asks for text to be reworded.
- `msg-roadmap-task-review` — a criterion that is not about behaviour but
  carries a test level is a gap. Stop it from adding criteria only to reach a
  count.
- `msg-implementer` — a test for each behaviour criterion, at the lowest level
  that proves it, and no other test. No test of fixtures, of text in a document
  or a config file, of a name being gone, or of what a library does. A
  read-checked box is ticked after checking it. A comment only where the code
  cannot say why, and never one that cites a roadmap item, a task or a rule
  number. Text that is still true stays as it is: descriptions, dates, wording.
  A document is edited line by line, never rewritten by part. No new document
  unless a criterion names it.
- `msg-verifier` — behaviour criteria are judged as today. A read-checked
  criterion is judged by reading the diff. A new line in the Answer block
  reports each piece of over-building, for any kind of task, and never decides
  the verdict. A ticked read-checked box with no test behind it is not a
  finding.
- A new role agent under `templates/agents/`, named in line with the other
  three, for the clean-up. It is given the item number, the item's notes from
  the run log, the item's diff and the guardrails. A note can be wrong, so it
  judges each one: it removes what the item does not need and keeps what it
  does, and its report lists both with one line of why. Register it wherever
  the three existing agents are registered (`src/core/templates.ts` and the
  tests that list them).
- `msg-autopilot` — in "One task", write the verifier's over-building notes to
  the run log for every task. In "The loop", add the clean-up step after the
  item's last task: spawn the clean-up agent, run the checks and the roadmap
  sync, commit once, log one line. Say what happens when the checks fail after
  a clean-up: send it back once with the failing output, and after a second
  failure keep the item as it was before the clean-up, log it, and go on. Add
  the clean-up to "The run log" example, to "Resuming" and to "Report".
- Any other place under `templates/` that states "a passing automated test
  backs each criterion". Search for it and bring it in line.

## Constraints

1. A behaviour criterion stays as strict as today: its test is written first,
   and the verifier checks that the test fails without the change.
2. The lean rules hold for every run. Add no key to `project.yml` and no
   setting to the brief for them.
3. Over-building never rejects a task and never counts toward the three
   failures that stop a run. The verifier's `outside` line still rejects work
   that belongs to another task and a change in behaviour that no criterion
   asks for.
4. The clean-up only removes. It adds no behaviour, and every check that passed
   before it passes after it.
5. The clean-up agent never removes the only test behind a behaviour
   criterion, and never unticks, rewrites or deletes a ticked box, in a task
   file or in `test-script.md`.
6. A failed clean-up never stops the run.
7. Notes are never lost: each one reaches the run log and the final report,
   with what the clean-up did about it.
8. The rest of prompt 32 stays: a documentation task is held to its criteria,
   and a sentence that is plainly wrong for everyone still rejects it.
9. Change the templates under `templates/`, and `src/` only where the new
   agent has to be registered. Keep the tests under `test/` passing; where a
   test reads the text of a template you change, update it in the same commit.
   Do not edit the copies installed in other projects.
10. Keep the role agents and the skills free of anything one harness only has,
    as the existing templates are.

## Tone

Direct, clear, avoiding jargon, explaining like a teacher addressing a
beginner. Match the voice of the templates being edited: short sentences, a
rule followed by its reason.

## Output

Edits to the two roadmap skills, the three role agents, `msg-autopilot`, and
the tests that read them. One new agent template with its registration. No new
skill.
