# 13 — Keep the branch guard and replace the two gates

**Depends on:** 12 · **Status:** done · **Estimate:** 8 · **Merged:** 2026-12-29

## Context

This project is a command-line tool called msg. It supports a way of planning software work in documents: roadmap items, task files with acceptance criteria, and a few rules about how they are kept. Most of the work is done by an AI coding assistant, Claude Code, in a session a developer starts inside a code repository. msg ships a plugin for that assistant, and part of the plugin is a set of hooks. A hook is a small shell script that Claude Code runs at a fixed moment, such as before it edits a file or when a session ends.

Four hooks come from the time when msg installed itself into each code repository. Two of them form the branch guard: one refuses an edit of code until the session has created a branch for its work, and the other notices the command that creates the branch and lifts the refusal. The third was a gate. When the assistant was about to merge, it read the task files the merge carried and refused when a task was accepted only half way. The fourth stamped a date on a roadmap item once its branch had been merged, which is the signal to retire the item's task files.

The planning documents have since moved. They now live in a home, a git repository of the developer's own, with one folder for each code repository; such a folder is called a project. A merge in the code repository therefore carries no task file at all. The gate has nothing to judge and the stamping hook has nothing to stamp, so both are removed, with their tests. The date is written by hand, as the planning rules a session is given already say.

Something still has to tell the developer that a task was left half accepted. That becomes a check at the end of a session. msg already has a command that lists what is half done in a project: each task file with some boxes ticked and some not, and each hand-run test script with open steps. The command gains a quiet form that prints those lines and nothing else, and a new hook runs it when a session ends. When there are lines, the developer sees a short notice with the project's name and the lines. When there are none, the session ends as it always did. The notice informs and never blocks: nothing stands in the way of a merge any more.

The branch guard stays, because the rule it enforces still holds: create a branch before the first edit of code. It changes in four ways, all because the plugin is now switched on for the whole machine and not for one repository. First, it acts only in a session that was started where msg knows a project. It asks msg once, remembers the answer for the rest of the session, and in every other session it does nothing. Second, it used to decide what code is by looking for folder names such as `src` or `test` anywhere in a file's full path, so a repository kept under a folder called `src` made every one of its files code. Now it looks only at the part of the path inside the code repository, and a file outside that repository, the home included, is never code. Planning documents are edited in the home without any branch. Third, a branch lifts the refusal only when it was created in the code repository. A branch created in the home, or in any other repository, says nothing about the code. Fourth, the message it prints when it refuses points at the rule in the text a session is given at its start, and no longer at a file in the repository that msg has stopped writing.

The guard and the new check are registered in the plugin's list of hooks, beside the two hooks that hand a session its context. One rule covers all of them: a hook never breaks a session. When a program a script needs is not installed, the script ends quietly and successfully, and the session goes on as if the plugin were not there.

## Technical Details

### Back-end

The project has no rule doc for the back-end. `docs/naming.md` is the only rule doc and holds no rule yet, so the work follows the code under `src/` and the conventions in `CLAUDE.md`. The brief's guardrails hold throughout: every test points `HOME`, `MSG_HOMES` and `GIT_CONFIG_GLOBAL` at temporary locations and sets `GIT_CONFIG_NOSYSTEM=1`, no test starts Claude Code, and no dependency is added. A hook script is tested by running it with `bash` and the JSON Claude Code would send on stdin, with a `PATH` that holds only the programs the case needs, as `test/integration/session-hooks.test.ts` does.

**`msg status --quiet [--root <dir>]`.** `src/cli.ts` gains the boolean option `quiet` and passes it to `status` of `src/commands/status.ts`. With `--quiet` the command prints the lines `halfDone` returns and nothing else: no `nothing half done in <project>` line when there are none. When the current project cannot be found, for any of the refusals of `withProject` in `src/core/projects.ts`, it prints nothing on stdout and nothing on stderr. It exits `0` in every one of these cases. `--quiet` together with `--all` is a `UsageError`, exit code `2`. Without `--quiet` the command is unchanged.

**The check at the end of a session.** A new executable `plugin/hooks/session-end.sh` reads `cwd` from the JSON on stdin with `jq` and runs `msg status --quiet --root <cwd>`. When that prints lines, the script asks `msg where --root <cwd>` for the project folder and writes to stderr the line `msg: half done in <project>`, where `<project>` is the last part of that folder's path, followed by the lines. Otherwise it writes nothing. It exits `0` in every case, also when `msg` fails, and with `jq` or `msg` missing from the `PATH` it prints nothing.

**Removing the two gates.** `plugin/hooks/acceptance-criteria-gate.sh` and `plugin/hooks/retire-breakdown-post.sh` are deleted with `git rm`. The `acceptance-criteria-gate.sh` and `retire-breakdown-post.sh` blocks of `test/integration/hooks.test.ts` go with them, as do `ACCEPTANCE_GATE_SRC` and `RETIRE_BREAKDOWN_SRC` in `src/core/templates.ts`, and `test/integration/pack.test.ts` stops expecting the two files in the package. Text in the skills that still names one of the two hooks is left alone here: the items that rewrite those skills for a home correct it.

**The branch guard.** `plugin/hooks/branch-guard-pre.sh` and `plugin/hooks/branch-guard-post.sh` keep what they do today, the Codex patch reading and the branch of a pull request under review included, with these changes.

- Both scripts exit `0` and print nothing when `jq`, `git` or `msg` is missing from the `PATH`, or when the JSON holds no `session_id`.
- The first of the two scripts to run in a session asks `msg where --root <cwd>`, with `cwd` from the JSON, and writes the answer to `/tmp/claude-branch-guard/<session>.repo`, beside the `.created` and `.feedback` flags. The file holds the root of the code repository, as `git -C <cwd> rev-parse --show-toplevel` prints it, when `msg where` exits `0` and the project folder it prints is not inside that root. In every other case, a folder msg does not know or a session started inside the home, the file is empty. Later runs read the file and ask nothing. An empty file means the guard does nothing in this session: the first script blocks no edit and the second sets no flag.
- A file is code only when its path lies inside the remembered root. A relative path is taken from `cwd` first. The patterns of today, the folders `src`, `lib`, `app`, `test` and `tests` and the file names `package.json`, the lockfiles, `Makefile` and `*.config.*`, are matched against the path from that root, never against the part above it.
- A branch-creating command sets the `.created` flag only when it ran in the code repository: the root of the folder it ran in, `cwd` or the folder a `git -C <dir>` in the command names, equals the remembered root. `git -C <dir> checkout -b` and `git -C <dir> switch -c` are recognised for this; a `<dir>` that is relative is taken from `cwd`.
- The message of a refusal says to create a branch in the code repository, names the "Branch first" rule of the session context and `msg context`, which prints it, and names no `CLAUDE.md`. The comments at the top of both scripts are corrected the same way.

`test/integration/hooks.test.ts` keeps its tests of the guard, rewritten against a temporary home with one registered repository. `test/integration/address-review.test.ts` runs the two scripts for the branch of a pull request under review; its repository becomes a registered one, or its guard cases move, so that the cases still prove what they prove today.

**Registering the hooks.** `plugin/hooks/hooks.json` gains three events beside `SessionStart` and `SubagentStart`. `PreToolUse` has one entry with the matcher `Write|Edit|MultiEdit` whose command is `"\"${CLAUDE_PLUGIN_ROOT}\"/hooks/branch-guard-pre.sh"`. `PostToolUse` has one with the matcher `Bash` for `branch-guard-post.sh`. `SessionEnd` has one with no matcher for `session-end.sh`, whose hook carries `"timeout": 10`, in seconds. The test of the file's shape in `test/unit/plugin-shape.test.ts` follows, and checks that each script named is executable.

**Usage text and README.** `src/usage.ts` and the README's "Commands" part gain `--quiet` for `msg status` and say what it prints. The README gains a short part on the hooks that act during a session: what the branch guard refuses and what lifts the refusal, that it acts only in a registered repository, and that the end of a session prints what is half done. It says nothing blocks a merge.

### Front-end

None. The item has no screen.

### Technical References

- From the Claude Code documentation, as the brief records it on 2026-12-26: a `SessionEnd` hook has 1.5 seconds by default and shows only stderr to the user, which is why the hook carries a `timeout` of 10 and writes to stderr; `${CLAUDE_PLUGIN_ROOT}` resolves in hook commands; `hooks.json` needs a top-level `hooks` key.

## As built

- A file counts as code when git, asked from the file's nearest existing folder, reports the remembered root. The plan compared paths as text, which would have refused a file in a nested repository or worktree with no way to lift the refusal from there.
- The guard's answer comes from the `cwd` of its first run, not from the start of the session. If the first Bash command already moved into the home, the guard is off for that session.
- `git -C "$VAR" checkout -b` names a folder the script cannot expand, so the edit stays refused.

## Blockers

- Whether the `cwd` Claude Code sends to a `PostToolUse` hook is the folder the Bash command ran in is not said by the documentation the brief records. `plugin/hooks/branch-guard-post.sh` already reads `.cwd` for the branch of a pull request, so the guard takes it as that folder; a `cd` inside the command itself is not followed.
- A linked worktree of the code repository has a root of its own. `plugin/hooks/branch-guard-pre.sh` compares roots as text, so in a session started in the main working tree a file edited in another worktree is not code, and a branch created there lifts nothing. The guard is looser there and never refuses wrongly.
