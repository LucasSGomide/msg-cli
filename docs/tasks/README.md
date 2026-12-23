# Task breakdowns

A roadmap item being implemented gets a folder here: one file per shippable
slice, each with acceptance criteria that double as its tests, plus a single
`test-script.md` — the hand-run runbook whose steps each implementer appends and
ticks as its slice lands. Acceptance means both: every criterion box ticked and
this task's `test-script.md` section written and run.

A folder lives from breakdown until the item's branch lands — through review and
merge, not just until the boxes are ticked. It is retired only once the roadmap
item's header carries `Landed:` or `Merged:`. Items 01 and 02 are `done`.

| # | Roadmap item | Tasks | Progress | Status |
|---|---|---|---|---|
| [01](01-make-ci-pass/) | Make CI pass | 1 | 1/1 | done |
| [02](02-update-the-files-msg-installed/) | Update the files msg installed | 4 | 4/4 | done |
| [03](03-update-the-msg-sections-in-shared-files/) | Update the msg sections in shared files | 3 | 1/3 | in-progress |
