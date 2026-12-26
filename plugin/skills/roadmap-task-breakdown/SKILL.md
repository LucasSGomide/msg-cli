---
name: roadmap-task-breakdown
description: Break a roadmap item into implementable task files under the tasks folder. Use when the user is about to start a roadmap item, says "break this down", "split into tasks", or asks how to slice an item into commits.
---

# Break a roadmap item into tasks

A roadmap item is a commitment. A task is a **shippable vertical slice** — the
smallest change that leaves the repo green and coherent, sized so one agent
session finishes it without compaction. One task, one commit.

The task file is the whole brief. An agent implementing it works from this file
and the item-folder artifacts its `## References` links — never from the roadmap
item's own prose.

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

Invocation: `/msg:roadmap-task-breakdown 03`. Bare, ask which item.

**This skill writes plans, never status.** Statuses, tables and ordering are
derived — see `/msg:roadmap-sync`, the only thing that writes them.

## Is the item ready?

The item is the whole input. These are the same five tests
`/msg:roadmap-plan-item` applies before it finishes, checked here because a thin
item is invisible once it has been sliced.

1. **Every User Experience behaviour is traceable to a Technical Details
   sentence.**
2. **Every Technical Details sentence names a concrete action on a concrete thing.**
3. **The item's `### Back-end` and `### Front-end` prose each name the rule doc
   for their area**, and any reused pattern cites a numbered design rule.
4. **Blockers are real unknowns, each with a repo reference.**
5. **The estimate is a number.**

Failing 3, 4 or 5 is a fix you can offer to make on the item's `README.md` and
carry on. Failing 1 or 2 means the item is not planned yet: point at
`/msg:roadmap-plan-item` and stop.

## MVP focus

An MVP is the smallest version of the item that still does its job. Building it
first keeps the work small enough to review. The rest can be added in a later
session.

**Ask first, once.** The first question you ask is "Do you want to focus on
MVP?", with one `AskUserQuestion` call: yes, marked recommended, or no. Do not
ask it when the caller told you the answer in so many words, or when the user
already answered it earlier in this conversation.

**With no**, nothing in this section applies. Break the item down as always.

**With yes:**

- **Write no task and no criterion for a nice-to-have.** A nice-to-have is
  anything under a `## Nice to haves` heading, in the item's `README.md` or in
  the brief the caller names. It was set aside on purpose, so a task for it
  builds what the user did not pick.
- **Write no criterion for a case that neither the item nor a rule doc names**:
  an edge, a state or a failure path nobody decided. Each one is more to build
  and more to review.
- **Slice every must-have.** Whatever the item's User Experience and Technical
  Details commit to is a must. Never leave one out to make the breakdown
  smaller.
- **Recommend the MVP option, and say so**, in each question you ask: the one
  that keeps the scope smallest and still does the job, labelled
  `(Recommended — MVP option)`.

## Flow

1. **Guard.** If the item's task folder already exists, **stop**. Print the
   existing task list with progress counts and say the folder must be deleted to
   redo the breakdown. Never overwrite a task file — ticked checkboxes are the
   only state under the docs tree that cannot be reconstructed.
2. **Read the item's `README.md`.** Only that doc. Do not preload the area rule
   docs.
3. **Check it is ready to break down.** See the bar above. If it fails, say which
   test it failed and what is missing, and stop. Do not invent the missing detail
   — an item too vague to slice produces tasks too vague to implement, and the
   vagueness then looks decided.
4. **Check dependencies.** If a dependency is not `done`, say so once and
   continue — not a gate.
5. **Backfill a missing User Experience section.** If the item's Technical
   Details has a `### Front-end` half and the item's `README.md` has no
   `## User Experience` section, it was planned before the section existed. Grill
   briefly for it — Entry, Flow, States, Pattern — and **write it onto the item's
   `README.md`** before slicing. Two or three questions, not a design review.
6. **Propose the slice list, grouped by wave, and stop.** Table only, no files
   written. Name which tasks are parallel and which run alone:

   ```
   Proposed breakdown of roadmap 01 (5 tasks):

     wave 1 — run alone
       01  api package scaffold + config     back-end  heavy     deps: —

     wave 2 — 3 tasks, parallel
       02  postgres compose + drizzle-kit    back-end  standard  deps: 01
       03  reference tables (11)             back-end  light     deps: 01
       04  monster mapper + DAO              back-end  standard  deps: 01

     wave 3 — run alone
       05  capture endpoint                  back-end  standard  deps: 02, 03, 04

   Approve, or tell me what to merge / split / reorder.
   ```

   The user is approving the parallel plan, not just the slice list. A wave
   computed from wrong `Depends on` edges is consistent with those edges, so no
   automated check catches a bad dependency map — this table is the only place
   it is ever caught.

7. **On approval, write the task files and the folder README in one pass.** The
   README is prose plus an empty table — heading row and separator only. The
   prose ends with a `**Waves.**` paragraph stating the grouping in plain words.
   It is hand-written and sync never rewrites it, so it survives every later
   sync:

   ```markdown
   # NN — Roadmap item title

   One or two lines on how this item was sliced. Hand-written; sync never touches it.

   **Waves.** 01 runs alone. 02, 03 and 04 depend only on 01 and touch no
   shared files — safe to run in parallel. 05 needs all three and runs alone.

   | #   | Task | Scope | Depends on | Criteria | Status |
   | --- | ---- | ----- | ---------- | -------- | ------ |
   ```

   The folder ends up holding: this `README.md`, one `NN-slug.md` per task,
   and — created later by the
   implementers, never here — a single `test-script.md`. See "Acceptance: the
   boxes and the test script".

8. **Run `/msg:roadmap-sync`.** It fills that table, adds the tasks README row,
   and moves the roadmap item to `in-progress` once a box is ticked. Never write
   a status or a table row by hand.

9. **Commit**, as "Commit what you wrote" below says.

## When run unattended

This section applies only when the caller says in so many words that the run is
unattended, as `/msg:autopilot` does. Never infer it from anything else: a skill
that guessed it would stop asking a person who is sitting right there.

Unattended, nothing above changes except how questions are answered:

- **Answer each of your own questions** from the brief the caller names, then
  from the repository, then with the simplest option. Never wait for an answer;
  nobody is there to give one.
- **Write each answer to the run log** — the `## Run log` section of that brief —
  as a decision taken in the user's place: the question, the answer, and where
  it came from (brief, repository, or simplest option). The user reads it after
  the run, so it is the only place they can overrule you.
- **Focus** — read it from the brief's `**Focus:**` line, and never ask. A
  brief with no such line is full scope. With `MVP`, the rules under "MVP
  focus" apply, and "the simplest option" is the smallest option that still
  meets the must-haves.
- **The slice list counts as approved.** Write the proposed table, waves and
  tiers included, to the run log, then write the task files without stopping.
  The user reviews the dependency map there, after the run.
- **Backfilling a User Experience section** — answer from the brief's scope
  entry for this item, then from the design doc.
- **An item that is not ready, or a task folder that already exists** — stop and
  report it to the caller, as above. Never invent the missing detail.
- **Checks that need a person** go where the caller says. When it says they go
  to the report, write no `(manual)` criterion at all: put each such check in the
  run log instead, so every box in the task files is one an agent can prove.
  When it says they stay in the task files, write `(manual)` as above.

## Slicing rules

Slice **vertically**, never by architectural layer. "All the schemas" is not a
task; "reference tables, migration and mappers" is. A slice that cannot be
described without the word "and" three times is two slices.

The item's `### Back-end` and `### Front-end` prose is the raw material — group
what it describes into slices, don't map it one-to-one.

Caps, enforced:

| Rule                               | Cap             |
| ---------------------------------- | --------------- |
| Tasks per roadmap item             | 2–8             |
| Acceptance criteria per task       | 3–10            |
| Technical details bullets per task | 8               |
| User experience bullets per task   | 6               |
| Context                            | 1000–3000 chars |

The Context cap is a range, and both ends are enforced: a Context under 1000
characters explains too little to be worth reading, and one over 3000 has
stopped being the quick read it is meant to be. Every other row is a ceiling.

Over the criteria cap means the slice is really two tasks — split it. Under it
means it should merge into a sibling. An item too small to justify two tasks still
gets a folder with one task file, so the shape stays uniform.

### Waves

Tasks run in parallel-safe **waves**, derived from `Depends on` and never
written into a header. Wave 1 is every task with `Depends on: —`. A task's wave
is `1 + the highest wave among the tasks it depends on`.

Two slices that would edit the same file must not share a wave. Put one in the
other's `Depends on`, pushing it to the next wave. After this rule `Depends on`
means "cannot run at the same time" — logical ordering and file collisions
both. GitButler does not rescue a collision: every applied branch shares one
working tree, so parallel agents write the same file on disk.

The skill only plans the waves. Nothing spawns automatically — the user decides
at execution time whether to run a wave's tasks in parallel. New breakdowns
only: task folders that already exist keep working, their `Depends on` edges
just are not collision-checked.

### Numbering

Task numbers are per-folder, zero-padded, starting at `01`. **Permanent IDs —
never renumbered, never reused**, same rule as roadmap numbers. Filename is
`MM-kebab-slug.md`. Folder name is the roadmap item folder's own name.

### Template

````markdown
# MM — Title

**Roadmap:** [NN](../../roadmap/NN-roadmap-slug/README.md) · **Scope:** back-end · **Depends on:** 01, 02

**Tier:** standard — one line on why this tier and not another

## Context

Plain-language prose, 1000–3000 characters, for someone with no prior knowledge
of the project: what this slice builds, what a person using it does or sees, and
why it exists as its own slice. Short sentences, ordinary words. Every reference
explained in the sentence that uses it. Not bullets, not a restatement of the
sections below.

## User experience

- **Flow** — …
- **States** — …

## Technical details

- **Database** — …
- **Back-end** — …

## Acceptance criteria

- [ ] `(integration)` migration creates `monster` with a unique constraint on the natural key
- [ ] `(unit)` MonsterMapper maps a row to a Monster without importing the schema

## References

- [Roadmap item](../../roadmap/NN-slug/README.md) — the full picture
- [`openapi.json`](../../roadmap/NN-slug/openapi.json) — the item's contract
- [Sequence diagrams](../../roadmap/NN-slug/sequence-diagrams.md)
- [Wireframes](../../roadmap/NN-slug/wireframes/) — screens this slice renders
- the rule docs the slice's Scope implies

## Implement with

`/api-feature`
````

**Header fields**

- `Roadmap` — breadcrumb for provenance. It is **not** required reading;
  everything needed to implement is in this file or linked from its
  `## References`.
- `Scope` — `back-end` · `front-end` · `full-stack`. Drives which rule docs the
  implementing agent reads. `full-stack` means both, so prefer splitting when the
  halves are independently shippable.
- `Depends on` — **sibling task numbers only**, or `—`. Never reference a task in
  another folder; cross-item ordering lives in the roadmap README. Never restate
  the parent's dependencies.
- No `Status` field. No `Estimate`. Status is derived.

**The tier line**

`**Tier:**` sits on its own line below the header, followed by one line of why.
It says how much model the task needs: `/msg:autopilot` spawns the task's
implementer on the model the tier maps to in `project.yml`. Pick it by this
rubric:

- `light` — mechanical work with no decision left in it: a data file, a rename,
  a document.
- `heavy` — work that crosses areas, sets a pattern other tasks will copy,
  touches security or concurrency, or still has an open blocker.
- `standard` — everything else.

A tier too low makes the cheapest model guess at a decision; a tier too high
only costs money. When torn, take the higher one. A task file with no tier line
is `standard`, so a breakdown written before tiers existed keeps working. The
sync engine reads nothing from this line.

**The kind line**

A documentation task carries `**Kind:** documentation` on its own line, below
the tier line, followed by the documents it changes:

```markdown
**Kind:** documentation — README.md
```

Every other task has no kind line. The line tells the implementer, the verifier
and `/msg:autopilot` to hold the task to its criteria and not to a perfect
document (see "Documentation tasks" below). The sync engine reads nothing from
it.

**Sections**

- **Context** — plain-language prose explaining this slice (not the whole
  roadmap item) to a reader who knows nothing about the project: what it builds,
  what a person using it experiences, and why it is one slice and not another.
  It is the one section written as prose rather than bullets. Full rules under
  `## Rules`.
- **User experience** — **required when `Scope` is `front-end` or `full-stack`,
  omitted otherwise.** Narrowed from the parent's `## User Experience` section,
  same prefixes (`**Entry**`, `**Flow**`, `**States**`, `**Pattern**`,
  `**New pattern**`), keeping only what this slice renders. Copy verbatim where
  possible. The parent is not read at implementation time, so a bullet left out is
  a screen detail nobody sees again.
- **Technical details** — narrowed from the parent's `### Back-end` and
  `### Front-end` prose, which is written as paragraphs now, not a bullet list.
  Pull out what this slice needs and write it as bullets with `**Area**`
  prefixes. The legal set is the keys under `areas` in `project.yml`. No bullet
  asks for text to be reworded — a description, a label, a comment — when the
  text is still true.
- **References** — links, never copies. Spell out a relative link to each
  artifact the roadmap item folder holds, using paths that resolve from the task
  file's own location (`docs/tasks/NN-slug/MM-slice.md` →
  `../../roadmap/NN-slug/...`): the item's `README.md`, its `openapi.json`, its
  `sequence-diagrams.md`, its `wireframes/` folder, plus the rule docs the Scope
  implies. Only link what exists — a back-end-only item has no `wireframes/`, a
  UI-only item has no `openapi.json`. The wireframes and the sequence diagrams
  describe the **whole item**: every slice links the same files, and the slice's
  own `## User experience` and `## Technical details` bullets say which part of
  them it builds. Do not narrow those artifacts per slice, and do not invent a
  "which wireframe belongs to which slice" mechanism.
- **Implement with** — the skill that does the work.

### Acceptance criteria

Criteria are the deliverable. There are two kinds, and the level in brackets
says which.

**A behaviour criterion** states something the running code does. It doubles as
the TDD red phase, so each one is a **single observable behavior** with the
test level that proves it:

- `(unit)` — colocated spec
- `(integration)` — against real dependencies
- `(e2e)` — full stack, driven like a user
- `(manual)` — verified by hand; must be rare, and never used for anything
  testable

Write them so a passing test can be pointed at each one. `- [ ] (integration)
upserting the same natural key twice leaves one row` is a criterion. `- [ ] the
DAO works` is not.

**A read-checked criterion** states something that is not behaviour: what a
document says, text in a config file, code that was removed, fixtures. Its
level is `(read)`. Whoever checks it reads the diff, or runs one command once,
such as a search that must find nothing. No test is written for it.

`- [ ] (read) no file under src/ names legacyLookup` is a criterion. The same
line with `(integration)` asks for a test file that searches the source. That
test proves nothing the diff does not already show, and it is one more file a
person has to review.

Never give a test level to a criterion that is not about behaviour, and never
give `(read)` to something the running code does.

A `front-end` slice gets at least one criterion per **States** bullet. The empty
state is the usual miss, and it is what makes a working screen look broken.

Derive the rest from the parent's bullets and from whatever the project's rule
docs make non-negotiable for the areas the slice touches, where the rule is
about what the running code does. A rule about how the code is written — a
layout, a name, an import — gets no criterion: whoever implements the task
reads the rule docs anyway.

### Documentation tasks

A **documentation task** is a task whose change is documents only: a README, a
guide, a changelog. A task that changes code is not one, even when it also
touches a document: it gets code criteria, plus a `(read)` criterion for the
document if the document matters. A documentation task is there so a reader learns what was
built and how to use it. It does not need to be perfect, and its criteria say
so:

- **Write few criteria — three to five.** Each is one thing a reader must be
  able to find in the document: a part that exists, a command, a label quoted
  as the code spells it. `- [ ] (read) README.md has an "Exports" part that
  names the npm run export command` is a criterion.
- **Give each one the `(read)` level.** Whoever checks it reads the document
  and finds the thing. No test reads the document.
- **Never ask for a test of the document**, in a criterion or in a Technical
  details bullet, and never ask for every exception to be spelled out. A
  document held to every sentence grows to match: hundreds of lines of prose,
  and more lines of tests that pin each one to the code.
- **Plan no new document unless the item names who reads it.** A document with
  no reader is written and reviewed for nobody. A change to a document that
  exists is planned as what to add or correct, never as "rewrite the part".
- **Leave out by default the failure paths of things the project does not
  own** — what happens when the host program, the operating system or another
  company's service fails. Name one only when the item asks for it.

---

## Acceptance: the boxes and the test script

Not this skill. A task is accepted by whoever implements it, in two acts done
together as the last step before the task is called done:

1. **Tick its acceptance criteria** once a passing automated test backs each
   behaviour criterion, and each `(read)` criterion was checked by reading the
   change.
2. **Write this task's section into `docs/tasks/<item>/test-script.md`** — a
   hand-run runbook that proves the feature works end to end, beside the
   automated `(unit)` / `(integration)` / `(e2e)` criteria and never replacing
   them.

`test-script.md` is one file per roadmap item, in `docs/tasks/<item>/`, beside
the task files and the folder's `README.md`. **This skill never creates it** —
the first task to reach acceptance creates it with `## Setup` and `## Teardown` sections; each
later task appends its own `## MM — Task title` section and reuses a Setup step
already written rather than restating it.

Sub agents running a wave in parallel do **not** write `test-script.md`. Each
returns its `## MM — Task title` section with the boxes already ticked, since it
ran the steps. The session that spawned the wave appends those sections in
task-number order and reuses a `## Setup` step already written rather than
restating it — a parallel agent cannot see its siblings' Setup steps, so only
the spawning session can dedupe them. The spawning session transcribes a tick;
it never authors one. A box is ticked only after the step has actually been run.

Every line is a checkbox holding one concrete action and the observable result
it must produce — a command and its output, data to seed, a request with its
status and body, or a click path and what appears. "Verify the endpoint works"
is not a step. A box is ticked only after the step has actually been run.

```markdown
# Test script — NN Roadmap item title

## Setup

- [ ] `docker compose up -d db` — postgres answers on 5432
- [ ] `npm run seed:monsters` — 11 rows in `monster`

## 01 — Task title

- [ ] `curl -sX POST localhost:3000/captures -d '{"monsterId":1}'` → `201`, body carries `id`
- [ ] Repeat the same request → `409`, still one row in `captures`

## Teardown

- [ ] `docker compose down -v`
```

Then `/msg:roadmap-sync` counts the criteria and everything derived follows. The
sync engine never reads `test-script.md` — it stays outside derived state.

**Ticked checkboxes are sacred**, in the criteria and in `test-script.md` alike.
An implementer appends its own section and may add a shared `## Setup` step it
needs; it never rewrites, reorders, unticks, or deletes another task's section.

Nothing blocks a merge: a merge in the code repository carries no task files.
`msg status` lists a task left half accepted.

Ticked checkboxes — criteria and test-script steps — are the only state under
the docs tree that cannot be reconstructed.

## Rules

- Bullets only, no prose paragraphs — **`## Context` is the single exception**.
  Every bullet in every other section is a decision or a fact.
- **`## Context` is prose, and these rules govern it:**
  - Write for a smart reader who knows nothing about this codebase. Short
    sentences, ordinary words, no shorthand.
  - Explain *what is being built*: what the code does, what a person using it
    does or sees, and why this is its own slice.
  - Every reference is self-explanatory in the sentence that uses it. No bare
    task numbers (`04`), requirement codes (`FR.25.5`), class or symbol names,
    file paths, or rule numbers unless the same sentence says in plain words
    what the thing is. Context must be readable without opening any other file.
  - It is not a restatement of `## Technical details`, not a list of design
    decisions and their justifications, not architecture-rule citations — each
    of those already has its own section.
  - 1000–3000 characters. Under the floor explains too little; over the ceiling
    is no longer a quick read.
- Never duplicate a roadmap dependency into a task's `Depends on`.
- Never write a task that spans two roadmap items.
- A criterion with no level is not a criterion.
- A test level is for behaviour only. A criterion about a document, text in a
  config file, removed code or fixtures is `(read)`.
- Never plan a new document unless the item names who reads it, and never a
  bullet that rewords text that is still true.
- Ticked checkboxes are sacred, in acceptance criteria and in `test-script.md`.
  No path through this skill removes one, and an implementer never rewrites,
  reorders, unticks, or deletes another task's `test-script.md` section.
- Never write a status, a table row, or a section ordering. That is the sync
  skill's job.

## Commit what you wrote

End by committing, in the home, the documents this skill wrote.

- **When the caller said the run is unattended, do not commit.** The caller
  does.
- **Commit on the branch the home is on.** Never push, and never create a branch
  there.
- **Stage only the paths this skill wrote**: the task files, the task
  folder's `README.md`, the item's `README.md` when you edited it, and the
  tables `msg sync` rewrote. Never stage a file it did not write. Name the paths
  in both commands, so other changes in the home stay as they are, staged ones included:

  ```sh
  git -C "<project folder>" add -- <paths>
  git -C "<project folder>" commit -m "<type>: summary" -- <paths>
  ```

- **Write the message as `<type>: summary`**, such as `docs: <what was
  recorded>`.
- **Set no name, email or author.** The home's own git settings carry the
  identity.
- **When the commit fails**, print git's message and leave the files as they are.

`/msg:roadmap-sync` commits its own paths. When the run is unattended, tell it
so in so many words, so it leaves the commit to the caller. Commit what is left
of the paths above last.
