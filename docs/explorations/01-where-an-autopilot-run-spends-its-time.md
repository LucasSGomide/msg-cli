# 01 — Where an autopilot run spends its time

**Verdict:** viable, not yet spiked · **Written:** 2026-12-13

## Context

`msg-autopilot` finished a four-item run in another project: 23 tasks, 19 that
changed code and 4 that described the item in the project's README. The run
worked, and the user found it too slow. This document measures where the time
went and ranks the steps, so a later prompt can make the autopilot spend less
and keep its attention on what matters: the code, and whether it meets every
acceptance criterion.

## How it was measured

- **Agent time and tokens** come from the 84 completion notices of the
  sub-agents the run started (implementers, verifiers, breakdown reviewers).
  Each notice gives minutes and tokens. A verifier that was resumed reports its
  tokens as a running total, so only the increase is counted.
- **Orchestrator time** is the time between one agent ending and the next one
  starting, with one 11-hour pause left out (a usage limit, not the
  autopilot's doing).
- **Not measured:** the orchestrator's own tokens, and how an implementer
  splits its time between code, tests and the hand-run test script. Rows that
  depend on those say so.

**Totals:** 725 agent minutes and 12.0 million sub-agent tokens, plus about 124
orchestrator minutes between agents. That is about 14 working hours.

**What the run produced:** about 10,600 lines of source, configuration and
assets; 17,300 lines of code tests; 1,000 lines of README; 5,300 lines of tests
that hold the README against the code; 5,700 lines of planning documents; and a
run log of 688 lines (104 decisions, 62 notes, 27 checks for a person).

## Ranking

From most time for least building gain (rank 1) to least time for most gain.
"Share" is of the 725 agent minutes.

| Rank | Step | Runs | Minutes | Share | Tokens | Building gain |
| ---- | ---- | ---- | ------- | ----- | ------ | ------------- |
| 1 | README tasks, second round and later | 12 | 93 | 13% | 1.5M | None. No source line changed, and the criteria already passed in nearly every round |
| 2 | README tasks, first round | 8 | 113 | 16% | 1.8M | Low. The README is wanted; the 5 lines of test per README line are not |
| 3 | Code tasks, second round and later | 22 | 92 | 13% | 1.9M | Mixed. Some rounds fixed a real defect; many fixed a sentence of the task file that no test held |
| 4 | The hand-run test script, written and re-run for every task | — | not measured | — | — | Low. Most steps re-run a test the suite already runs |
| 5 | Orchestrator work between agents | 82 gaps | 124 | (+17%) | not measured | Low to medium. Needed checks and commits, plus long prompts, long reports and a long log |
| 6 | Code tasks, first verification | 19 | 125 | 17% | 2.3M | Real, and dearer than needed. It is the check of the acceptance criteria |
| 7 | Breakdown review | 4 | 34 | 5% | 0.7M | High for its cost. It removes contradictions before any code exists |
| 8 | Code tasks, first implementation | 19 | 268 | 37% | 3.7M | The build itself |

Ranks 1 to 3 together are 41% of the agent time. The build and its one check of
the criteria (ranks 6 to 8) are 59%.

## What sits behind each rank

**1 and 2 — README tasks (206 minutes, 28%, for 4 of 23 tasks).** A README
task took 51 minutes on average, a code task 26. All four were rejected at
least once, seven rejections in all, and in nearly every round all criteria
passed. Three things caused it:

- The task files promised that a test holds every sentence of the README.
- The verifier was asked to find any input in which a README sentence is false.
- Every rejection counted toward the three failures that stop a run.

The user's answer when asked: the README is there to know what was built, and
it need not be perfect. Prompt 32 in this repository already covers this.

**3 — Later rounds of code tasks (92 minutes, 13%).** 9 of 19 code tasks went
back at least once; one was rejected four times and stopped the run after
the third. Where the
run log says why, the usual reason is not a failed criterion. It is a sentence
of the task file's Technical details with no test, or a test that would also
pass on wrong code. Two habits fed this:

- Task files with eight dense Technical details bullets that make absolute
  promises ("never", "only") without saying where the promise ends.
- A verifier prompt, written by the orchestrator, that added "every sentence of
  the task file must have a test" on top of the agent's own brief.

**4 — The test script.** Every task appends steps to `test-script.md`, runs
them and ticks them, and the verifier runs them again. In this run most steps
were `vitest -t "<name>"` or a `grep` of the build. Ticked steps may never be
edited, so a step that went stale needed a replacement step and a note. The
time is inside the implementer and verifier rows and cannot be split out.

**5 — Orchestrator overhead (124 minutes).** Median gap 0.9 minutes, but 82 of
them. Inside it: the full build, test, typecheck and check commands, run a
third time after the implementer ran them and before the verifier runs them
again; a prompt of about a hundred lines per agent; a log line per decision. The
larger cost is not in the minutes: each agent reports sentence by sentence,
because it was asked to, and every report lands in the orchestrator's context,
which was summarised several times during the run.

**6 — First verification of code tasks (125 minutes, 17%).** The verifier ran
on the `heavy` tier for all 23 tasks, proved each criterion by changing the code
in a scratch copy, and re-ran every check and every test-script step. The
`heavy` tier is the skill's own rule: the verifier runs one tier above the
implementer, so a `standard` task and a `heavy` task both get the dearest
model. Proving by changing the code was the orchestrator's addition.

**7 — Breakdown review (34 minutes, 5%).** On the last item it found 34 gaps,
among them two tasks that both claimed the Escape key and a bar that would have
pushed the page off the screen. Two of that item's three code tasks then
passed verification the first time. Cheap, and it pays back in rank 3.

**8 — First implementation (268 minutes, 37%).** 14 minutes a task on average.
About 1.6 lines of test per line of source, part of it driven by rank 3's
"a test for every sentence".

## Levers, in the order of the ranking

1. **Documentation tasks:** hold them to their criteria; a sentence that is not
   perfect is a note. One round at most. (Prompt 32.)
2. **Documentation tasks:** a few criteria about what a reader must find; no
   test per sentence; write short.
3. **Code tasks:** the verifier rejects for a failed criterion or a broken
   guardrail; everything else is a `note` line that goes to the report. A task
   file says plainly what is out of scope, and its Technical details describe
   the approach instead of making promises that each need a test.
4. **Test script:** keep it for what only a person or a real environment can
   show (a server that starts, a page that loads); drop steps that re-run the
   suite. Or write it once per item, at the end, not once per task.
5. **Orchestrator:** run each check command once per task, not three times
   (the implementer's run is not trusted, so drop the orchestrator's or the
   verifier's). Ask agents for a short report in a fixed shape. Log decisions,
   not every observation.
6. **Verification:** consider the task's own tier for the verifier, and the
   tier above only after a rejection. Prove a criterion by reading the test
   against the diff and running it; change the code only where reading leaves
   doubt.
7. **Breakdown review:** keep it. Point it at contradictions between tasks and
   at promises nobody could test, since those are what come back later.
8. **Implementation:** nothing to cut. A leaner task file (lever 3) shortens it
   by itself.

## Limits of this exploration

- One run, in one project, with one orchestrator's habits. Some of the cost is
  that orchestrator's own additions to the prompts, not the templates.
- The run's project tests its README by its own rule, which made ranks 1 and 2
  worse than they would be elsewhere.
- Whether a later round fixed a real defect was not classified task by task.
  The run log of that project has each case.
- Nothing here was tried. The levers are untested ideas.

## Findings

- In a 23-task run, 41% of the agent time went to steps that did not change
  what was built: README tasks (28%) and second or later rounds of code tasks
  (13%).
- The four README tasks cost twice as much each as a code task and were
  rejected seven times, almost always with every criterion passing.
- Most rejections of code tasks were for a task-file sentence with no test,
  not for a failed acceptance criterion.
- Verification ran on the top tier for every task, as the skill's rule gives
  for `standard` and `heavy` tasks, and repeated checks that had already run
  twice.
- The breakdown review took 5% of the time and removed problems that would
  have cost more later; it is the step to keep as it is.
- The cheapest large saving is a narrower rule for what rejects a task: a
  failed criterion or a broken guardrail, with everything else as a note.
