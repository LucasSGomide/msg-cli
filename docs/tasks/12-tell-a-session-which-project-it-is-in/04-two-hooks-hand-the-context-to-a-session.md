# 04 — Two hooks hand the context to a session and to each sub-agent

**Roadmap:** [12](../../roadmap/12-tell-a-session-which-project-it-is-in/README.md) · **Scope:** back-end · **Depends on:** 03

**Tier:** standard — two short scripts and their registration, tested with a search path built for each case

## Context

This project is a command-line tool called msg. Part of it is a plugin for the AI coding assistant Claude Code: a folder the assistant loads, holding instructions, helpers and hooks. A hook is a small shell script the assistant's program runs at a fixed moment. Earlier slices built a command, `msg context`, that prints which project a session is in, where its planning documents are and what the rules are, and gave it a form that prints the text in the wrapping a hook must use.

Nothing calls that command yet. This slice adds the two hooks that do, and the file that registers them with the plugin. Until now the plugin held hook scripts but no registration, so Claude Code ran none of them.

The first hook runs when a session starts. Claude Code runs it again after it has compressed a long conversation to make room, which is exactly when the assistant has forgotten the rules. It adds the full context. The second runs when the assistant starts a helper for one job, called a sub-agent, and adds the short form: the names and paths, without the rules. It exists because it is not known whether what the first hook adds also reaches a helper.

Both scripts are a few lines on purpose. Each reads, from the note Claude Code passes it, which folder the session works in, and calls the command for that folder. Everything that takes thought is in the command, where it is tested like the rest of the tool.

The plugin is switched on for the whole machine, so these scripts run in every session, also far from any msg project, and on machines that are only half set up. They must never break a session. When the tool that reads the note is not installed, both scripts say nothing. When the msg command itself is not installed, the helper's hook says nothing, and the session's hook adds one line that says the command is missing and how to install it, so the developer learns why nothing else works. In a repository msg does not know, the command prints nothing and so do the scripts. In every case the scripts end successfully.

No test may start Claude Code, so a script is tested the way Claude Code would run it: with the same note on its input, and with a search path the test builds for the case.

## Technical details

- **Back-end** — `plugin/hooks/hooks.json` holds one object with a top-level `hooks` key. Under it, `SessionStart` has one entry with no `matcher` whose hook is of type `command` with the command `"\"${CLAUDE_PLUGIN_ROOT}\"/hooks/session-start.sh"`, and `SubagentStart` has one whose command is `"\"${CLAUDE_PLUGIN_ROOT}\"/hooks/subagent-start.sh"`. No other event is registered here.
- **Back-end** — `plugin/hooks/session-start.sh` and `plugin/hooks/subagent-start.sh` are new `bash` scripts, executable in git. Each reads `cwd` from the JSON on stdin with `jq` and runs `msg context --hook SessionStart --root <cwd>`, or `SubagentStart`, passing on what it prints.
- **Back-end** — with no `jq` on the `PATH`, both print nothing. With no `msg` on the `PATH`, `session-start.sh` prints `{"hookSpecificOutput": {"hookEventName": "SessionStart", "additionalContext": "<one line>"}}`, where the line says the msg command is not on the `PATH` and names `make install-local`, and `subagent-start.sh` prints nothing. Both always exit `0`, also when `msg` itself fails.
- **Back-end** — the four older scripts in `plugin/hooks/` are not edited and not registered.
- **Back-end** — tests go in `test/integration/hooks.test.ts` or a new file beside it: a script is run with `bash`, a payload holding `cwd` and `hook_event_name` on stdin, and a `PATH` the test builds in a temporary folder: one holding a `msg` that runs the built `dist/cli.js`, one without `msg`, one without `jq`. Each such folder holds links to only the programs the case needs (`bash`, `git`, `node`, `jq` and what the scripts call), and the machine's own `PATH` is never appended: this machine has a `msg` and a `jq` on it. Homes and repositories are created in the temporary folder, with `HOME`, `MSG_HOMES` and git's settings pointed there.
- **Back-end** — `test/unit/plugin-shape.test.ts` gains the shape of `hooks.json`: it parses, has the top-level `hooks` key, each command is written as above, and each script it names exists and is executable.
- **Back-end** — `README.md` gains a short part that says what the session context holds, that the hook at the start of a session adds all of it and the hook at the start of a sub-agent the short form, and that both say nothing in a repository that is not registered.

## Acceptance criteria

- [x] `(unit)` `plugin/hooks/hooks.json` parses, has a top-level `hooks` key, registers `SessionStart` with no matcher and `SubagentStart`, each with its command written `"${CLAUDE_PLUGIN_ROOT}"/hooks/<file>`, and each script it names exists and is executable
- [x] `(integration)` given a payload whose `cwd` is a registered repository, `session-start.sh` prints the JSON that `msg context --hook SessionStart` prints there, and `subagent-start.sh` the JSON of `--hook SubagentStart`, and both exit `0`
- [x] `(integration)` given a `cwd` in a git repository that no home has registered, both scripts print nothing and exit `0`
- [x] `(integration)` with no `msg` on the `PATH`, `session-start.sh` prints JSON whose `additionalContext` is one line that names `make install-local`, `subagent-start.sh` prints nothing, and both exit `0`
- [x] `(integration)` with no `jq` on the `PATH`, both scripts print nothing and exit `0`
- [x] `(read)` the README says what the context holds, which hook adds which form, and that both say nothing in a repository that is not registered

## References

- [Roadmap item](../../roadmap/12-tell-a-session-which-project-it-is-in/README.md) — the full picture; its Technical References record what the Claude Code documentation says of `hooks.json`, `${CLAUDE_PLUGIN_ROOT}`, `SessionStart` after a compaction and `SubagentStart`

## Implement with

No project skill covers this; work directly from this file.
