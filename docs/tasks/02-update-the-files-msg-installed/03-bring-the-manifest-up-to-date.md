# 03 — Bring the manifest up to date

**Roadmap:** [02](../../roadmap/02-update-the-files-msg-installed/README.md) · **Scope:** back-end · **Depends on:** 02

**Tier:** standard — a careful edit of one file, with every rule decided

## Context

Every project with the full setup has a description file, called the manifest. It says where the planning documents live, which assistants the project uses, and which version of the tool set it up. The owner edits it by hand and writes comments in it. The update command from the slice before this one replaces old files, but it does not touch the manifest yet. So after an update, the project still claims to be on the old version. This slice completes the job.

Two things change in the file. A setting that newer versions of the tool expect, and that this file does not have yet, is filled in, the way the installer already does it. And the recorded version becomes the version that is running. If no version was ever recorded, the line is added. Everything else stays as the owner wrote it, including their comments, the order of the lines and the kind of line endings.

The version is written last, after every other file was written without a problem. If something goes wrong halfway, for example because a folder cannot be written, the file still shows the old version. The developer can then solve the problem and run the command again.

The developer sees the result at the end of the report: the old version, an arrow and the new version. When the old one was never recorded, the report says that it is unknown.

The recorded version also protects against a mistake. When the project was last touched by a newer version of the tool than the one that is running, an update would really be a step back. The command then stops before it writes anything and tells the developer to update the tool first.

It is its own slice because the rules for editing a file that a person writes by hand are different from the rules for replacing a file that belongs to the tool.

## Technical details

- **Back-end** — the text change of `healManifest` (`src/core/scaffold.ts`) moves into a pure function that `healManifest` and the update plan both use. `msg init` keeps its behaviour and its output.
- **Back-end** — a new pure function in `src/core/manifest.ts` sets `msg_version` in the manifest text. On the existing line it replaces only the value and keeps a comment behind it and the line ending. With no such line, it adds one directly before the first top-level key. No other byte changes.
- **Back-end** — `project.yml` is one entry of the update plan, `updated` when its text changed, and it is written after every other entry. A write that fails before it leaves `project.yml` as it was.
- **Back-end** — after the file lines comes `  <old> → <new>`, such as `  0.1.0 → 0.2.0`, with `unknown` when no version was recorded. A dry run prints it too, before its own last line. The "nothing to do" line takes its place when nothing had to be created or updated.
- **Back-end** — a recorded version newer than the running one stops the command before any write, with exit code 1 and one sentence on standard error that says to update msg first. Versions compare by their three numbers, so `0.10.0` is newer than `0.9.0`, and a pre-release tag behind them is ignored. A recorded value that is not a version counts as unknown.
- **Back-end** — the comment on `EXPECTED_TOP_LEVEL_KEYS` in `src/core/manifest.ts` is corrected: `msg update` may write the running version, because a file it kept does not match the running templates, and `uninstall` leaves what does not match.

## Acceptance criteria

- [ ] `(integration)` after an update from an older recorded version, `project.yml` holds the running version and the last output line is `<old> → <new>`
- [ ] `(integration)` `msg uninstall` after an update removes the updated files and leaves an edited hook
- [ ] `(unit)` setting the version changes only the value: a comment on the same line, every other line, their order and CRLF line endings stay
- [ ] `(unit)` a manifest with no `msg_version` gets the line before its first top-level key and nothing else changes
- [ ] `(integration)` a missing `requirementsFile` key is filled in and no requirements file is created
- [ ] `(integration)` a manifest with no recorded version is reported as `unknown → <new>`
- [ ] `(integration)` with an older recorded version, `--dry-run` prints the `project.yml` line and the version line and writes nothing; after the real run, a second run changes nothing and prints the "nothing to do" line in place of the version line
- [ ] `(integration)` when another write fails, `project.yml` keeps every byte
- [ ] `(integration)` a recorded version newer than the running one, `0.10.0` against `0.9.0` included, exits 1 with a sentence that says to update msg, and writes nothing
- [ ] `(read)` the comment on `EXPECTED_TOP_LEVEL_KEYS` says why `msg update` may write the version

## References

- [Roadmap item](../../roadmap/02-update-the-files-msg-installed/README.md) — the full picture

## Implement with

No project skill covers this; work directly from this file.
