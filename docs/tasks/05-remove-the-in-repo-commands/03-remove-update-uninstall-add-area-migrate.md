# 03 — Remove update, uninstall, add-area and migrate-roadmap

**Roadmap:** [05](../../roadmap/05-remove-the-in-repo-commands/README.md) · **Scope:** back-end · **Depends on:** 02

**Tier:** standard — it deletes along clear lines, and the installer still has to work when it is done

## Context

This project is a command-line tool called msg. Until now it installed a way of planning work into another project, and four of its commands looked after such an installation. One brought the installed files up to a newer version. One removed them again and left alone whatever the project's owner had changed. One added a rule document for a new part of the project. One converted an older layout of the plan into the current one.

All four only make sense for files that live inside a code repository. The tool is moving the plan out of there, into a place of the developer's own, so none of these commands has anything left to do. This slice deletes them. After it, typing one of their names gives the same answer as typing any word the tool does not know: an error, the help text, and the exit code for wrong arguments.

A good deal of code existed for these commands alone, and it goes with them. The removal command built a plan of what it could safely delete. The update command built a plan of what it could safely replace, and for that it carried a record of every version of its files that the tool ever released, so that an old untouched file could be told from an edited one. The record, the small program that the maintainer ran to extend it, the saved examples it was tested with, and the short command in the package file that started that program are all deleted. So are the questions these commands asked on a terminal, and every test of the four commands and of the code under them.

The installer itself is not touched here. It shares some code with what is deleted, and it keeps what it uses. It still installs a project exactly as before, and its tests still pass. A later slice removes it.

It is its own slice because these four commands can go while the installer stays, which keeps each step small enough to review, and leaves the tool working after every step.

## Technical details

- **Back-end** — `src/cli.ts` loses the cases `update`, `uninstall`, `migrate-roadmap` and `add-area`, their imports and the `dry-run` option. Each name then reaches the default branch: `error: unknown command`, the usage text, `2`.
- **Back-end** — deleted whole: `src/commands/update.ts`, `uninstall.ts`, `add-area.ts`, `migrate-roadmap.ts`, `src/core/plan.ts`, `src/core/updatePlan.ts`, `src/core/released.ts`, `src/core/releasedVersions.json`, `test/tools/record-versions.ts` and `test/fixtures/released/`. The `record-versions` script leaves `package.json`. `test/tools/parity.mjs` stays.
- **Back-end** — in a file that stays, an export that only these four commands or their deleted tests used is deleted, and nothing else in the file changes. That covers exports of `src/core/blocks.ts`, `classify.ts`, `manifest.ts`, `scaffold.ts`, `description.ts`, `fs.ts` and `src/prompts.ts`. What `init` or `check` uses stays.
- **Back-end** — `src/usage.ts` loses the four command lines, their option blocks and the closing paragraphs about `uninstall`. The lines for `init` and `check` stay.
- **Back-end** — deleted test files: `test/unit/blocks.test.ts`, `migrate-roadmap.test.ts`, `released.test.ts`, `uninstall-core.test.ts`, and `test/integration/migrate-roadmap.test.ts`, `uninstall.test.ts`, `update.test.ts`. In a test file that stays, a case that runs one of the four commands is deleted, and so is a case whose only subject is an export this task deletes (`setRecordedVersion` and `addAreaLine` in `test/unit/core.test.ts`). `test/unit/rules.test.ts` loses its cases on the usage text of `uninstall`, `update` and `migrate-roadmap`; its case on the `msg-setup` skill stays.
- **Back-end** — `test/unit/cli.test.ts` gains the case that each of the four names returns `2` with `unknown command`.
- **Back-end** — no file under `templates/`, `.claude/` or `scripts/` changes, and neither does the `Makefile` or `CLAUDE.md`.

## Acceptance criteria

- [ ] `(unit)` `update`, `uninstall`, `add-area x` and `migrate-roadmap` each return `2`, with `error: unknown command` and the usage text on stderr
- [ ] `(integration)` the built CLI still scaffolds a project with `init -y`, and `check` on that project returns `0`
- [ ] `(read)` the ten files and folders named above are gone, and `package.json` has no `record-versions` script
- [ ] `(read)` no file under `src/` or `test/` imports a deleted file, and no export is left that only the four commands or their tests used
- [ ] `(read)` `src/usage.ts` names none of the four commands and none of their options
- [ ] `(read)` no file under `templates/`, `.claude/` or `scripts/` changed, and the `Makefile` and `CLAUDE.md` are as they were

## References

- [Roadmap item](../../roadmap/05-remove-the-in-repo-commands/README.md) — the full picture

## Implement with

No project skill covers this; work directly from this file.
