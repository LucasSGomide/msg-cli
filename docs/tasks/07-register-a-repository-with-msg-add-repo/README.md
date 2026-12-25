# 07 — Register a repository with msg add-repo

The two parts that stand alone come first: finding the project that belongs to a folder, with the command that prints it, and reading a repository's shape from its code. The command that registers a repository is built on both, first for a repository that has code, then with the question whether it is new. The README comes last.

**Waves.** 01 and 02 touch no shared file and could run in parallel. 03 needs both. 04 needs 03, and 05 needs 04. In an unattended run every task runs alone, in order.

| # | Task | Scope | Depends on | Criteria | Status |
|---|---|---|---|---|---|
| [01](01-find-the-current-project-and-msg-where.md) | Find the current project and print it with msg where | back-end | — | 0/10 | not-started |
| [02](02-infer-the-shape-of-a-repository.md) | Infer the shape and areas of a repository | back-end | — | 0/7 | not-started |
| [03](03-msg-add-repo-registers-a-repository.md) | Register a repository with msg add-repo | back-end | 01, 02 | 0/10 | not-started |
| [04](04-new-or-existing.md) | Ask whether a repository is new or existing | back-end | 03 | 0/9 | not-started |
| [05](05-projects-in-the-readme.md) | Describe projects in the README | back-end | 04 | 0/5 | not-started |
