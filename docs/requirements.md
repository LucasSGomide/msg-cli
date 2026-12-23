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
