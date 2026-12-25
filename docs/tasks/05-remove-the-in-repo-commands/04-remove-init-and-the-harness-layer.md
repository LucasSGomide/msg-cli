# 04 — Remove init and the harness layer

**Roadmap:** [05](../../roadmap/05-remove-the-in-repo-commands/README.md) · **Scope:** back-end · **Depends on:** 01, 03

**Tier:** heavy — it cuts through most modules of the program and decides what the next three roadmap items build on

## Context

This project is a command-line tool called msg. Its main command so far was the installer. Run inside a code repository, it wrote the plan's folders and documents there, copied in the instructions and helper agents for an assistant, added small guard scripts and wired them into the assistant's settings, and put a few lines of its own into files the project already owned. It could do all of this for two different assistants, Claude Code and Codex, through a layer of code that knew each one's folders and file formats. It also had a small form that installed only a few instructions and nothing else.

The tool is moving the plan out of code repositories, so the installer has to go. This slice deletes it, with its small form, and with everything that existed only for it: the layer for the two assistants, the code that merged the guard scripts into settings, the code that added the tool's lines to shared files and to the list of files git ignores, and the questions it asked about those things. After this slice the tool offers three things only: a check of a project's settings file, the help text and the version. The installer's name is then an unknown command like any other.

Not everything the installer did is thrown away. A later item creates a project's planning folder in a new place, outside the code repository, and it needs the same starting content: the settings file, the planning folders with their introductions, the list of requirements, and one rule document for each part of the project. The code that writes those stays, reduced to exactly that. The settings file it writes no longer names an assistant, because nothing is installed for one. The logic that decides which parts a project has stays as well, and so do the questions about the project's kind, its sign-in and its rule documents, and the code that reads the settings of an unattended run. That last piece still needs the names of the two assistants, so the names move to a place that stays.

The template files that the installer copied are left exactly as they are. This repository's own installed copy of the tool is not touched either.

It is its own slice because it is the one large cut, and it comes after the smaller ones so that nothing else is in its way.

## Technical details

- **Back-end** — `src/cli.ts` loses the `init` case; its option table keeps `root` only and the three "contradict each other" checks go. `src/commands/init.ts` is deleted. `src/usage.ts` lists `msg check [--root <dir>]`, `-h, --help` and `-v, --version` and nothing about a removed command; its title line no longer says that msg scaffolds a project.
- **Back-end** — deleted whole: `src/core/blocks.ts`, `classify.ts`, `gitignore.ts`, `hookConfig.ts`, `settingsJson.ts`, `harness.ts` and `roles.ts`.
- **Back-end** — `src/core/description.ts` and `src/core/scaffold.ts` keep `describeScaffold`, `scaffold`, `FOLDER_READMES` and the rule-doc bodies. `describeScaffold` lists only whole files, in this order and with today's content: `project.yml`, the five folder READMEs (`docs/prompts` included), one rule doc per area, `docs/requirements.md`. The other entries and entry kinds, the marker constants, `describeSkills`, `scaffoldSkills`, `claudeBlock`, `healManifest`, `healManifestText`, `findAncestorManifest` and the `harness` and `harnesses` options go. `src/core/fs.ts` keeps `Recorder` with `record` and `writeIfAbsent` and the actions `created` and `kept`.
- **Back-end** — `src/core/tiers.ts` gains `HARNESSES`, the `Harness` type and `isHarness`, moved from `harness.ts`; `src/core/autopilot.ts` and `src/core/manifest.ts` import them from there and otherwise read as today. `manifest.ts` keeps `MANIFEST`, `STRUCTURE`, `REQUIREMENTS_FILE`, `renderManifest`, `readRecordedHarnesses` and `readRecordedVersion`. `renderManifest` takes no harnesses and writes no `harnesses:` line.
- **Back-end** — `src/core/shapes.ts` loses `SKILLS_ONLY_SHAPE` and every branch on it. `src/core/templates.ts` keeps the folder constants, `readProjectTemplate` and `readDocTemplate`, and a hook path constant a kept test still imports; `SKILLS`, `ROLES`, `PORTABLE_SKILLS`, `SHARES_FILES_OF`, `roleSource` and `parsePortableSkills` go. `src/prompts.ts` keeps `isInteractive`, `isCancellation`, `askShape` without its `skills-only` option, `askAuth` and `askSeed`.
- **Back-end** — the rule for every kept file: an export that nothing under `src/` and no kept test uses is deleted, and nothing else in it changes. An export named above as kept stays even when nothing uses it yet, as the questions in `src/prompts.ts` and `detectShape` do: a later item builds on it.
- **Back-end** — deleted test files: `test/unit/gitignore.test.ts`, `harness.test.ts`, `settingsJson.test.ts`, and `test/integration/agents.test.ts` and `harness.test.ts`. `test/integration/init.test.ts` keeps its cases on `check` and on the content `scaffold` writes, driven through `scaffold` and `check` directly; `test/unit/description.test.ts` and `core.test.ts` keep the cases on kept exports; `cli.test.ts` and `bin.test.ts` lose the `init` cases and gain the ones below, with the project for `check` written by `scaffold` into the system temporary folder. Their cases on the usage text look for `msg check` in place of `msg init`, and the case on an unknown flag runs `check`. `test/unit/autopilot.test.ts` calls `renderManifest` without harnesses.
- **Back-end** — a case in these files that proves what a template says keeps proving it by reading the file under `templates/`: the cases on `claude-block.md` and `Makefile.block` in `description.test.ts` and `init.test.ts` read `templates/project/`. A case that runs the engine on a scaffolded project (`init.test.ts`, the table in the tasks README; `bin.test.ts`, the project that passes its own check) writes the project with `scaffold`, copies `templates/scripts/roadmap-sync.mjs` into the project's `scripts/` itself, and runs that copy: `scaffold` no longer copies the engine, and the engine looks for `project.yml` from the folder it sits in.
- **Back-end** — no file under `templates/`, `.claude/` or `scripts/` changes, and neither does the `Makefile` or `CLAUDE.md`.

## Acceptance criteria

- [ ] `(unit)` `init` returns `2`, with `error: unknown command` and the usage text on stderr
- [ ] `(integration)` the built CLI run with `init` in an empty folder exits `2` and leaves the folder empty
- [ ] `(unit)` `describeScaffold` lists, in order, `project.yml`, the five folder READMEs, one rule doc per area and `docs/requirements.md`, and nothing else
- [ ] `(integration)` `scaffold` into an empty folder writes those files, the built CLI's `check` on it exits `0`, and a second `scaffold` reports every path as `kept` and changes no file
- [ ] `(unit)` the manifest `renderManifest` gives has no `harnesses` line, and `readRecordedHarnesses` reads it as `claude`
- [ ] `(unit)` the `autopilot` reader still takes a `claude.heavy` and a `codex.light` key, and still refuses a key with an unknown harness name
- [ ] `(unit)` `skills-only` is not a shape: `isShape` refuses it and the shape names are `api`, `web`, `both` and `docs-only`
- [ ] `(read)` the eight deleted source files are gone, and no file under `src/` or `test/` imports one; every test case the diff deletes tests removed code only, and a case on what a template says or on the engine is still there
- [ ] `(read)` `src/usage.ts` lists `check`, help and version, and names no other command or option
- [ ] `(read)` no file under `templates/`, `.claude/` or `scripts/` changed, and the `Makefile` and `CLAUDE.md` are as they were

## References

- [Roadmap item](../../roadmap/05-remove-the-in-repo-commands/README.md) — the full picture

## Implement with

No project skill covers this; work directly from this file.
