# 01 — Green CI in a fresh clone

**Roadmap:** [01](../../roadmap/01-make-ci-pass/README.md) · **Scope:** back-end · **Depends on:** —

**Tier:** standard — small edits, but the proof is a run of every CI step on two Node versions

## Context

GitHub checks every push to this project with a fixed series of steps: formatting, types, build, tests, planning documents, and the package that would be published. This is the project's continuous integration, or CI. Today the first step fails, so the others never run and every push is marked red. This slice makes the whole series pass.

The first step fails because a formatting tool looks at files that nobody formats. They are prompts, the log of requirements, the file that describes the project to its planning tools, and the instructions file that assistants read. The tool and its skills write them. The slice tells the formatter to leave those files alone, and keeps every other file under the same check as before. The files themselves are not reformatted, because a later piece of work has to recognise a part of the instructions file by comparing it with released versions.

The slice also removes a hidden trap in the tests. Some tests check a small script that stops an assistant from editing code before it has made a branch. The script remembers a branch through an empty marker file in the computer's temporary folder, and the tests always use one fixed name for it. Two test runs at the same time then disturb each other. After this change each run has a name of its own.

Last, the list of checks that the unattended mode runs between tasks gets the same formatting command as CI, so that a change which passes on the machine also passes on GitHub.

The maintainer sees the result: a push is green when it is healthy and red when it is not. It is one slice because CI only turns green when all of it is in place, and each part is a few lines.

## Technical details

- **Back-end** — `.prettierignore` gains `docs/prompts/`, `docs/requirements.md`, `project.yml` and `CLAUDE.md`, under one comment in the style of the file. The comment says that skills and `msg init` write them, and that Prettier would rewrite the msg section of `CLAUDE.md`, which has to stay recognisable as unedited.
- **Back-end** — none of those four is reformatted, and no other path is ignored, so `src/`, `test/` and `README.md` stay checked.
- **Back-end** — `test/integration/hooks.test.ts` replaces the fixed session name `hooks-test` with one that is unique to the run, as `test/integration/address-review.test.ts:53` does with the end of its temporary folder's name. The `afterEach` clean-up and the test that writes the flag both build the flag's path from that name, so no fixed name is left in the file.
- **Back-end** — in `project.yml`, `autopilot` → `checks`: `npm run format:check` takes the place of `npx prettier --check src test`. The other entries and the order stay.
- **Back-end** — `.github/workflows/ci.yml` does not change.
- **Back-end** — the proof is a fresh clone of the working state in a temporary folder outside the repository, removed afterwards, with every `run:` step of `ci.yml` in order, on Node 20 and on Node 22 (both are installed with `nvm`). It takes the place of the real CI, which runs only after a push. `git clone` copies commits only, so the uncommitted changes of this slice have to be copied into the clone before the steps run.

## Acceptance criteria

- [x] `(integration)` the hook tests pass in two runs of `test/integration/hooks.test.ts` started at the same time
- [x] `(read)` `test/integration/hooks.test.ts` holds no fixed session name: the clean-up and the test that writes the flag both build the path from the run's own name
- [x] `(read)` `.prettierignore` names `docs/prompts/`, `docs/requirements.md`, `project.yml` and `CLAUDE.md` with the reason in a comment, and nothing else is newly ignored
- [x] `(read)` `npm run format:check` exits 0, and none of the four ignored paths was reformatted
- [x] `(read)` `project.yml` lists `npm run format:check` under `autopilot` → `checks` in place of `npx prettier --check src test`
- [x] `(read)` every `run:` step of `.github/workflows/ci.yml` exits 0 in a fresh clone on Node 20 and on Node 22, and the workflow file is unchanged

## References

- [Roadmap item](../../roadmap/01-make-ci-pass/README.md) — the full picture

## Implement with

No project skill covers this; work directly from this file.
