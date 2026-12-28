# Roadmap

Committed work. One doc per item, numbered on creation — **the number is a
permanent ID, never renumbered**. Ordering lives in this table only.

**Rules**

- Every table below is generated from the docs' metadata headers (`Kind` /
  `Depends on` / `Status`). **Edit the doc, not the table.**
- Sections: **Ready** (every dependency `done`, not yet finished), **Blocked**,
  **Being planned**, **Parked** and **Done**, each sorted by number.
- **Being planned** lists the items still going through the planning steps. One
  blocks what depends on it, like any item that is not `done`.
- `Kind` is `feature`, `hotfix` or `setup`. A header with none is a `feature`.
  A `hotfix` repairs what has shipped. It is never `planning`.
- `Depends on` is roadmap numbers only. `—` means nothing blocks it.
- Status: `planning` · `not-started` · `in-progress` · `parked` · `done`. `msg`
  moves an item out of `planning`. From there the status is derived from the
  checkboxes of the item's tasks. `parked` is written by hand and stays.
- `done` means built. Whether an item has shipped is not in this table:
  `msg status` lists the items that are built and wait to ship. An item under
  **Ready** may still wait for one of them: `msg build` starts it once that one
  has shipped.
- The prose above the table is hand-written and says **why** the next item is
  next. The table sorts by number; that order is not a priority.

**Next up: _nothing yet._**

## Ready

_(none)_

## Blocked

_(none)_

## Being planned

_(none)_

## Parked

_(none)_

## Done

_(none)_
