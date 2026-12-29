# 12 — Tell a session which project it is in

**Depends on:** 11 · **Status:** done · **Estimate:** 8 · **Merged:** 2026-12-29

## Context

This project is a command-line tool called msg. It supports a way of planning software work in documents: roadmap items, task files with acceptance criteria, and a few rules about how they are kept. Most of the work is carried out by an AI coding assistant, Claude Code, in a working session that a developer starts inside a code repository. The assistant can only follow the rules it has been told, so something has to tell it at the start of each session.

That used to be a block of text in a file at the top of the code repository, which the assistant reads whenever it starts there. An installer wrote the block and kept it up to date. The block said where the planning documents were, which command recomputes their tables, and what the rules of the workflow are: record requirements first, never reuse a number, create a branch before editing code, accept a task by ticking every box.

Two things have changed. The planning documents no longer live in the code repository. They live in a home, a git repository of the developer's own, with one folder for each code repository; such a folder is called a project. And msg no longer writes anything into a code repository, so the block is gone, and it would be wrong anyway: it describes documents at the top of the repository, a `Makefile` and guards that no longer exist. A session started today knows nothing about the project it is in, not even that there is one.

This item gives the rules a new way to reach the session. It has two parts.

The first is a command, `msg context`. Run in a registered repository, it prints a short text in the format the assistant reads best. The text names the project and gives the full paths of the three places that matter: the project folder, the home that holds it, and the code repository. It lists where each kind of planning document is, again as full paths, because the assistant now works in one repository and writes documents in another and must never guess. It lists the commands that work on the project. Then it gives the planning rules, rewritten to say what is true now. A shorter form leaves the rules out and gives only the names and paths.

The second part is two hooks. A hook is a small shell script that Claude Code runs at a fixed moment and whose output it may add to what the assistant knows. One runs when a session starts, and again after the assistant has compressed a long conversation, which is when forgotten rules matter most. It adds the full text. The other runs when the assistant starts a helper, called a sub-agent, for one job. A helper has its own instructions and needs the paths, not the rules, so it gets the shorter form. Both scripts are a few lines: they read which folder the session works in and ask the command, which does everything else and is tested like the rest of the tool.

The plugin these hooks belong to is switched on for the whole machine, so they run in every session, also in repositories that have nothing to do with msg. There they must be invisible: a folder that is no registered repository gets no text at all, and no error. Only when the project cannot be found for a reason the developer should know, such as a repository registered in two homes, does the session get one line that says so.

Claude Code allows a hook to add at most ten thousand characters. The full text has to stay under that, also for a project with every kind of rule document, and a test holds it there.

## Technical Details

### Back-end

The project has no rule doc for the back-end. `docs/naming.md` is the only rule doc and holds no rule yet, so the work follows the code under `src/` and the conventions in `CLAUDE.md`. The brief's guardrails hold throughout: every test points `HOME`, `MSG_HOMES` and `GIT_CONFIG_GLOBAL` at temporary locations and sets `GIT_CONFIG_NOSYSTEM=1`, no test starts Claude Code, and no dependency is added.

**`msg context [--short] [--root <dir>]`.** A new `src/commands/context.ts` finds the project with `withProject` of `src/core/projects.ts`, as `src/commands/where.ts` does, and `src/cli.ts` gains the `context` case and the options `short` (boolean) and `hook` (string). It prints Markdown, in this order. First a heading with the project's name, then three lines with the absolute paths of the project folder, the home and the code repository. The code repository is the main repository the working folder belongs to when the command runs from a repository or a worktree of it; when it runs from inside the project folder, it is the path recorded for the project in the home's `.msg-local.json`, and with none recorded there the line says the repository is not recorded on this machine. Second, where things are, as absolute paths, read through the engine's `loadConfig(<project folder>)` as `src/commands/sync.ts` does: `project.yml`, the four folders under `structure`, the requirements file, `docs/prompts/`, and one line for each entry under `areas` with the area's name and its rule doc. Third, the commands, one line each with what it does: `msg sync`, `msg sync --check`, `msg status`, `msg where`. Fourth, unless `--short` is given, the planning rules. A refusal of finding the project is `withProject`'s result: one `error:` line on stderr and exit code `1`.

**The planning rules.** `templates/project/claude-block.md` is moved with `git mv` to `templates/project/session-context.md` and rewritten; `msg context` reads it at run time with `readProjectTemplate`, as the other project templates are read. The text has no `{{areas}}` placeholder and no `msg-roadmap:start` markers. It says: the project folder holds `project.yml`, the manifest, and the planning folders, and the repository's root holds none of them; requirements are recorded with `/msg:pre-roadmap` before `/msg:roadmap-plan-item` opens an item; numbers are permanent and never reused; only the engine writes tables, with `msg sync` after a box is ticked, a status changes or a document is added; planning documents are committed in the home, not in the code repository; a branch is created in the code repository before the first code edit, named with the roadmap item's number; accepting a task is ticking every box under its acceptance criteria and writing its section of `docs/tasks/<item>/test-script.md`, and ticked boxes are never unticked, rewritten or deleted; nothing gates a merge any more, and `msg status` lists what was left half accepted; a breakdown is retired after its branch shipped, on a `**Merged:** <date>` or `**Landed:** <date>` line written by hand on the roadmap item's header, then `msg sync` and `/msg:roadmap-sync`. It names no `make` target, no `CLAUDE.md` block, no `.claude/` path and no installer, and writes every skill as `/msg:<name>`.

**`msg context --hook <event>`.** `<event>` is `SessionStart` or `SubagentStart`; any other value is a `UsageError`, exit code `2`. For a valid event the command always exits `0` and prints at most one line: the JSON object `{"hookSpecificOutput": {"hookEventName": "<event>", "additionalContext": "<text>"}}`. The text is the full context for `SessionStart` and the short one for `SubagentStart`; `--short` is not read. When finding the project refuses because the folder is in no git repository, or because its repository is not registered in a home, it prints nothing. For any other refusal the text is the refusal's one `error:` line. To tell the two silent refusals from the others without matching their words, `Refusal` in `src/core/git.ts` carries a kind, and `findRegisteredProject` in `src/core/projects.ts` sets it for those two.

**The hooks.** `plugin/hooks/hooks.json` holds one object with a top-level `hooks` key. Under it, `SessionStart` has one entry with no `matcher` whose command is `"\"${CLAUDE_PLUGIN_ROOT}\"/hooks/session-start.sh"`, and `SubagentStart` has one whose command is `"\"${CLAUDE_PLUGIN_ROOT}\"/hooks/subagent-start.sh"`. Both scripts are new, executable `bash` scripts in `plugin/hooks/`. Each reads `cwd` from the JSON on stdin with `jq` and runs `msg context --hook <event> --root <cwd>`, passing on what it prints. When `jq` is not on the `PATH`, both print nothing. When `msg` is not on the `PATH`, `session-start.sh` prints the same JSON shape, with `hookEventName` `SessionStart` and one line of text that says the msg command is not on the `PATH` and names `make install-local`, and `subagent-start.sh` prints nothing. Both always exit `0`. The four older scripts in `plugin/hooks/` are not registered here.

**Tests.** `test/integration/context.test.ts` covers the command against homes and repositories it creates in a temporary folder: the order of the parts, the absolute paths, `--short`, the worktree and project-folder cases, the refusals, the `--hook` shapes and the size limit for a project created with every area. A hook script is tested by running it with `bash`, the JSON Claude Code would send on stdin, and a `PATH` the test builds: one that holds a `msg` that runs the built CLI, one without `msg`, and one without `jq`. `test/unit/plugin-shape.test.ts` gains the shape of `hooks.json`: it parses, has the top-level `hooks` key, each command is written as above, and each script it names exists and is executable. The tests that read `claude-block.md` (`test/unit/docs.test.ts`, `test/unit/description.test.ts`, `test/integration/pack.test.ts`) read `session-context.md` or are deleted where what they pinned is gone.

**Usage text and README.** `src/usage.ts` gains the lines for `msg context [--short] [--root <dir>]` and says what `--hook <event>` is for. `README.md` gains the command under "Commands" and a short part that says what the context holds, that the hook at the start of a session adds all of it and the hook at the start of a sub-agent the short form, and that both say nothing in a repository that is not registered.

### Front-end

None. The item has no screen.

### Technical References

- From the Claude Code documentation, as the brief records it on 2026-12-26: a plugin's `hooks.json` needs a top-level `hooks` key; `${CLAUDE_PLUGIN_ROOT}` resolves in hook commands; `SessionStart` runs again after a compaction; a hook's added context is capped at 10,000 characters; `SubagentStart` can add context to a sub-agent.

## As built

- `msg context --hook` hands on every error, not only a refusal, as an `error:` line with exit code `0`, so a hook never breaks the start of a session.
- With `msg` missing from the `PATH`, the line about `make install-local` appears in every repository on the machine, registered or not: the script cannot ask which one it is in without `msg`.

## Blockers

- The documentation does not say whether the context a `SessionStart` hook adds reaches a sub-agent, which is why `plugin/hooks/subagent-start.sh` exists. Whether either text really arrives is a check for a person, since no test may start Claude Code (brief, "Where things stand").
- `Refusal` in `src/core/git.ts:10` is a bare `Error` with a message. The two refusals that must stay silent in a hook are told apart from the rest only by their words today, so the item adds a kind to it.
