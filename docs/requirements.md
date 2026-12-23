# Requirements

Append-only log of user needs and functional requirements. Written by
`msg-pre-roadmap`, read by `msg-roadmap-plan-item`'s gate-check. Never edit or
delete a row — add new ones.

| Module | Feature | User Need Code | User Need Details | Functional Requirement Code | Functional Requirement Details | Addition Date |
| ------ | ------- | --------------- | ------------------ | ---------------------------- | -------------------------------- | -------------- |
| Continuous integration | Make CI pass | UN.1 | As the maintainer, I need CI to pass on a healthy `main`, so that a failing run points at the push that really broke something. | | | 2026-12-23 |
| Continuous integration | Make CI pass | UN.1 | | FR.1.1 | Every step of `.github/workflows/ci.yml` passes in a fresh clone on Node 20 and on Node 22, with no step removed, skipped or made weaker. | 2026-12-23 |
| Continuous integration | Make CI pass | UN.1 | | FR.1.2 | The format check ignores `docs/prompts/`, `docs/requirements.md`, `project.yml` and `CLAUDE.md`, which skills and `msg init` write, and still checks everything it checked before, `src/`, `test/` and the README included. | 2026-12-23 |
| Continuous integration | Make CI pass | UN.1 | | FR.1.3 | Two runs of the test suite at the same time on one machine do not break each other through a shared flag file. | 2026-12-23 |
| Continuous integration | Make CI pass | UN.1 | | FR.1.4 | The checks of an unattended run include the same format check that CI runs. | 2026-12-23 |
| Update | Update the files msg installed | UN.1 | As a developer whose project has an older msg, I want to bring it to the running version with one command, and trust that nothing I changed is lost. | | | 2026-12-23 |
| Update | Update the files msg installed | UN.1 | | FR.1.1 | `msg update [--root <dir>] [--dry-run]` updates the project in the given folder, the current one by default, and asks nothing. | 2026-12-23 |
| Update | Update the files msg installed | UN.1 | | FR.1.2 | Areas and harnesses are read from `project.yml`; no rule doc, folder README or requirements file is created. | 2026-12-23 |
| Update | Update the files msg installed | UN.1 | | FR.1.3 | The `msg-*` skills and agents are created when missing and replaced when different, as `init` does. | 2026-12-23 |
| Update | Update the files msg installed | UN.1 | | FR.1.4 | The four hooks and the sync engine are created when missing, replaced when their content is an older released version, and otherwise kept and reported. A replaced hook is executable. | 2026-12-23 |
| Update | Update the files msg installed | UN.1 | | FR.1.5 | The hook configuration of each harness is merged as `init` does. | 2026-12-23 |
| Update | Update the files msg installed | UN.1 | | FR.1.6 | Missing top-level keys of `project.yml` are filled in as `init` does, and `msg_version` becomes the running version after every other write worked. Nothing else in the file changes. | 2026-12-23 |
| Update | Update the files msg installed | UN.1 | | FR.1.7 | In a skills-only install, only the portable skills already on disk are refreshed, for each harness they are found in. | 2026-12-23 |
| Update | Update the files msg installed | UN.1 | | FR.1.8 | `--dry-run` prints the same lines and writes nothing, and a second run right after the first changes nothing and says so. | 2026-12-23 |
| Update | Update the files msg installed | UN.1 | | FR.1.9 | The output has one line for each created, updated or kept file, tells the owner of a kept file why it was kept and how to take msg's version, and names the old and the new version. | 2026-12-23 |
| Update | Update the files msg installed | UN.1 | | FR.1.10 | The command stops before writing anything when msg installed nothing here, when `project.yml` records a newer version, and when it names an unknown harness. | 2026-12-23 |
| Update | Update the files msg installed | UN.2 | As the maintainer, I need a record of every version of these files that msg released, so that an unedited old file can be told from an edited one. | | | 2026-12-23 |
| Update | Update the files msg installed | UN.2 | | FR.2.1 | A JSON file bundled into the CLI holds the SHA-256 of every version of each hook, for each harness, and of the engine. The CLI never needs git. | 2026-12-23 |
| Update | Update the files msg installed | UN.2 | | FR.2.2 | A developer script creates the record from the git history and adds the current version when a template changes. | 2026-12-23 |
| Update | Update the files msg installed | UN.2 | | FR.2.3 | A test that does not read the git history fails when the current version of a file is not in the record, and names the command that adds it. | 2026-12-23 |
| Update | Update the msg sections in shared files | UN.3 | As a developer whose project has an older msg, I want the msg sections in the files I share with it to be current too, so that the agents do not follow old rules, while my own text in those files stays. | | | 2026-12-23 |
| Update | Update the msg sections in shared files | UN.3 | | FR.3.1 | `msg update` replaces the section between msg's markers in `CLAUDE.md`, `AGENTS.md` and the `Makefile` when it is an unedited released version. Everything outside the markers stays byte for byte the same, line endings included. | 2026-12-23 |
| Update | Update the msg sections in shared files | UN.3 | | FR.3.2 | In the instructions section, the parts before and after the list of areas are recognised and replaced, and what stands between them stays as the owner has it. | 2026-12-23 |
| Update | Update the msg sections in shared files | UN.3 | | FR.3.3 | A section that matches no released version is kept and reported, with the way to take msg's version. | 2026-12-23 |
| Update | Update the msg sections in shared files | UN.3 | | FR.3.4 | A missing file or section is not added; the report says so and names `msg init`. | 2026-12-23 |
| Update | Update the msg sections in shared files | UN.3 | | FR.3.5 | The record of released versions, its developer script and its test cover these sections. | 2026-12-23 |
| Update | Update the msg sections in shared files | UN.3 | | FR.3.6 | The README describes `msg update` where it lists the other commands, and names it in place of the steps to update the branch guard hooks by hand. | 2026-12-23 |
| Code review | Catch duplication, stale docs and redundant tests | UN.1 | As the author of a change, I want the review to also find copied code, docs the change made false and tests that prove nothing new, so that a colleague does not have to find them by hand. | | | 2026-12-23 |
| Code review | Catch duplication, stale docs and redundant tests | UN.1 | | FR.1.1 | A third group, `should-fix`, holds duplication and docs or description accuracy, and nothing else. What fits none of the three groups is still not reported. | 2026-12-23 |
| Code review | Catch duplication, stale docs and redundant tests | UN.1 | | FR.1.2 | The kinds gain `duplication`, `docs-accuracy`, `type-safety` and `edge-case`. The last two need an input that can really happen and the wrong result it gives. There is no severity. | 2026-12-23 |
| Code review | Catch duplication, stale docs and redundant tests | UN.1 | | FR.1.3 | A redundant test and a thin wrapper with one caller are reported under `remove`. | 2026-12-23 |
| Code review | Catch duplication, stale docs and redundant tests | UN.1 | | FR.1.4 | Every `duplication` and `remove` finding ends its `affects` line with the lines its fix saves, and the script refuses a report where one does not. | 2026-12-23 |
| Code review | Catch duplication, stale docs and redundant tests | UN.1 | | FR.1.5 | A repeated test case whose rows each go through their own wiring, and a pattern every sibling already follows, are not findings. | 2026-12-23 |
| Code review | Catch duplication, stale docs and redundant tests | UN.1 | | FR.1.6 | The scout picks the glossary or domain terms file the project names, and the README and rule docs of each folder the diff touches. | 2026-12-23 |
| Code review | Catch duplication, stale docs and redundant tests | UN.1 | | FR.1.7 | Findings are posted and reported in the order must-fix, should-fix, remove. | 2026-12-23 |
| Code review | Catch duplication, stale docs and redundant tests | UN.1 | | FR.1.8 | A docs finding outside the diff goes in the body of the review; in a stack, on the lowest pull request that makes the doc wrong. | 2026-12-23 |
| Code review | Catch duplication, stale docs and redundant tests | UN.2 | As the author who acts on a review, I want findings that were checked against each other and carry a short proof, so that fixing one does not break another and I can trust each quickly. | | | 2026-12-23 |
| Code review | Catch duplication, stale docs and redundant tests | UN.2 | | FR.2.1 | The validator checks the findings against each other. When one fix changes the premise of another, both proofs say so and the `solution` of the one that would break is corrected. | 2026-12-23 |
| Code review | Catch duplication, stale docs and redundant tests | UN.2 | | FR.2.2 | A posted proof is one or two sentences that name the change made in the copy and what the tests did, with their count. The longer trace stays in `evidence`, which is never posted. | 2026-12-23 |
| Code review | Catch duplication, stale docs and redundant tests | UN.2 | | FR.2.3 | The README describes the new group and what the review now looks for. | 2026-12-23 |
