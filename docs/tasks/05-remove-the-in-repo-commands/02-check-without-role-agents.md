# 02 — Check without the role agents and the installer advice

**Roadmap:** [05](../../roadmap/05-remove-the-in-repo-commands/README.md) · **Scope:** back-end · **Depends on:** —

**Tier:** standard — a small change to one command, with tests in two files that assert its old output

## Context

This project is a command-line tool called msg. One of its commands, `check`, reads a project's settings file and reports whether every folder and document that the file names really exists. It prints one line for each path, marks a path that is gone, and fails when it finds one. It also prints the settings that an unattended run would use.

Over time the command took on a second job. An earlier version of the tool installed helper agents into a project, which are the briefs an unattended run starts by name. The command listed each of them and failed when one was missing. When it failed for that reason, or when it found no settings file at all, it told the reader to run the installer.

The installer is being removed, and the tool no longer puts helper agents into a project. A later version will deliver them another way, outside the project. So both parts of that second job are now wrong. A line that reports a helper agent as missing would fail a project that is in perfect order, and advice to run a command that no longer exists sends the reader nowhere.

This slice takes both away. The command keeps reporting the version recorded in the settings file, every path the file names, and the settings of an unattended run. It no longer lists helper agents, and a project without them passes. When there is no settings file in the folder it was pointed at, it says so in one line and tells the reader the two things that help: run it from a folder that has the file, or name that folder with the option for it.

It is its own slice because the command must stop using the code of the installer before that code can be deleted, and because the change is small enough to be checked on its own.

## Technical details

- **Back-end** — `src/commands/check.ts` loses the loop that prints `agents.<role>` lines, the `missingAgents` list and the "role agent(s) are missing" message, and its imports of `getHarness` and `ROLES`.
- **Back-end** — with no `project.yml` at the root it puts `error: no project.yml in <root> — run msg check from a folder that holds one, or pass --root <dir>` on stderr and returns `1`. `<root>` is the root as it was passed in.
- **Back-end** — the `msg_version` line, the `structure`, `areas` and `requirementsFile` lines, the `autopilot` lines for each harness the manifest records, the error for an unknown harness in the manifest, and the exit codes for a missing path and an unreadable `autopilot` block stay as they are.
- **Back-end** — the comment above the `msg_version` line explains it by `uninstall`; it is cut or says what is still true.
- **Back-end** — the cases in `test/integration/init.test.ts` and `test/integration/bin.test.ts` that assert an `agents.` line or the old message are changed to the new output or deleted. No other test file changes.

## Acceptance criteria

- [ ] `(integration)` `check` on a project whose role agent files were deleted prints no line that starts with `  agents.`, prints `project.yml is consistent` and returns `0`
- [ ] `(integration)` `check` on a folder with no `project.yml` puts exactly `error: no project.yml in <root> — run msg check from a folder that holds one, or pass --root <dir>` on stderr, prints nothing on stdout and returns `1`
- [ ] `(integration)` `check` on a project with a path that points at nothing still prints that path with `MISSING` and returns `1`
- [ ] `(integration)` `check` on a project whose manifest records `harnesses: [claude, codex]` prints the `autopilot.claude.<tier>` and the `autopilot.codex.<tier>` lines
- [ ] `(read)` `src/commands/check.ts` imports neither `getHarness` nor `ROLES`, and no text in it names `msg init` or `uninstall`

## References

- [Roadmap item](../../roadmap/05-remove-the-in-repo-commands/README.md) — the full picture

## Implement with

No project skill covers this; work directly from this file.
