# 15 — Read the project's rules from the home in a code review

Sliced by what the review script reads and what it says. The first task moves every read of the manifest and the planning files to the project folder, and rewrites the tests that wrote a manifest into the repository. The next two are small changes to the same script. The last corrects the three skills and the README.

**Waves.** Every task runs alone, in order. 01, 02 and 03 all change `plugin/skills/code-review/review.mjs` and `test/integration/code-review.test.ts`, so none of them can share a wave. 04 describes the report line 02 adds and runs last.

| # | Task | Scope | Depends on | Criteria | Status |
|---|---|---|---|---|---|
| [01](01-read-the-manifest-and-the-planning-files-from-the-project-folder.md) | Read the manifest and the planning files from the project folder | back-end | — | 0/10 | not-started |
| [02](02-say-in-the-report-that-no-msg-project-was-found.md) | Say in the report that no msg project was found | back-end | 01 | 0/5 | not-started |
| [03](03-read-the-cleaners-rules-from-the-plugin.md) | Read the cleaner's rules from the plugin | back-end | 02 | 0/5 | not-started |
| [04](04-the-review-skills-and-the-readme-say-where-the-rules-are-read.md) | The review skills and the README say where the rules are read | back-end | 03 | 0/4 | not-started |
