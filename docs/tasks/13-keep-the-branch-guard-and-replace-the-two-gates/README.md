# 13 — Keep the branch guard and replace the two gates

Four slices, built in order: the quiet form of the status command, the hook that runs it when a session ends, the removal of the two hooks it replaces, and the branch guard changed to fit a project in a home.

**Waves.** 01 runs alone. 02 needs the quiet form of 01. 03 depends on nothing, but it is built after 02 because every agent shares one working tree. 04 changes the hook registration and the README part that 02 writes and the test file 03 cuts down, so it runs last.

| # | Task | Scope | Depends on | Criteria | Status |
|---|---|---|---|---|---|
| [01](01-msg-status-quiet-prints-only-what-is-half-done.md) | msg status --quiet prints only what is half done | back-end | — | 0/5 | not-started |
| [02](02-a-hook-says-what-is-half-done-when-a-session-ends.md) | A hook says what is half done when a session ends | back-end | 01 | 0/6 | not-started |
| [03](03-remove-the-acceptance-gate-and-the-retire-hook.md) | Remove the acceptance gate and the retire hook | back-end | — | 0/4 | not-started |
| [04](04-the-branch-guard-acts-only-on-the-code-repository-of-a-project.md) | The branch guard acts only on the code repository of a project | back-end | 02, 03 | 0/10 | not-started |
