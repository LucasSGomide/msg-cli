# 06 — Create a home with msg init

The parts that stand alone come first: what a home is and how to list homes, and the guard that git runs before a push. The command that creates a home is built on both. The SSH alias and the remote are added to it one at a time, and the README comes last.

**Waves.** 01 and 02 touch no shared file and could run in parallel. 03 needs both. 04 needs 03, 05 needs 04, and 06 needs 05. In an unattended run every task runs alone, in order.

| # | Task | Scope | Depends on | Criteria | Status |
|---|---|---|---|---|---|
| [01](01-homes-and-msg-homes.md) | Find homes and list them with msg homes | back-end | — | 0/8 | not-started |
| [02](02-the-pre-push-check.md) | The pre-push check | back-end | — | 0/10 | not-started |
| [03](03-msg-init-creates-and-adopts-a-home.md) | msg init creates and adopts a home | back-end | 01, 02 | 0/10 | not-started |
| [04](04-the-ssh-alias.md) | Pick the SSH alias of a home | back-end | 03 | 0/8 | not-started |
| [05](05-msg-set-remote.md) | Attach a remote with msg set-remote | back-end | 04 | 0/9 | not-started |
| [06](06-homes-in-the-readme.md) | Describe homes in the README | back-end | 05 | 0/5 | not-started |
