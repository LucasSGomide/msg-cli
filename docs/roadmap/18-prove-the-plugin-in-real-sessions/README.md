# 18 — Prove the plugin in real sessions

**Depends on:** 17 · **Status:** done · **Estimate:** 2 · **Merged:** 2026-12-29

## Context

Items 10 to 17 turned msg into a Claude Code plugin, and none of it had run in a real session: the run that built it was forbidden every `claude` command, so it left its checks for a person. This item runs those checks, and keeps the way of running them.

A proof is a script that starts a real, headless Claude Code session and checks what the session left behind. It loads the plugin from this checkout, works in a throwaway repository and a throwaway homes folder, and never skips a permission check. The automated tests start no agent, so the proofs are kept apart from them, in `proofs/`, and are run by hand.

Every later item of this run ends with a proof of its own, built on the same `lib.sh`.

## Technical Details

### Back-end

`proofs/lib.sh` creates a sandbox in the temporary folder: a wrapper that puts this checkout's built `msg` on the `PATH`, a homes folder, git settings with a throwaway identity, and a folder for the sessions' event streams. `proof_session` runs `claude -p` with `--plugin-dir`, `--add-dir` for the homes, `--setting-sources project,local`, the `dontAsk` permission mode, `--permission-prompts none`, the allowed-tool rules given to it, a limit on turns and a limit on spend. `check` runs a command and counts its result.

`proofs/base.sh` runs the checks brief 43 left for a person, as far as a headless session allows.

### Front-end

None. The item has no screen.

## Acceptance

Each line is proved by `proofs/base.sh`.

- [x] `claude plugin validate plugin/` passes.
- [x] In a registered repository the plugin loads with no error and the session is told its project.
- [x] An edit of code is refused before a branch exists, and goes through after one is created.
- [x] A sub-agent is told its project.
- [x] In a repository msg does not know, the session is told nothing and no edit is refused.
- [x] A skill started as `/msg:<name>` finds the project folder, commits in the home as the home's identity, and leaves the code repository alone.

## Blockers

- The notice at the end of a session is printed to the terminal. A headless session shows it nowhere, so it stays a check for a person.
- Whether the session context arrives again after a compaction cannot be forced in a short headless session.
