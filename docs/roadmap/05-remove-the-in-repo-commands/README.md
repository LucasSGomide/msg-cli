# 05 — Remove the in-repo commands

**Depends on:** — · **Status:** done · **Estimate:** 8 · **Merged:** 2026-12-26

## Context

This project is a command-line tool called msg. Until now its job was to install a way of planning work into another project. One command, the installer, wrote many things into the repository it was run in: the instructions that an assistant such as Claude Code follows, small scripts that guard the assistant's actions, the folders and documents that hold the plan, and a few lines added to files the project already owned, such as the list of files that git ignores and the file with the project's short commands. Four more commands kept that installation alive. One brought it up to a newer version, one removed it again, one added a rule document for a new part of the project, and one converted an old layout of the plan into the current one.

That design has a cost that only shows in a repository that is shared. Everything the installer writes becomes part of that repository's history, or has to be hidden from it by hand. A planning tool that one developer uses for themselves then shows up in files that the whole team owns. In one work repository this already goes wrong every day: the edited shared files have to be set aside before every update from the team, and put back afterwards.

The answer is to move the plan out of the code repository. A later item creates a separate place for it, a repository of the developer's own that holds one folder for each code repository they plan. Nothing is written into the code repository any more. This item is the first step, and it only takes things away. It removes the five commands that write into a code repository, and every part of the program that only those commands used.

What goes is large. The installer goes, including its smaller form that installed only a few of the assistant's instructions. The update, removal, new-area and conversion commands go. With them goes the code that added and recognised the tool's own sections in shared files, the code that merged the guard scripts into the assistant's settings, and the layer that translated everything for two different assistants. The tool also kept a record of every version of its files that it ever released, so that an untouched old file could be told from an edited one. Only the update command needed it, so the record, the small program that produced it and its saved examples go as well. Every test of a removed thing is deleted with it.

What stays is chosen with the next items in mind. The code that writes a project's settings file, its planning folders with their introductions, its list of requirements and one rule document for each part of the project is kept, because a later item uses the same code to create a project folder in the new place. The logic that decides which parts a project has, from its kind and from whether it has a sign-in, is kept for the same reason. So are the questions the tool asks on a terminal, and the code that reads the settings of an unattended run. The one command that remains, apart from help and version, checks that every path named in a project's settings file exists. It used to report on the assistant's helper files too, and to advise running the installer. Both of those lines go, because neither thing exists any more.

The files the installer used to copy are not deleted. They are the source that a later run will package in another way, so they stay exactly as they are. Many tests prove what those files say, and some of them reached the files by running the installer first. Those tests now read the files directly. This repository also plans its own work with a copy of the tool that was installed the old way. That copy is left alone, and it keeps working.

The package gets a new version number, and its one-line description stops promising an installer. The main page of the project and the help text of the tool describe only what is left. After this item the tool does very little, and that is intended: the items that follow build the new commands on what was kept.

## Technical Details

### Back-end

The project has no rule doc for the back-end. `docs/naming.md` is the only rule doc and holds no rule yet, so the work follows the code under `src/` and the conventions in `CLAUDE.md`. The brief's guardrails hold throughout: nothing under `templates/`, `.claude/` or `scripts/`, and neither msg block in the `Makefile` and `CLAUDE.md`, is changed.

**The commands.** `src/cli.ts` keeps the `check` case and the `help` and `version` branches, and loses the cases for `init`, `update`, `uninstall`, `migrate-roadmap` and `add-area`. Each of those names then falls to the default branch, which already prints `error: unknown command` with the usage text and returns `2`. The option table keeps `root` only, and the three "contradict each other" checks go with their flags. `src/commands/init.ts`, `update.ts`, `uninstall.ts`, `add-area.ts` and `migrate-roadmap.ts` are deleted.

**The code only they used.** These files are deleted whole: `src/core/blocks.ts` and `src/core/classify.ts` (the marker blocks and the edited-or-not comparison), `src/core/gitignore.ts` (the `.gitignore` block), `src/core/hookConfig.ts` and `src/core/settingsJson.ts` (the hook-configuration merge), `src/core/harness.ts` and `src/core/roles.ts` (the harness layer and the role parser that only fed it), `src/core/plan.ts` and `src/core/updatePlan.ts` (the uninstall and update plans), and `src/core/released.ts` with `src/core/releasedVersions.json`. `test/tools/record-versions.ts`, the `record-versions` script in `package.json` and `test/fixtures/released/` are deleted. `test/tools/parity.mjs` stays: it belongs to the engine.

**What is kept, and what it loses.** The rule for every kept file is that an export which nothing under `src/` and no kept test uses is deleted, and nothing else in it changes.

- `src/core/description.ts` and `src/core/scaffold.ts` keep `describeScaffold`, `scaffold`, `FOLDER_READMES` and the rule-doc bodies. `describeScaffold` then lists only whole files: `project.yml`, the five folder READMEs (`docs/prompts` included), one rule doc per area, and `docs/requirements.md`, in that order and with the same content as today. The entries for the engine copy, the `Makefile` block, the instructions block, the hooks, the hook configuration, the skills and the role agents go, and with them the entry kinds `appended`, `copied` and `settings-hook`, the marker constants, `describeSkills`, `scaffoldSkills`, `claudeBlock`, `healManifest`, `healManifestText` and `findAncestorManifest`. The `harness` and `harnesses` options go.
- `src/core/fs.ts` keeps `Recorder` with `record` and `writeIfAbsent`, and the `created` and `kept` actions. Every other method served a deleted entry kind.
- `src/core/manifest.ts` keeps `MANIFEST`, `STRUCTURE`, `REQUIREMENTS_FILE`, `renderManifest`, `readRecordedHarnesses` and `readRecordedVersion`. `renderManifest` no longer takes harnesses and no longer writes a `harnesses:` line: nothing installs into a harness, and the project folder a later item creates has no such key. `readRecordedHarnesses` stays because `check` still reads the key from manifests that have it, and a manifest without it still counts as `claude`.
- `src/core/tiers.ts` gains the two harness names: `HARNESSES`, the `Harness` type and `isHarness` move there from the deleted `harness.ts`. They are the vocabulary of the `autopilot` block (`claude.heavy`, `codex.light`), which `src/core/autopilot.ts` keeps reading exactly as today, and of `readRecordedHarnesses`.
- `src/core/shapes.ts` loses the `skills-only` shape: `SKILLS_ONLY_SHAPE` and every branch on it go, and `Shape` is the four keys of `SHAPES`. `detectShape`, `areasForShape` and `supportsAuth` are otherwise unchanged. `src/core/areas.ts` is unchanged.
- `src/core/templates.ts` keeps the folder constants and `readProjectTemplate` and `readDocTemplate`. The lists `SKILLS`, `ROLES`, `PORTABLE_SKILLS` and `SHARES_FILES_OF`, `roleSource`, `parsePortableSkills` and the hook path constants go when no kept test uses them.
- `src/prompts.ts` keeps `isInteractive`, `isCancellation`, `askShape` (without its `skills-only` option), `askAuth` and `askSeed`. The harness, skills, uninstall, migrate and `.gitignore` questions go.

**`msg check`.** `src/commands/check.ts` keeps the `msg_version` line, the `structure`, `areas` and `requirementsFile` lines, and the `autopilot` lines for each harness the manifest records. It loses the `agents.<role>` lines and the "role agent(s) are missing" message. With no `project.yml` at the root it prints `error: no project.yml in <root> — run msg check from a folder that holds one, or pass --root <dir>` and returns `1`. The comment that explains the `msg_version` line by `uninstall` is rewritten or cut.

**Tests.** A test file whose subject is deleted is deleted: `test/unit/blocks.test.ts`, `gitignore.test.ts`, `harness.test.ts`, `migrate-roadmap.test.ts`, `released.test.ts`, `settingsJson.test.ts` and `uninstall-core.test.ts`, and `test/integration/agents.test.ts`, `harness.test.ts`, `migrate-roadmap.test.ts`, `uninstall.test.ts` and `update.test.ts`. In the files that stay, a case that tests a removed command, a harness rendering or one of the deleted lists is deleted, and a case that proves what a template says keeps proving it by reading the file under `templates/`: the skill and role tests list the folders on disk in place of `SKILLS` and `ROLES`, a role's `access` and `tier` are read from its frontmatter, and `test/integration/pack.test.ts` checks the tarball against the folders on disk. `test/integration/address-review.test.ts` and `stack-review.test.ts` ran their script from a folder the installer filled. They now build that folder themselves in the system temporary folder: the skill's own files, plus the files `msg-code-review` keeps beside its `SKILL.md`, which is what an installed copy of those two skills holds. `test/integration/init.test.ts` keeps its cases on `check` and on the content `scaffold` writes, driven through `scaffold` and `check` directly. `test/unit/description.test.ts` and `test/unit/core.test.ts` keep the cases on the kept exports. `test/unit/cli.test.ts` and `test/integration/bin.test.ts` gain the cases of this item: each of the five removed names exits `2` with `unknown command`, and the built bin runs `check` against a project that `scaffold` wrote. The engine tests, the review-script tests and the hook tests keep every case that does not go through deleted code.

**The package.** `package.json` becomes version `0.3.0`. Its description becomes `The msg planning workflow from the command line — check a project's planning docs.` and the keyword `scaffold` goes. `package-lock.json` follows the version. The `files` list stays, because the kept code reads `templates/project/` and `templates/docs/` at run time and the pack test asserts the payload.

**Usage text and README.** `src/usage.ts` lists `msg check [--root <dir>]`, `-h, --help` and `-v, --version`, and nothing about the removed commands. In `README.md` the "Commands" section lists the same three and describes `check`. The sections that describe the installer go: "What it installs", "Ignoring the generated paths", "If your project uses a formatter" and "Installing from this checkout". One short paragraph near the top says that this version installs nothing into a repository, that the skills, agents, hooks and engine under `templates/` are the source a later version delivers another way, and that `0.2.0` is the last version with `init`. The sections on the workflow, unattended runs and code review describe the skills, which still exist, and stay; a sentence in them that tells the reader to run a removed command is cut or reworded. "Development" loses nothing but a mention of a removed script, if it has one.

### Front-end

None. The item has no screen.

### Technical References

- None. The brief asked for no research.

## As built

- A removed command typed with one of its old flags, such as `msg update --dry-run`, answers `Unknown option` with exit `2`, not "unknown command": the command line parses flags before the command name.
- The sync engine still tells the reader to run `msg migrate-roadmap` (`templates/scripts/roadmap-sync.mjs:430`), a command this item removed. Nothing under `templates/` could change in this run.
- The README names `0.2.0` as the last version with the old `init`. Whether `0.2.0` is on npm or only a git tag was not checked.

## Blockers

- None.
