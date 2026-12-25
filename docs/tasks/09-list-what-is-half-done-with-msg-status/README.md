# 09 — List what is half done with msg status

The command for the current project comes first, with the function that reads what is half done in one project. The mode that covers every project of every home reuses that function. The README comes last.

**Waves.** 01 runs alone. 02 uses the function 01 writes and edits the same command, command-line and usage files, so it follows it. 03 needs 02. In an unattended run every task runs alone, in order.

| # | Task | Scope | Depends on | Criteria | Status |
|---|---|---|---|---|---|
| [01](01-msg-status-for-the-current-project.md) | List what is half done in the current project | back-end | — | 0/10 | not-started |
| [02](02-msg-status-all.md) | List what is half done in every project with --all | back-end | 01 | 0/8 | not-started |
| [03](03-status-in-the-readme.md) | Describe msg status in the README | back-end | 02 | 0/4 | not-started |
