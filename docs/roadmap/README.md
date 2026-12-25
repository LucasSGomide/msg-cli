# Roadmap

Committed work. One doc per item, numbered on creation — **the number is a
permanent ID, never renumbered**. Ordering lives in this table only.

**Rules**

- Every table below is generated from the docs' metadata headers (`Depends on` /
  `Status` / `Estimate`). **Edit the doc, not the table.**
- Sections: **Ready** (every dependency `done`, not yet finished) first, then
  **Blocked**, each by estimate desc, ties by number asc. Then **Parked**.
  **Done** last, sorted by number asc.
- `Depends on` is roadmap numbers only. `—` means nothing blocks it.
- Status: `not-started` · `in-progress` · `parked` · `done`. Derived from the
  item's task checkboxes whenever a breakdown is open.
- `Landed:` / `Merged:` — added to the header when the branch ships (`but land`
  or a `git merge`). It is the only thing that retires the item's task breakdown;
  `done` alone does not.
- The prose above the table is hand-written and says **why** the next item is
  next. The table sorts by estimate; that sort is not a priority.

**Next up: 07.** 06 built the command that creates a home. 07 puts projects into it: one folder for each code repository, found from the code with `msg where`. The items after it run sync, check and status against that folder.

## Ready

| # | Item | Est | Depends on | Status |
|---|---|---|---|---|
| [07](07-register-a-repository-with-msg-add-repo/README.md) | Register a repository with msg add-repo | 5 | 06 | not-started |

## Blocked

_(none)_

## Parked

_(none)_

## Done

| # | Item | Est | Depends on | Status |
|---|---|---|---|---|
| [01](01-make-ci-pass/README.md) | Make CI pass | 2 | — | done |
| [02](02-update-the-files-msg-installed/README.md) | Update the files msg installed | 8 | 01 | done |
| [03](03-update-the-msg-sections-in-shared-files/README.md) | Update the msg sections in shared files | 5 | 02 | done |
| [04](04-catch-duplication-stale-docs-and-redundant-tests/README.md) | Catch duplication, stale docs and redundant tests | 8 | — | done |
| [05](05-remove-the-in-repo-commands/README.md) | Remove the in-repo commands | 8 | — | done |
| [06](06-create-a-home-with-msg-init/README.md) | Create a home with msg init | 8 | 05 | done |
