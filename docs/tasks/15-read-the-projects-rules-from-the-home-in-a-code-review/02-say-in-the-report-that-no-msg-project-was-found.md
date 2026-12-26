# 02 — Say in the report that no msg project was found

**Roadmap:** [15](../../roadmap/15-read-the-projects-rules-from-the-home-in-a-code-review/README.md) · **Scope:** back-end · **Depends on:** 01

**Tier:** standard — one line in one function, with three ways of having no project to prove

## Context

msg ships a code review for the AI coding assistant Claude Code. A script prepares each review: it collects the rules of the project the change belongs to, and at the end it prints the report the developer reads. The rules are in the project folder, a folder of the developer's home that holds the planning documents of one code repository. The script asks msg for that folder.

There are three ways for the answer to be missing. msg may not be installed on the machine. The repository may not be registered in any home, which is the case for every repository that never used msg. Or the repository may be registered in two homes, and msg refuses to choose between them. In all three the review still runs, with only the rules it finds in the code itself.

What is wrong today is that the developer cannot tell. A review that used every rule of the project and a review that used none print the same report. Someone who registered a repository last week and mistyped a path reads a clean review and believes the project's rules were checked.

This slice adds one line to the top of the report. When no project was found, the line says so and gives the reason: that msg is not on the machine's search path, or the sentence msg itself printed when it refused. The line stands with the other notices at the top of a report, such as the one that names files left out because they look like secrets, so it is also there when a round of the review failed and the report holds nothing else. When a project was found, the report is what it was.

The reason is already kept in the record of the run by the slice before this one. This slice only prints it, and proves each of the three cases against a real msg in a temporary home.

## Technical details

- **Back-end** — `reportText` in `plugin/skills/code-review/review.mjs` pushes one line to `top` when the record's reason is not empty: `**No msg project was found:** <reason>. The review used no project rules.` It adds nothing when the reason is empty.
- **Back-end** — the line is pushed with the other top lines, before the loop that returns early for a failed round, so the report of a failed round holds it.
- **Back-end** — `test/integration/code-review.test.ts` covers the three cases with the set-up of task 01: a `PATH` with no `msg`; a `msg` and a repository that is not registered; a repository registered in two homes under the temporary `MSG_HOMES`. `msg add-repo` refuses the second registration, so the test writes the second home's project folder and `.msg-local.json` itself, as `test/integration/where.test.ts` does.
- **Back-end** — a case that compares a whole report of a repository with no project gains the line in what it expects, in `test/integration/code-review.test.ts` and in `test/integration/stack-review.test.ts`. A case that pins how a report starts is held to the order of the top lines.

## Acceptance criteria

- [ ] `(integration)` with no `msg` on the `PATH`, the review runs to its report, and the report holds the line with the reason "`msg` is not on the `PATH`"
- [ ] `(integration)` for a repository that is not registered, the line holds the refusal `msg where` printed
- [ ] `(integration)` for a repository registered in two homes, the line holds that refusal
- [ ] `(integration)` for a registered repository, the report holds no such line
- [ ] `(unit)` the report of a run whose first round failed twice holds the line when the record has a reason

## References

- [Roadmap item](../../roadmap/15-read-the-projects-rules-from-the-home-in-a-code-review/README.md) — the full picture
- `docs/naming.md` — the one rule doc; it holds no rule yet

## Implement with

No project skill covers this; work directly from this file.
