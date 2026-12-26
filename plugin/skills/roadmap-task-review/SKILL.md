---
name: roadmap-task-review
description: Audit an existing task breakdown against its roadmap item and fix the gaps in place. Use after a breakdown is written, when the user says "review the breakdown", "find gaps in the plan", "did we miss anything", or before starting work on a task folder.
---

# Review a task breakdown

`/msg:roadmap-task-breakdown` writes the plan. This skill checks whether that plan
actually covers the roadmap item, and **applies the fixes itself**. It is not a
planning conversation — it reads, decides, edits, and reports.

**Find the project folder first.** The planning documents are in a home, a git
repository of the user's own, and not in the code repository. The session
context names the project folder on its `Project folder:` line. When the context
does not hold it, run `msg where`, which prints it. When `msg where` refuses,
stop, repeat its error line and write nothing.

`project.yml` and every planning path this skill names are inside the project
folder. "The repository" means the code repository, where code, a `package.json`
or a served API description is read.

**Then read `project.yml`** for the folders and the area vocabulary. If the
project folder has no `project.yml`, stop and say so.

**Write a path to code from the code repository's root**, in a `file:line` and
anywhere else the document cites code: the two no longer share a folder. A link
between two planning documents stays relative.

Invocation: `/msg:roadmap-task-review 04` — the roadmap item number, or the task
folder name. Bare invocation with exactly one task folder present reviews that
one; with several, ask which.

---

## What is read

1. The roadmap item folder's `README.md`, in full.
2. Every numbered task file in the task folder.
3. The roadmap item folder's `openapi.json`, `sequence-diagrams.md` and
   `wireframes/`, when they exist.
4. The rule docs named by `project.yml` for the areas the tasks cite — and the
   Design doc whenever any task is `front-end` or `full-stack`.

Do not preload rule docs for areas no task touches.

## The write barrier

A task file with **any** `- [x]` is read-only. Work has started against those
criteria; rewriting them invalidates finished work.

- Tasks with zero ticked boxes: edit freely.
- Tasks with any ticked box: report the gap under **Not applied**, never edit.
- New tasks: append at the next free number. Never renumber, never reuse a
  number, never delete a task file.

Ticked checkboxes are sacred — no path through this skill removes or rewrites one.

## MVP focus

An MVP is the smallest version of the item that still does its job. Building it
first keeps the work small enough to review. The rest can be added in a later
session.

**Ask first, once.** Run by hand, the first thing you do is ask "Do you want to
focus on MVP?", with one `AskUserQuestion` call: yes, marked recommended, or
no. Do not ask it when the caller told you the answer in so many words, or when
the user already answered it earlier in this conversation. Given a brief, as
`msg:breakdown-reviewer` is, read the answer from its `**Focus:**` line; a
brief with no such line is full scope.

**With no**, nothing in this section applies. Review as always.

**With yes**, a nice-to-have is never a gap. A nice-to-have is anything under a
`## Nice to haves` heading, in the item's `README.md` or in the brief. It was
set aside on purpose, so a review that pulls one back in builds what the user
did not pick:

- **Missing slices** — write no task for a nice-to-have, and fold none into a
  task.
- **User experience coverage** — a screen, a state or a flow step that only a
  nice-to-have needs is not a missing bullet, and gets no wireframe.
- **Criteria** — add no criterion for a nice-to-have, and none for a case that
  neither the item nor a rule doc names.

Everything the item's User Experience and Technical Details commit to is a
must, and is checked as always. Never drop one to make the breakdown smaller.

---

## Gap classes

Exactly four. Slicing shape and dependency ordering are **out of scope** — do not
flag a task for being layer-sliced, mis-sized, or wrongly ordered, and do not
rewrite an existing `Depends on`.

### 1. Fidelity to the roadmap

The parent is not read again at implementation time, so anything dropped in the
breakdown is lost.

- Walk every action the parent's `### Back-end` and `### Front-end` prose spells
  out. Each must appear in at least one task's Technical details, verbatim or
  narrowed to that slice. An action in no task is a gap, and actions landing out
  of order across tasks is a gap too — the parent's prose implies a sequence for
  a reason.
- Walk every area the parent's `### Back-end` and `### Front-end` prose
  describes. Each names a rule doc some task must obey; an area no task carries
  in its `Scope` is a gap.
- Same for **Technical References** — each must be cited by the task it bears on.
- A sentence reworded into something weaker or ambiguous is a gap; restore the
  parent's wording.
- An endpoint the item's tasks implement that has no matching path in
  `docs/roadmap/NN-slug/openapi.json` is a gap — the request and response shapes
  were left to be re-derived at implementation time, once by the implementer and
  again by the caller. Fill it by running `/msg:api-contracts` against the item.
- A **new route** the item's tasks add — a path + method the application does
  not serve yet — with no block in `docs/roadmap/NN-slug/sequence-diagrams.md`
  is a gap: the request path was left to be re-derived. Fill it by running
  `/msg:sequence-diagrams` against the item.
- A slice that only touches migrations, seeders, mappers, config or an internal
  refactor needs neither a diagram nor a contract.
- A block in the item's `sequence-diagrams.md` with no **Architecture rules**
  list under it is a gap — restore the rule numbers from the `back-end` area's
  doc.

### 2. User experience coverage

Only when the parent has a `## User Experience` section.

- Every parent UX bullet must appear in at least one `front-end` or `full-stack`
  task's `## User experience`. A bullet in no task is a screen detail that will
  not get built.
- A `front-end` or `full-stack` task with **no** `## User experience` section is a
  gap. Narrow the parent's bullets into it.
- A `**Pattern**` bullet that lost its citation on the way down is a gap — restore
  the design-doc rule number or `file:line`.
- A `back-end` task carrying a UX section is a gap the other way. Remove it.
- A screen the item's `## User Experience` describes with no file under the item
  folder's `wireframes/` is a gap. Fill it by running `/msg:wireframes` against
  the item.
- A `front-end` or `full-stack` task that renders a screen but whose
  `## References` does not link the item folder's `wireframes/` is a gap — add
  the link.
- A wireframe file under the item folder's `wireframes/` with no **Design rules**
  list under it is a gap — restore the rule numbers from the Design doc.

If the item's Technical Details has a `### Front-end` half but the item's
`README.md` has **no** `## User Experience` section at all, that is the breakdown
skill's backfill step having been skipped. Say so and stop — writing one here
would be planning a screen the user never saw a question about.

### 3. Criteria and tier quality

Criteria are the deliverable and the TDD red phase. The tier picks the model
that builds them.

- Every criterion carries a level: `(unit)` · `(integration)` · `(e2e)` ·
  `(manual)` · `(read)`. Missing level is a gap — infer the right one from what
  it asserts.
- A criterion that is not about behaviour but carries a test level is a gap:
  one about what a document says, text in a config file, code that was removed,
  or fixtures. Rewrite its level to `(read)`. Left alone, it becomes a test
  file that reads text.
- `(read)` on something the running code does is a gap the other way. Rewrite
  it at the test level that proves it.
- `(manual)` on anything testable is a gap. Rewrite it at the level that can prove
  it. `(manual)` is legitimate only where the container or harness genuinely
  cannot reach — say why in one line beside it.
- A behaviour criterion that is not a single observable behavior is a gap.
- 3–10 criteria per task. Under 3, look for a behaviour the parent commits to
  that no criterion states, and add it. **Never add a criterion only to reach
  the count**: each one is work to build and to review, so a task with two true
  criteria beats one with a third made up.
  **Over 10 means the slice is really two tasks: stop and ask**, since splitting
  is out of scope here.
- Every **States** bullet in a task's UX section needs a criterion proving it.
- Whatever the project's rule docs make non-negotiable for the areas a slice
  touches must be asserted by a criterion, where the rule is about what the
  running code does. A rule about how the code is written needs no criterion.
- Every task carries a `**Tier:**` line with one line of why. A missing line is
  a gap — infer the tier from the rubric in `/msg:roadmap-task-breakdown` and
  write it. A tier the rubric contradicts is a gap too: work that crosses areas,
  sets a pattern, touches security or concurrency, or has an open blocker is
  `heavy`; mechanical work with no decision left is `light`. Correct it.

### 4. Missing slices

Something the roadmap item commits to that no task covers.

- Derive it only from the parent doc — never from what would be "nice to have".
- Prefer folding the orphan into an existing untouched task. Write a new task file
  only when it cannot fit one without breaking the criteria cap or the
  vertical-slice rule.
- **Stop and ask** before writing a new task file if it would push the folder over
  8 tasks.

---

## After applying

1. Run `/msg:roadmap-sync` — new tasks and new criteria change the counts, and it
   is the only thing that writes those tables.
2. Do not touch roadmap statuses yourself. Review changes no checkbox, so no
   status moves.
3. **Commit**, as "Commit what you wrote" below says.

## Report

One table, newest gap class first. No prose walkthrough, no restating what the
tasks now say.

```
Reviewed 04-capture-ingestion — 6 tasks, 9 gaps applied, 1 not applied.

  fidelity   03  "fx events keyed by effect id" was dropped from the parent
  ux         05  front-end task had no User experience section
  ux         06  front-end task renders a screen, References didn't link the item's wireframes/
  fidelity   04  new route POST /captures had no block in the item's sequence-diagrams.md
  fidelity   04  POST /captures had no path in the item's openapi.json
  fidelity   02  PATCH /captures endpoint had no path in the item's openapi.json
  criteria   05  two criteria had no test level → (e2e)
  criteria   06  "README.md names the export command" carried (unit) → (read)
  tier       03  sets the error-mapping pattern every route copies → heavy
  missing    07  new task: capture deletion — parent commits to it, no task covered it

  not applied  02  gotcha not asserted — task has ticked boxes, fix by hand
```

Each line is `class · task · what the gap was`. The "why it happened" is the gap
itself — do not add a paragraph explaining it.

If nothing is found, say so in one line.

## Rules

- Apply first, report after. Never present findings for approval.
- Only stop to ask when a rule above says so: the MVP question, criteria over
  cap, folder over 8 tasks, a missing parent UX section, or a bare invocation
  with several folders.
- Never edit a task file that has a ticked box — that includes adding a missing
  `## References` link to the item folder's `openapi.json`, `sequence-diagrams.md`
  or `wireframes/`. Report the gap under **Not applied** and leave the file
  alone.
- Never renumber, delete, or merge a task.
- Never invent scope the roadmap item does not commit to.

## Commit what you wrote

End by committing, in the home, the documents this skill wrote.

- **When the caller said the run is unattended, do not commit.** The caller
  does.
- **Commit on the branch the home is on.** Never push, and never create a branch
  there.
- **Stage only the paths this skill wrote**: the task files it edited or
  added, what it edited itself in the roadmap item folder, and the tables
  `msg sync` rewrote. Never stage a file it did not write. Name the paths in both
  commands, so other changes in the home stay as they are, staged ones included:

  ```sh
  git -C "<project folder>" add -- <paths>
  git -C "<project folder>" commit -m "<type>: summary" -- <paths>
  ```

- **Write the message as `<type>: summary`**, such as `docs: <what was
  recorded>`.
- **Set no name, email or author.** The home's own git settings carry the
  identity.
- **When the commit fails**, print git's message and leave the files as they are.

`/msg:roadmap-sync`, `/msg:api-contracts`, `/msg:sequence-diagrams` and
`/msg:wireframes` each commit their own paths. When the run is unattended, tell
each one so in so many words, so it leaves the commit to the caller. Commit what
is left of the paths above last.
