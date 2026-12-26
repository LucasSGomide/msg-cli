# 02 — A hook says what is half done when a session ends

**Roadmap:** [13](../../roadmap/13-keep-the-branch-guard-and-replace-the-two-gates/README.md) · **Scope:** back-end · **Depends on:** 01

**Tier:** standard — one short script and its registration, tested with a search path built for each case

## Context

This project is a command-line tool called msg. Part of it is a plugin for the AI coding assistant Claude Code: a folder the assistant loads, holding instructions, helpers and hooks. A hook is a small shell script the assistant's program runs at a fixed moment. The plugin already has two, which tell a session at its start which project it is in.

msg plans work in task files with acceptance criteria written as checkboxes. A task is accepted by ticking all of them. A check used to stand at the moment of a merge and refuse when a task was accepted only half way. The task files have moved out of the code repository into a home, a repository of the developer's own, so a merge no longer carries them and that check has nothing to look at. A later slice removes it.

This slice adds what takes its place: a hook that runs when a session ends. It asks msg what is half done in the project of the folder the session worked in, using the quiet form of the status command that the previous slice built. When there is something, the developer sees one line that names the project, followed by the lines: each task file with some boxes ticked and some not, and each hand-run test script with open steps. When there is nothing, the session ends as it always did. The hook informs and never blocks.

Two details come from how Claude Code treats this moment. A hook at the end of a session can show the developer only what it writes to its error output, so that is where the notice goes. And such a hook is given one and a half seconds unless its registration says otherwise, which is too little for a command that reads a folder of documents, so the registration asks for ten.

The plugin is switched on for the whole machine, so the script runs at the end of every session, also in folders msg knows nothing about and on machines where msg is not installed. There it must be invisible: no output, and a successful end in every case.

No test may start Claude Code. The script is tested the way Claude Code would run it: with the note it would pass on the script's input, and a search path the test builds for the case.

## Technical details

- **Back-end** — `plugin/hooks/session-end.sh` is a new `bash` script, executable in git. It reads `cwd` from the JSON on stdin with `jq` and runs `msg status --quiet --root <cwd>`.
- **Back-end** — when that prints lines, the script runs `msg where --root <cwd>` and writes to stderr the line `msg: half done in <project>`, where `<project>` is the last part of the folder `msg where` prints, followed by the lines. It writes nothing to stdout. When there are no lines it writes nothing at all.
- **Back-end** — it exits `0` in every case, also when `msg` fails. What `msg` writes to stderr is never passed on, so a failure shows the developer nothing. With `jq`, `msg` or `git` missing from the `PATH` it prints nothing; without `git`, `msg` itself fails.
- **Back-end** — `plugin/hooks/hooks.json` gains `SessionEnd` with one entry and no `matcher`. Its hook is of type `command`, with the command `"\"${CLAUDE_PLUGIN_ROOT}\"/hooks/session-end.sh"` and `"timeout": 10`. The two events already there are not changed.
- **Back-end** — tests go in `test/integration/session-hooks.test.ts` or a new file beside it, built the same way: the script is run with `bash`, a payload holding `cwd` on stdin, and a `PATH` the test builds in a temporary folder holding links to only the programs the case needs. The machine's own `PATH` is never appended. Homes and repositories are created in the temporary folder, with `HOME`, `MSG_HOMES` and git's settings pointed there.
- **Back-end** — the test of `hooks.json` in `test/unit/plugin-shape.test.ts` follows: it expects the third event with its timeout and checks that the script is executable.
- **Back-end** — `README.md` gains a short part after "The session context" that says the end of a session prints what is half done in the project, that it says nothing when there is nothing or the repository is not registered, and that nothing blocks a merge.

## Acceptance criteria

- [x] `(integration)` given a payload whose `cwd` is a registered repository with one task accepted half way, `session-end.sh` writes to stderr `msg: half done in <project>` followed by the lines `msg status --quiet` prints there, writes nothing to stdout, and exits `0`
- [x] `(integration)` given a registered repository with nothing half done, the script prints nothing and exits `0`
- [x] `(integration)` given a `cwd` in a git repository that no home has registered, the script prints nothing and exits `0`
- [x] `(integration)` with no `msg`, with no `jq` and with no `git` on the `PATH`, and with a `msg` that writes to stderr and fails, the script prints nothing and exits `0`
- [x] `(unit)` `plugin/hooks/hooks.json` registers `SessionEnd` with no matcher, the command written `"${CLAUDE_PLUGIN_ROOT}"/hooks/session-end.sh` and a `timeout` of `10`, and the script exists and is executable
- [x] `(read)` the README says the end of a session prints what is half done, when it says nothing, and that nothing blocks a merge

## References

- [Roadmap item](../../roadmap/13-keep-the-branch-guard-and-replace-the-two-gates/README.md) — the full picture; its Technical References record what the Claude Code documentation says of a `SessionEnd` hook's time limit, of stderr, of `${CLAUDE_PLUGIN_ROOT}` in a hook command and of the top-level `hooks` key

## Implement with

No project skill covers this; work directly from this file.
