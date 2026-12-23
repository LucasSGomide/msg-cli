# 02 — Update the files msg installed

**Depends on:** 01 · **Status:** done · **Estimate:** 8 · **Merged:** 2026-12-23

## Context

This project is a command-line tool called msg. A developer runs it once in a project, and it installs a way of planning work: instructions for an assistant, a few small scripts, and a set of documents. The tool keeps improving, so the files it installed last month are older than the ones it would install today. This item adds a command that brings a project up to date.

Today there is no good way to do that. A developer can run the installer again, but the installer is careful. It never overwrites a file that already exists, because the file may hold changes the developer made. Only the skills and agents, which are the instruction files that belong to the tool by name, are replaced. Everything else stays at the version it had on the first day. The scripts that guard a project, the program that keeps the planning tables correct and the version number in the project's description file all grow old quietly. Three projects were recently upgraded by hand. Each script was compared with the history of this tool, deleted and installed again. That took a long time and it is easy to get wrong.

The new command is called update. The developer runs it inside the project, or names the project's folder, and it does the whole job in one step. It asks no questions, because it is built so that it can do no harm. The idea is simple. The tool carries a list of fingerprints, one for each version of these files it has ever released. A fingerprint is a short code calculated from the content of a file, and two files have the same one only when their content is the same. When a file in the project matches a fingerprint on the list, it is an old copy that nobody has touched, so replacing it loses nothing. When it matches none, someone has changed it. Then the file belongs to that person, and the command leaves it alone and says so.

The report is short and uses the words the installer already uses. Each file that was created, updated or kept gets one line. A kept file also gets a reason and a way forward: delete the file and run the command again to take the tool's version. Files that were already right are not mentioned. At the end, the developer sees the old and the new version number. Someone who wants to look first can ask for a dry run, which prints the same report and writes nothing. Running the command a second time changes nothing, and it says that too.

Some projects took only a few skills and none of the planning files. There the command refreshes the skills that are present, and adds none. It also refuses to work where it would be guessing. A folder in which the tool never installed anything, a project that was set up by a newer version of the tool, and a project that names an assistant the tool does not know each end with one clear sentence, before any file is touched.

The list of fingerprints needs care of its own. It is made from the history of this project by a small program that only the maintainer runs. If the maintainer changes one of the installed files and forgets to add its fingerprint, projects with that version would later be told that they had edited it. So a test fails when the current version is missing from the list, and the failure names the command to run.

This item covers whole files only. Two files are shared between the tool and the project's owner, with a marked section in the middle that belongs to the tool. Updating such a section without touching the text around it is a different problem, and the next item handles it.

## Technical Details

### Back-end

**The command.** `src/commands/update.ts` exports `update(flags, version)`, with the result shape of `src/commands/uninstall.ts` (`code`, `out`, `err`). `src/cli.ts` routes `msg update` to it with `--root` and `--dry-run`, and `src/usage.ts` lists it with its two options. It never prompts.

**Plan first, then write.** The command builds a list of file changes without writing, prints it, and applies it unless `--dry-run` is set, as `uninstall` does with `buildPlan`. That is what makes the dry run the same code path and what lets every error stop before the first write. The planning part is a new module, `src/core/updatePlan.ts`. Each planned change holds the path, one of `created`, `updated` or `kept`, the new content, whether the file is executable, and the reason of a `kept`.

**Which files.** With a `project.yml`, the plan starts from `describeScaffold` in `src/core/description.ts`, given the areas (`manifestAreas`) and the harnesses (`readRecordedHarnesses`) that the manifest records. It uses the `copied` and `settings-hook` entries only. It passes over the rule docs, the folder READMEs and the requirements file, which are `file` entries, and the `appended` entries, which are the shared files of the next item.

**Owned entries**, which are the skills and the role agents, are created when missing and replaced when different, as `Recorder.writeOwned` does. **The other copied entries**, which are the hooks and `scripts/roadmap-sync.mjs`, are created when missing, passed over when they equal the current version, replaced when their hash is in the record, and kept otherwise. A created or replaced hook gets mode `0o755`. Every comparison uses `normalise` from `src/core/classify.ts`.

**The hook configuration** is merged with the adapter's `mergeHookConfig`. A merge that changed something is `updated`, or `created` when the file was missing. A file that msg cannot read as hook configuration is `kept`, and its reason says to correct the file and run `msg update` again, because deleting it would lose the owner's settings.

**The manifest.** `project.yml` is written last, after every other write worked. The text that `healManifest` in `src/core/scaffold.ts` produces is split into a pure function that both commands use, so `init` keeps its behaviour. A second pure function in `src/core/manifest.ts` sets `msg_version`: it replaces only the value on the existing line, keeping a comment behind it and the line ending, and with no such line it adds one directly before the first top-level key. The comment on `EXPECTED_TOP_LEVEL_KEYS` is corrected: after an update it is safe to write the running version, because a kept file does not match the running templates and `uninstall` leaves what does not match.

**A skills-only install** has no `project.yml`. `detectSkillsOnlyHarnesses` in `src/core/plan.ts` finds the harnesses. For each one, only the portable skills whose `SKILL.md` is on disk are described with `describeSkills`, and planned as owned entries.

**The record.** `src/core/releasedVersions.json` maps each installed path to the list of SHA-256 hashes of its released versions, over the normalised text: the four hooks under `.claude/hooks/`, the four under `.codex/hooks/` after the Codex adapter's `renderText`, and `scripts/roadmap-sync.mjs`. `src/core/released.ts` imports it, so the bundler puts it into `dist/cli.js`, and answers whether a text is a released version of a path. It is not under `templates/`.

**The developer script.** `test/tools/record-versions.ts` reads every version of each template from the git history of this repository, adds the one in the working tree, and writes the record. It only ever adds: a hash that is already in the file stays, so a shallow clone loses nothing. It runs as `npm run record-versions`, with no new dependency. The one change that `renderText` had since Codex support began added a replacement for the agents folder, and no version of these files before that change names that folder, so today's `renderText` gives the text that projects received.

**The guard.** A unit test renders the current hooks and engine for each harness and checks that each is in the record. When one is not, the failure names `npm run record-versions`. It does not read the git history, because CI checks out one commit.

**Output.** One line for each change, in the layout of `init`: `  created <path>`, `  updated <path>` and `  kept    <path> — you changed it — to take msg's version, delete it and run msg update again`. Files that are already current are not listed. Then `  0.1.0 → 0.2.0`, with `unknown` as the old version when the manifest recorded none. When nothing has to change, the line `  nothing to do — the project is already up to date` takes the place of the version line. A dry run ends with `  dry run — nothing was written`. A skills-only install records no version, so it has no version line.

**Errors** go to standard error with exit code 1 and nothing is written, as `uninstall` does: no `project.yml` and no `msg-*` skill, which says that nothing here was installed by msg and names `msg init`; a recorded version newer than the running one, which says to update msg first; and an unknown harness, with the message that `uninstall` gives. Versions are compared by their three numbers. A kept file is not an error, and the exit code is 0.

The project has no rule doc for the back-end. `docs/naming.md` is the only rule doc and holds no rule yet, so the work follows the code under `src/` and the conventions in `CLAUDE.md`.

### Front-end

None. The item has no screen.

### Technical References

- None. The brief asked for no research.

## As built

- The usage text said "Nothing is ever overwritten", which stopped being true. It now says "Nothing you write is ever overwritten", as the README does.
- When files changed and the version did not, the report still ends with a version line, `X → X`.
- A recorded `msg_version` that is not a version counts as unknown, so it never blocks an update.
- A write that fails halfway surfaces its raw error, as in `msg init`. `project.yml` is written last, so the old version stays on record and the command can be run again.

## Blockers

- None.
