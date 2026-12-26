## Planning rules

**The project folder**

The project folder holds `project.yml`, the manifest, and the planning folders.
The code repository's root holds none of them. Read `project.yml` before
planning work: it names the folders and maps each area to its rule doc. A
`docs/` path below is inside the project folder.

**Requirements come first**

`docs/requirements.md` is the append-only log of user needs and functional
requirements. Record them there with `/msg:pre-roadmap` **before**
`/msg:roadmap-plan-item` opens a roadmap item.

**Numbers are permanent**

A number is an ID. It is never changed or reused.

**Tables**

Only the engine writes tables; prose and checkboxes are written by hand. Run
`msg sync` after you tick a box, change a status or add a document.

**Commits**

Commit planning documents in the home, not in the code repository.

**Branch first**

Before the first edit of code, create a branch in the code repository, named
with the roadmap item's number, such as `feat/04-profiles`.

**Accepting a task**

Do both as the last step of implementing it:

1. Tick every box under the task's `## Acceptance criteria`, once each is proved.
2. Write the task's own section of `docs/tasks/<item>/test-script.md`, the
   steps a person runs by hand.

A ticked box, in either file, is never unticked, rewritten or deleted.

**Merging**

Nothing gates a merge. `msg status` lists what was left half accepted.

**Retiring a breakdown**

A breakdown stays until its branch has shipped. Then write `**Merged:** <date>`
or `**Landed:** <date>` by hand on the roadmap item's header, run `msg sync`,
and retire the folder with `/msg:roadmap-sync`.
