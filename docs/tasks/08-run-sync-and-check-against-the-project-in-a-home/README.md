# 08 — Run sync and check against the project in a home

The command that runs the sync engine comes first, and with it the shared steps that find a command's project. The check of `project.yml` is then pointed at the project found the same way. The README comes last.

**Waves.** 01 runs alone. 02 edits the same command-line and usage files as 01 and uses its shared function, so it follows it. 03 needs 02. In an unattended run every task runs alone, in order.

| # | Task | Scope | Depends on | Criteria | Status |
|---|---|---|---|---|---|
| [01](01-msg-sync.md) | Run the sync engine with msg sync | back-end | — | 0/10 | not-started |
| [02](02-msg-check-on-the-current-project.md) | Run msg check on the current project | back-end | 01 | 0/6 | not-started |
| [03](03-sync-and-check-in-the-readme.md) | Describe sync and check in the README | back-end | 02 | 0/5 | not-started |
