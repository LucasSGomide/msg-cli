# 02 — Update a full install

**Roadmap:** [02](../../roadmap/02-update-the-files-msg-installed/README.md) · **Scope:** back-end · **Depends on:** 01

**Tier:** heavy — it overwrites files in other people's projects, and the next slices build on its plan

## Context

This slice adds the update command to the tool, for projects that have the full setup. A developer opens a project that was set up some time ago, runs the command, and gets the files that today's version of the tool would install.

The files fall into three groups. The first group belongs to the tool by name: the instruction files for the assistant, called skills, and the descriptions of its helpers, called agents. They are created when they are missing and replaced when they differ, which is what the installer already does. The second group is five small scripts that the project's owner may have changed: four that guard how the assistant works, and one that keeps the planning tables correct. For these, the command looks at a list of fingerprints of every version ever released. A script that matches an old version was never edited, so it is replaced. One that matches nothing was changed by its owner, so it stays exactly as it is, and the report says so. The third group is the settings file that tells the assistant when to run the guarding scripts. The owner may have settings of their own in it, so the command only adds the entries that are missing.

The command never asks anything. It works out everything it would do before it writes the first byte, and prints one line for each file. When the developer asks for a dry run, it stops there. This order also means that a problem found early leaves the project untouched.

Files that were already current are not mentioned. When nothing at all has to change, the command says so in one line. That is also what the developer sees when they run it a second time.

The command does not create the project's own documents, such as the documents with its rules, because filling those in is the installer's job. It also leaves the files alone that the tool shares with the owner.

The project's description file is part of the next slice, and so is the version number. Projects that hold only a few skills come after that.

## Technical details

- **Back-end** — `src/commands/update.ts` exports `update(flags, version)` with the result shape of `src/commands/uninstall.ts`. `src/cli.ts` routes `msg update` to it with `--root` (default: the current folder) and `--dry-run`; `src/usage.ts` lists it with its two options. It never prompts and runs no git command.
- **Back-end** — `src/core/updatePlan.ts` builds the whole list of changes and writes nothing: path, `created`, `updated` or `kept`, the new content, whether it is executable, and the reason of a `kept`. The command prints the list and applies it, unless `--dry-run` is set.
- **Back-end** — the plan starts from `describeScaffold`, with the areas (`manifestAreas`) and harnesses (`readRecordedHarnesses`) of `project.yml`, and uses its `copied` and `settings-hook` entries only. An unknown harness prints the message that `uninstall` gives, exits 1 and writes nothing.
- **Back-end** — owned entries (skills, agents) are created or replaced. The other copied entries (hooks, `scripts/roadmap-sync.mjs`) are created when missing, passed over when equal to the current version, replaced when `src/core/released.ts` recognises them, and kept otherwise. Comparisons use `normalise`; a created or replaced hook gets mode `0o755`.
- **Back-end** — the hook configuration goes through the adapter's `mergeHookConfig`: a merge that changed something is `updated`, or `created` when there was no file. A file msg cannot read is `kept`, unchanged, and its reason says to correct it and run `msg update` again. It never says to delete it.
- **Back-end** — output lines: `  created <path>`, `  updated <path>`, `  kept    <path> — you changed it — to take msg's version, delete it and run msg update again`. Files already current are not listed. With nothing to create or update: `  nothing to do — the project is already up to date`. A dry run ends with `  dry run — nothing was written`. A kept file leaves the exit code at 0.
- **Back-end** — `msg init` and `msg uninstall` keep their behaviour and their output.

## Acceptance criteria

- [x] `(integration)` in a project with both harnesses, an older released version of a hook and of `scripts/roadmap-sync.mjs` is replaced by the current one, also when its line endings are CRLF, and each replaced hook is executable
- [x] `(integration)` an edited hook and an edited engine keep every byte, the output names each with its reason and what to do, and the exit code is 0
- [x] `(integration)` a missing hook, engine, skill and agent are created, the hook executable, and a changed `msg-*` skill and agent are replaced
- [x] `(integration)` missing hook entries are added to `.claude/settings.json` and `.codex/hooks.json` and the owner's own settings stay
- [x] `(integration)` a hook configuration that is not valid JSON keeps every byte and is reported as kept, with a line that does not say to delete it
- [x] `(integration)` no rule doc, folder README or requirements file is created, and `CLAUDE.md`, `AGENTS.md` and `Makefile` are not changed
- [x] `(integration)` `--dry-run` prints the same file lines as the real run and changes nothing on disk
- [x] `(integration)` a second run right after the first changes nothing and prints that there is nothing to do
- [x] `(integration)` an unknown harness in `project.yml` prints the message of `uninstall`, exits 1 and writes nothing
- [x] `(unit)` `msg update` takes `--root` and `--dry-run` on the command line, and the usage text lists the command with both options

## References

- [Roadmap item](../../roadmap/02-update-the-files-msg-installed/README.md) — the full picture

## Implement with

No project skill covers this; work directly from this file.
