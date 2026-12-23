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
