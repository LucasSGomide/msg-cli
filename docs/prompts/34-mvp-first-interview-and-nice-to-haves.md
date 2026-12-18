# Goal: Make the interview target MVP — ask first whether to focus on MVP, split must-haves from nice-to-haves, and offer extras by least effort and most value once the scope is set

**Status:** executed on 2026-12-18
**Rating:** —
**Run:** sequential — depends on 33

## Context

`msg-autopilot` starts a run from an interview: `/msg-brainstorm`, then
`/msg-grill-me` at `high` effort, then a brief the user approves. The same
skills, and the roadmap skills after them, are also run by hand.

Today nothing in that interview ranks what is asked for. The grill walks every
branch and is told to "decide enough that `/msg-pre-roadmap` and
`/msg-roadmap-plan-item` can answer every question from the brief alone", so
every state, every edge and every document that comes up lands in the scope.
The run then builds all of it. On 2026-12-17 a run in another project turned a
change that was meant to be small into five roadmap items and a pull request
the user could not review (prompt 33 has the numbers).

The user wants the opposite order: build the smallest thing that works, fast,
then improve it in later sessions.

**What the user decided:**

1. **The first question of the interview is "Do you want to focus on MVP?"**,
   with yes as the recommended answer.
2. **With yes, the agent sorts before it asks.** It investigates the idea and
   the repository, and separates what is a must from what is nice to have.
   Every question after that recommends the MVP option, and says in plain words
   that it is the MVP option. The user is never left to guess which answer
   keeps the scope small.
3. **Extras are offered once, at the end.** When the scope is set, the agent
   asks whether the scope is enough or the user wants to add to it. It offers
   the nice-to-haves that were set aside during the interview, plus its own
   suggestions. They are ordered by least effort to add and most value for the
   application and its users, and each one carries a line for its effort and a
   line for its value. The user picks any of them, or none.
4. **What is not picked stays in the brief, under `## Nice to haves`**, with
   its effort and value lines. Not "Later": the user may build only a few of
   them, or none.
5. **A later session builds on the MVP.** `/msg-autopilot` on a brief whose run
   has ended offers that brief's nice-to-haves again, in the same order. What
   the user picks becomes the scope of a new brief with its own number. What is
   still not picked is carried into the new brief's `## Nice to haves`.
6. **With no, the full scope is built as today.** Nothing is sorted and no
   extras are offered. The lean build rules of prompt 33 hold either way.
7. **The skills run by hand ask too**: `msg-brainstorm`, `msg-grill-me`,
   `msg-pre-roadmap`, `msg-roadmap-plan-item`, `msg-roadmap-task-breakdown` and
   `msg-roadmap-task-review`.

**What to change, as a starting point.** Read the templates first and adjust
this where the text points another way:

- `templates/skills/msg-autopilot/SKILL.md`, "Intake" — the MVP question comes
  first, before the idea is explored. Tell `/msg-brainstorm` and
  `/msg-grill-me` the answer in so many words. In the features branch of the
  grill, decide the behaviour, the screens and the errors of the must-haves
  only; a nice-to-have gets one line. Add the extras offer as its own step,
  after the grill and before the brief is written. In "Invocation", describe
  the later session on a finished brief, and ask the MVP question on the
  `/msg-autopilot 04 05` path as well.
- `templates/skills/msg-autopilot/brief-template.md` — a line that records the
  answer, and a `## Nice to haves` section. "Not in this run" stays for what is
  deliberately left out and not on offer.
- `msg-brainstorm` and `msg-grill-me` — when the target is MVP, the recommended
  option of each question is the one that keeps the scope smallest and still
  does the job, and its label says so. What the user sets aside is collected
  and handed back to the caller in the skill's output.
- `msg-pre-roadmap` and `msg-roadmap-plan-item` — record only the must-haves as
  requirements and as the item. Their "When run unattended" parts read the
  target from the brief, and "the simplest option" becomes, for an MVP run,
  the smallest option that still meets the must-haves.
- `msg-roadmap-task-breakdown` and `msg-roadmap-task-review` — in an MVP run, no
  task and no criterion is written for a nice-to-have, and the review's
  "missing slices" and "user experience coverage" classes do not pull one back
  in.
- **Asking once.** A skill run by hand asks the MVP question as its first
  question. A skill called by another skill, or by `msg-autopilot`, is told the
  answer and does not ask again: `msg-pre-roadmap` calls `msg-brainstorm` and
  `msg-grill-me`, and the user must not be asked three times.
- **Open point, decide it and say what you chose:** where a skill run by hand,
  with no brief, keeps the nice-to-haves. The simplest place is a
  `## Nice to haves` part in the document that skill already writes.
- A working line for the sort, to adjust: a must is something without which
  the feature does not do its job for the person it is for. Everything else is
  nice to have.

## Constraints

1. The MVP question is the first question asked, and yes is its recommended
   answer.
2. In an MVP interview every recommended option is the MVP option, and its
   label says so.
3. Extras are offered once, after the scope is set and before the brief is
   approved. Never in the middle of the interview.
4. The offer is ordered by least effort and most value, and each extra shows
   both.
5. The section is called `## Nice to haves`. What is not picked is never
   dropped: it stays there with its effort and value.
6. The question is asked once per conversation. A skill that was told the
   answer does not ask.
7. A run builds no nice-to-have the user did not pick, and never drops a
   must-have to make the scope smaller.
8. Answering no changes nothing about how the scope is built today.
9. This prompt does not change the lean build rules of prompt 33. Run it after
   33, on the templates as 33 left them.
10. Change the templates under `templates/` only, and keep the tests under
    `test/` passing; where a test reads the text of a template you change,
    update it in the same commit. Do not edit the copies installed in other
    projects.
11. Keep the skills free of anything one harness only has, as the existing
    templates are.

## Tone

Direct, clear, avoiding jargon, explaining like a teacher addressing a
beginner. Match the voice of the templates being edited: short sentences, a
rule followed by its reason.

## Output

Edits to `msg-autopilot`, its brief template, the six skills named above, and
the tests that read them. No new skill and no new agent.
