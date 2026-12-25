# 05 — Remove the in-repo commands

The tests that prove what the template files say are freed from the installer first, so that the installer can go without taking them along. Then `check` stops depending on what is removed, the four smaller commands go, and the installer goes last with the layer under it. The version and the README come at the end, when the tool is what it will be.

**Waves.** 01 and 02 touch no shared file and could run in parallel. 03 needs 02, because both edit the tests of the built CLI. 04 needs 01 and 03. 05 needs 04. In an unattended run every task runs alone, in order.

| # | Task | Scope | Depends on | Criteria | Status |
|---|---|---|---|---|---|
| [01](01-template-tests-read-the-templates.md) | Template tests read the templates directly | back-end | — | 0/9 | not-started |
| [02](02-check-without-role-agents.md) | Check without the role agents and the installer advice | back-end | — | 0/5 | not-started |
| [03](03-remove-update-uninstall-add-area-migrate.md) | Remove update, uninstall, add-area and migrate-roadmap | back-end | 02 | 0/6 | not-started |
| [04](04-remove-init-and-the-harness-layer.md) | Remove init and the harness layer | back-end | 01, 03 | 0/10 | not-started |
| [05](05-version-and-readme.md) | Version 0.3.0 and a README for what is left | back-end | 04 | 0/5 | not-started |
