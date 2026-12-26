# 03 — msg context --hook prints what a hook hands to a session

**Roadmap:** [12](../../roadmap/12-tell-a-session-which-project-it-is-in/README.md) · **Scope:** back-end · **Depends on:** 02

**Tier:** standard — one more output form, and a way to tell two refusals from the rest

## Context

This project is a command-line tool called msg. It supports planning software work in documents kept in a home, a git repository of the developer's own with one folder, called a project, for each code repository. The work is done by an AI coding assistant, Claude Code, in a session started inside the code repository. Two earlier slices built a command, `msg context`, that prints where a project's documents are and what the rules of the workflow are.

A person can run that command, but the assistant should not have to. Claude Code runs small scripts, called hooks, at fixed moments, and a hook can add text to what the assistant knows. To do so the hook must print its text in a fixed wrapping: one object in the JSON format that names the moment the hook ran at and carries the text to add. Building that wrapping in a shell script means escaping quotes and line breaks by hand, which is where such scripts go wrong.

This slice puts the wrapping into the command. With a new flag that names the moment, the command prints the finished object on one line. There are two moments. At the start of a session the assistant needs everything, so the text is the full context. At the start of a helper the assistant spawns for one job, called a sub-agent, the text is the short form: a helper has its own instructions and needs the paths, not the rules.

The hooks will run in every session on the machine, because the plugin they belong to is switched on for the user and not for one repository. Most sessions are in folders msg knows nothing about. There the command must print nothing at all, so that the assistant is told nothing and the developer sees no error. That holds for a folder that is in no git repository, and for a repository that no home has registered. Any other reason for not finding the project is one the developer should hear about, for example a repository registered in two homes. For those the command still succeeds, and the text it hands over is the one line of the error, so the assistant can tell the developer.

Whatever happens, the command ends successfully when the moment it is given is one of the two it knows. A hook that fails can disturb a session, and nothing here is worth that.

## Technical details

- **Back-end** — `src/cli.ts` gains the string option `hook`. `msg context --hook <event>` accepts `SessionStart` and `SubagentStart`; any other value throws `UsageError` (exit code `2`, one `error:` line on stderr).
- **Back-end** — for a valid event it prints one line, `{"hookSpecificOutput": {"hookEventName": "<event>", "additionalContext": "<text>"}}` as `JSON.stringify` writes it, and returns `0`. The text is the full context for `SessionStart` and the short one for `SubagentStart`. `--short` is not read with `--hook`. `<text>` is the lines the command prints, joined by line breaks, with none after the last.
- **Back-end** — when finding the project refuses because the folder is in no git repository, or because its repository is not registered in a home, it prints nothing on either stream and returns `0`.
- **Back-end** — for any other refusal it prints the same JSON shape with the refusal's one `error:` line as the text, and returns `0`. Nothing goes to stderr.
- **Back-end** — `Refusal` in `src/core/git.ts` gains an optional kind, and `findRegisteredProject` in `src/core/projects.ts` sets it for those two refusals, so that they are not told apart by the words of their message. `withProject` turns a refusal into `{ code, out, err }` and drops the error, so its result carries the kind too, for `context` to read. The messages do not change, and no other command reads the kind.
- **Back-end** — `src/usage.ts` says `--hook <event>` prints what a Claude Code hook hands on, and names the two events.
- **Back-end** — tests are added to `test/integration/context.test.ts`, under the same rules for `HOME`, `MSG_HOMES` and git's settings.

## Acceptance criteria

- [x] `(integration)` in a registered repository, `msg context --hook SessionStart` prints one line that parses as JSON, with `hookSpecificOutput.hookEventName` `SessionStart` and `additionalContext` equal to the output of `msg context` without its last line break, and returns `0`
- [x] `(integration)` `msg context --hook SubagentStart` does the same with `hookEventName` `SubagentStart` and the output of `msg context --short` without its last line break
- [x] `(integration)` in a folder that is in no git repository, and in a git repository that no home has registered, `--hook` prints nothing on standard output or standard error and returns `0`
- [x] `(integration)` for a repository registered in two homes, `--hook SessionStart` returns `0`, and the `additionalContext` is the one `error:` line that `msg where` prints there
- [x] `(integration)` `msg context --hook Stop` returns `2` with one `error:` line on standard error and nothing on standard output
- [x] `(read)` the usage text says what `--hook <event>` is for and names `SessionStart` and `SubagentStart`

## References

- [Roadmap item](../../roadmap/12-tell-a-session-which-project-it-is-in/README.md) — the full picture

## Implement with

No project skill covers this; work directly from this file.
