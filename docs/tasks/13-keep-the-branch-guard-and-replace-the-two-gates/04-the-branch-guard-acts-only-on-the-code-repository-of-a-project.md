# 04 — The branch guard acts only on the code repository of a project

**Roadmap:** [13](../../roadmap/13-keep-the-branch-guard-and-replace-the-two-gates/README.md) · **Scope:** back-end · **Depends on:** 02, 03

**Tier:** heavy — two shell scripts that run in every session on the machine, with rules about paths, repositories and what is remembered between runs

## Context

This project is a command-line tool called msg. Part of it is a plugin for the AI coding assistant Claude Code, and part of the plugin is a set of hooks: small shell scripts the assistant's program runs at fixed moments. Two of them form the branch guard. It enforces one rule of the workflow: before the first edit of code, create a branch for the work. The first script runs before the assistant edits a file and refuses when the file is code and the session has created no branch. The second runs after each shell command and, when the command created a branch, leaves a small flag file that makes the first script stop refusing.

The guard was written when msg lived inside one code repository. The plugin is now switched on for the whole machine, and the planning documents have moved into a home, a git repository of the developer's own with one folder, called a project, for each code repository. This slice changes the guard in four ways to fit that, and registers it with the plugin so that Claude Code runs it at all.

First, the guard acts only in a session started in a repository msg knows. It asks msg once which project the session's folder belongs to and remembers the answer in a file beside its flags. In a session anywhere else, and in a session started inside the home itself, it does nothing.

Second, it decides what code is from the part of a file's path that lies inside the code repository. Today it looks for folder names such as `src` or `test` anywhere in the full path, so a repository kept under a folder called `src` makes every one of its files code. A file outside the code repository, the home included, is never code, so planning documents are edited without a branch.

Third, a branch lifts the refusal only when it was created in the code repository. A branch created in the home or in another repository says nothing about the code. Git can be told to act on another folder than the current one, and the guard reads that too.

Fourth, the message of a refusal points at the rule in the text a session receives at its start, which the command `msg context` prints, and no longer at a file msg has stopped writing.

The scripts run in every session, so they must never break one. When a program they need is not installed they end quietly and successfully. No test may start Claude Code: each script is tested by running it with the note Claude Code would pass on its input and a search path the test builds for the case.

## Technical details

- **Back-end** — `plugin/hooks/branch-guard-pre.sh` and `plugin/hooks/branch-guard-post.sh` exit `0` and print nothing when `jq`, `git` or `msg` is missing from the `PATH`, or when the JSON on stdin holds no `session_id`. The Codex patch reading and the `.feedback` handling for the branch of a pull request stay as they are.
- **Back-end** — the first of the two scripts to run in a session runs `msg where --root <cwd>`, with `cwd` from the JSON, and writes `/tmp/claude-branch-guard/<session>.repo`. The file holds the root of the code repository, as `git -C <cwd> rev-parse --show-toplevel` prints it, when `msg where` exits `0` and the project folder it prints is not inside that root. In every other case the file is empty. Later runs of either script read the file and do not run `msg`. The lines that ask and remember exist once, in a file both scripts use; no second copy.
- **Back-end** — an empty `.repo` file means the guard does nothing in the session: the first script refuses no edit and the second sets no flag.
- **Back-end** — a file is code only when its path lies inside the remembered root; a relative path is taken from `cwd` first. Roots are compared as text, so a file in another linked worktree is not code. Today's patterns (the folders `src`, `lib`, `app`, `test`, `tests`; the names `package.json`, `package-lock.json`, `pnpm-lock.yaml`, `yarn.lock`, `Makefile`, `*.config.*`) are matched against the path from that root.
- **Back-end** — a branch-creating command sets the `.created` flag only when the root of the folder it ran in equals the remembered root. That folder is `cwd`, or the folder a `git -C <dir>` in the command names, quoted or not, a relative `<dir>` taken from `cwd`. Only the `-C` of the git command that creates the branch counts, not one elsewhere in the same line. A `cd` inside the command is not followed. `git -C <dir> checkout -b` and `git -C <dir> switch -c` are recognised beside today's forms.
- **Back-end** — the refusal still exits `2` with one message on stderr. The message says to create a branch in the code repository, names the "Branch first" rule of the session context and `msg context`, and names no `CLAUDE.md`. The comments at the top of both scripts are corrected the same way.
- **Back-end** — `plugin/hooks/hooks.json` gains `PreToolUse` with one entry, matcher `Write|Edit|MultiEdit`, command `"\"${CLAUDE_PLUGIN_ROOT}\"/hooks/branch-guard-pre.sh"`, and `PostToolUse` with one entry, matcher `Bash`, for `branch-guard-post.sh`. The test of the file in `test/unit/plugin-shape.test.ts` follows.
- **Back-end** — the guard's tests in `test/integration/hooks.test.ts` are rewritten against a temporary home with one registered repository, with a built `PATH` as `test/integration/session-hooks.test.ts` has, and each test removes the files it left under `/tmp/claude-branch-guard/`. The guard cases of `test/integration/address-review.test.ts` run the scripts on the machine's own environment today: they get a registered repository, a `msg` on the `PATH` that runs `dist/cli.js`, `HOME`, `MSG_HOMES` and git's settings in the temporary folder, and remove the `.repo` file too, so that they prove what they prove today. `README.md` gains a short part on the branch guard: what it refuses, what lifts the refusal, and that it acts only in a registered repository.

## Acceptance criteria

- [ ] `(integration)` in a session whose `cwd` is a registered repository with no branch created, an edit of a file under the repository's `src/`, named by `file_path` or by a path relative to `cwd` in a Codex patch, is refused with exit code `2`, and the message names `Branch first` and `msg context` and no `CLAUDE.md`
- [ ] `(integration)` in a git repository no home has registered, and in a session whose `cwd` is inside the project folder, an edit of a file under a `src/` folder is let through with exit code `0` and no output
- [ ] `(integration)` for a registered repository kept under a folder named `src`, an edit of its `README.md` is let through and an edit of a file under its own `src/` is refused
- [ ] `(integration)` in a session whose `cwd` is a registered repository, an edit of a file in the home whose path holds a `src` folder is let through
- [ ] `(integration)` after `git checkout -b <name>` ran with `cwd` in the registered repository, after `git -C <the repository> switch -c <name>`, and on the branch of a pull request that `review.mjs checkout` left the session on, the edit that was refused is let through
- [ ] `(integration)` after a branch-creating command ran with `cwd` in another repository, or with `git -C` naming another repository, also when the same line runs another git command in the registered one, the edit is still refused
- [ ] `(integration)` two runs of the scripts in one session run `msg` once
- [ ] `(integration)` with `jq`, with `git` or with `msg` missing from the `PATH`, and with no `session_id` in the payload, both scripts exit `0` and print nothing
- [ ] `(unit)` `plugin/hooks/hooks.json` registers `PreToolUse` with the matcher `Write|Edit|MultiEdit` for `branch-guard-pre.sh` and `PostToolUse` with the matcher `Bash` for `branch-guard-post.sh`, and both scripts are executable
- [ ] `(read)` the README says what the branch guard refuses, what lifts the refusal, and that it acts only in a registered repository

## References

- [Roadmap item](../../roadmap/13-keep-the-branch-guard-and-replace-the-two-gates/README.md) — the full picture; its Blockers say what is taken as given about `cwd` and about linked worktrees, and its Technical References what the Claude Code documentation says of `${CLAUDE_PLUGIN_ROOT}` and of the top-level `hooks` key

## Implement with

No project skill covers this; work directly from this file.
