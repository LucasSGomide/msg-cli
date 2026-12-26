---
name: roadmap-sync
description: Recompute every derived status and table under the docs tree — task checkboxes into roadmap statuses, roadmap statuses into Ready/Blocked/Parked/Done ordering — and retire the breakdowns whose branch has shipped. Use after finishing a task, after ticking acceptance criteria, after landing or merging an item's branch, after adding or parking a roadmap item, when the roadmap check fails, or when the user asks what to pick up next.
---

# Sync the roadmap

The roadmap README is the source of truth for what to pick up next. It is only
true if it was regenerated after the last change — so this skill runs after any
change under the docs tree.

**`msg sync` does the computing. Do not do it by hand.** Counting
checkboxes, deriving statuses, sorting sections and rewriting five kinds of table
are deterministic. Your job is the three things `msg sync` deliberately refuses
to do: tick a checkbox, write `## As built`, and update the hand-written prose.

**Find the project folder first.** The planning documents are in a home, a git
repository of the user's own, and not in the code repository. The session
context names the project folder on its `Project folder:` line. When the context
does not hold it, run `msg where`, which prints it. When `msg where` refuses,
stop, repeat its error line and write nothing.

`project.yml` and every planning path this skill names are inside the project
folder. "The repository" means the code repository, where code, a `package.json`
or a served API description is read.

**Then read `project.yml`** — it names the folders. If the project folder has no
`project.yml`, stop and say so.

```
msg sync            # write
msg sync --check    # report what is stale, without writing
```

`msg sync --check` also fails on a path in `project.yml` that points at nothing.

## What `msg sync` derives

| From                                    | To                                                             |
| --------------------------------------- | -------------------------------------------------------------- |
| `- [x]` counts in each task file        | each task's status                                             |
| all tasks' statuses                     | the roadmap doc's `**Status:**` — written back into the header |
| `**Depends on:**` + every item's status | Ready · Blocked · Parked · Done                                |
| `**Landed:**` / `**Merged:**` on a done item + a folder on disk | a `retire` line for that breakdown              |
| every doc's metadata header             | all five tables                                                |

Ready means every dependency is `done`. Blocked is derived on every run and never
stored — an item moves out of Blocked the moment its last dependency ships, with
no edit to that item's doc.

A `parked` item keeps its status even with a breakdown open; parking is a
decision, not a count.

## Flow

1. **Run `msg sync`.** Read its output — every line is `status`, `wrote`,
   `problem` or `retire`.
2. **Handle each `problem` line.** They are real inconsistencies, not noise:
   - _depends on NN, which does not exist_ — a typo or a retired number. Fix the
     header.
   - _done, but NN is not_ — either the dependency shipped and nobody synced, or
     the item was marked done early. Ask.
   - _landed / merged, but the task folder still exists_ — the branch shipped, so
     retire it, see below.
   - _marked landed/merged, but not done_ — a shipped marker went on while a
     criterion is still unticked. Either the marker is premature (remove it) or
     the box is a forgotten tick (tick it, if the work is really done). Never
     tick a box for absent work.
   - _estimate is not a number_ / _no metadata header_ — fix the doc.
3. **Retire every breakdown `msg sync` lists under `retire`.**
4. **Re-run** until it reports no problems.
5. **Refresh the prose above the roadmap table** — see below. This is the part
   only you can do.
6. **Report** — what flipped, what became Ready, what was retired. Short.

Never hand-edit a generated table. If a table looks wrong, the doc header it came
from is wrong.

## Ticking checkboxes is not this skill's job

Acceptance criteria are ticked by whoever did the work, as part of doing it. They
know what they proved; `msg sync` does not. This skill runs **after** that
and only reads what is already ticked.

If asked to sync and criteria are visibly satisfied but unticked, say so and stop.
Do not tick them on someone else's behalf.

## Retiring a shipped breakdown

A task folder is scaffolding for work in flight. **It persists through the whole
review and merge** — a reviewer needs it to check the implementation against the
plan. It is retired only once the branch has actually shipped, and reaching
`done` is not that signal: `done` only means the boxes are ticked.

**The one trigger is a marker on the roadmap item's header**, added as the last
step of landing the branch:

- `**Landed:** <date>` — when the branch was landed with GitButler (`but land`).
- `**Merged:** <date>` — when it went in through a plain `git merge` / PR.

They are one signal in two spellings; the value is a free-text note (a date, a PR
link). Add it to the header line alongside `**Status:**`, `·`-separated. Nothing
else — not a ticked criterion, not a status flip — ever retires a folder. Until
the marker is there, `msg sync` and `msg sync --check` treat a
present, fully-ticked breakdown as valid, not stale.

**The user writes the marker by hand**, after the item's branch was merged in
the code repository, and then runs `msg sync`.

Once the marker is present, `msg sync` lists the folder under `retire`. Then:

1. Read the task files. Add or extend `## As built` on the roadmap doc, **above
   `## Blockers:`** when one exists. Bullets only.
2. Delete the task folder.
3. Re-run the sync — the tables and the "Items … are `done`" line fix themselves.
4. Commit in the home, the deleted folder included, as "Commit what you wrote"
   below says.

**`## As built` is what the breakdown learned that the plan did not** — a decision
that came out differently, a constraint nobody saw, a test that had to be shaped a
certain way. Not a summary, not a list of files. If a bullet would still be true
had the work never happened, cut it. An item that taught nothing gets one line
saying so.

A front-end item's `## User Experience:` section is **kept, not deleted**, and
corrected if the screen shipped differently from the plan. It is the only record
of why the screen behaves the way it does once the task folder is gone.

Never retire a breakdown whose roadmap doc does not carry `**Landed:**` or
`**Merged:**`. Ticked checkboxes are sacred, and so is a folder whose branch is
still in review.

## The prose above the table

The paragraphs above `## Ready` are hand-written and `msg sync` never touches
them. They carry what the table cannot: **why** the next item is next. The table
sorts by estimate, and estimate is not priority.

Update them when the sync changed something they describe:

- An item flipped to `done` — replace its "is next" paragraph with one line on
  what it unblocked, or delete it if it said nothing more.
- An item became Ready — say what makes it startable now, if it is not obvious.
- **Next up:** must name an item that is actually in **Ready**. If it names a
  `done` item, it is stale.

Cut ruthlessly. Every line here is read on every visit. A paragraph about work
that shipped two items ago is noise — the roadmap doc's `## As built` is where
that lives.

## Rules

- `msg sync` is the only thing that writes a table. You write prose and
  `## As built`.
- Never tick, untick, or edit an acceptance criterion.
- Never renumber anything. Numbers are permanent IDs in every folder.
- The check failing is drift, never a reason to edit the expected output.

## Commit what you wrote

End by committing, in the home, the documents this skill wrote.

- **When the caller said the run is unattended, do not commit.** The caller
  does.
- **Commit on the branch the home is on.** Never push, and never create a branch
  there.
- **Stage only the paths this skill wrote**: the roadmap documents it edited,
  the task folder it deleted, and the tables and statuses `msg sync` rewrote.
  Never stage a file it did not write. Name the paths in both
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

Commit these paths also when another skill invoked this one, unless it told you
the run is unattended.
