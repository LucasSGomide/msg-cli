# Goal: Hold a documentation task of an autopilot run to its acceptance criteria only, so a README no longer goes back and forth over sentences that are not perfect

**Status:** executed on 2026-12-14
**Rating:** —

## Context

`msg-autopilot` builds roadmap items with nobody watching. Each task is written
by `msg-implementer`, checked by the main session and judged by `msg-verifier`,
and a task that fails three times stops the run. The templates treat every task
the same way, whether it changes code or only a document.

In a four-item run in another project, the last task of each item described in
the project's README what the item had built. Those README tasks were by far
the slowest part of the run:

- The README task of each of the first three items was sent back by the
  verifier, the third one three times in a row. In almost every round all of
  its acceptance criteria passed. The rejection was for a README sentence that
  was true in the usual case and false in a rare one, for example what a button
  does when a built-in of the host program fails.
- Each round cost 30 to 40 minutes: a new implementer, the checks, and a
  verifier that proves things by changing the code.
- The documents grew to match. One README part of about 150 lines came with
  about 1,100 lines of tests that hold each sentence against the code, and
  another part ran to about 190 lines because every exception had to be spelled
  out.
- In the same run, code tasks of the `heavy` tier passed verification the first
  time.

Nothing in the templates asks for this by name. It came from three places that
add up: `msg-roadmap-task-breakdown` gives a document the same kind of criteria
as code, so the task file promised that a test holds every sentence;
`msg-verifier` rejects "when any criterion fails or any finding stands", with no
line for a remark that should not decide the verdict; and `msg-autopilot` counts
every rejection toward the three failures that stop a run.

The user's decision, in their words: "The most important thing is to make sure
the acceptance criteria is matched, the readme is mostly something for me to
know what was implemented. no need to be perfect."

**What to change, as a starting point.** Read the three templates first and
adjust this where the text points another way:

- `templates/skills/msg-roadmap-task-breakdown/SKILL.md` — say what a
  documentation task is (a task whose change is documents only: a README, a
  guide, a changelog) and how its criteria are written: a few, each one thing a
  reader must be able to find in the document, such as a part that exists, a
  command, or a label quoted as the code spells it. No criterion and no
  Technical details bullet asks for a test per sentence. Say what is out of
  scope by default: failure paths of things the project does not own.
- `templates/agents/msg-implementer.md` — for a documentation task, write
  short: what was built and how to use it, in the usual case. Add a test only
  where a criterion needs one.
- `templates/agents/msg-verifier.md` — for a documentation task, judge the
  acceptance criteria and the guardrails. A sentence that is imprecise, or
  false in a case the verifier had to construct, is reported on a new `note`
  line and does not decide the verdict. Add the `note` line to the Answer
  block, and say which lines still mean `reject`.
- `templates/skills/msg-autopilot/SKILL.md` — in "One task" and "The run log":
  the orchestrator writes a verifier's notes to the run log for the user and
  commits the task; a documentation task is not sent back for a note. Tell the
  orchestrator not to add its own stricter demands to a documentation task's
  verifier prompt.

## Constraints

1. Acceptance criteria stay strict for every task, documentation included: a
   failed criterion, a ticked box with no test behind it, or a broken guardrail
   or rule still rejects the task.
2. Only documentation tasks get the lighter treatment. A task that changes
   code is judged as it is today, even when it also touches a document.
3. A documentation task must still be true about what it does describe in the
   usual case. The verifier rejects a sentence that is plainly wrong for
   everyone, such as a command that does not exist; it notes a sentence that is
   wrong only in a rare case.
4. Notes are never lost: each one reaches the run log and the final report, so
   the user can decide later.
5. Change the templates under `templates/` only, and keep the tests under
   `test/` passing; where a test reads the text of a template you change,
   update it in the same commit. Do not edit the copies installed in other
   projects.
6. Keep the three role agents and the skill free of anything one harness only
   has, as the existing templates are.

## Tone

Direct, clear, avoiding jargon, explaining like a teacher addressing a
beginner. Match the voice of the templates being edited: short sentences, a
rule followed by its reason.

## Output

Edits to the four template files named above and to the tests that read them.
No new skill, no new agent, and no new key in `project.yml` unless the three
templates cannot carry the rule without one; if you add one, say why.
