# 02 — Autopilot builds a task across the two repositories

**Roadmap:** [16](../../roadmap/16-run-autopilot-across-the-code-repository-and-the-home/README.md) · **Scope:** back-end · **Depends on:** 01

**Tier:** heavy — it decides what each agent is handed and what is committed where for every task of every later run

**Kind:** documentation — plugin/skills/autopilot/SKILL.md

## Context

msg ships a plugin for the AI coding assistant Claude Code. One part of it is autopilot, a file of instructions that lets the assistant build roadmap items with nobody watching. The assistant that follows it does not write the code itself. For each task it starts a helper agent that writes it, runs the project's checks, starts a second agent that judges the result and changes nothing, and then commits. After the last task of an item it starts a third agent that removes what the item did not need. It keeps a log of all this inside the brief, the document the run was started from.

Those instructions assume one repository. A task's commit holds the code together with the boxes the task ticked in its task file, and every agent is told to work "in the repository". The planning documents now live in a home, a git repository of the developer's own, with a project folder for each code repository. A task's work is therefore spread over two repositories: code and tests in one, ticked boxes and the hand-run test script in the other.

This slice rewrites the second half of the skill for that. Each agent is started under the name the plugin gives it, and each prompt states both paths in plain words. The text a session is handed at its start also names them, but nothing promises that this text reaches a helper agent, so the prompt never relies on it.

A task now ends in two commits. The first is in the code repository and holds the task's code and nothing else. The second is in the home, made right after it, and holds the ticked boxes, the task's part of the test script and the tables msg recomputed. Its message carries the short hash of the code commit, so a reader of one history can find the matching point in the other. The log line of a task keeps the code commit.

The judging agent is shown the uncommitted changes of both repositories, and both must be exactly as they were when it finishes. The clean-up agent works in the code repository only.

Two more parts follow from having two histories. A run that was stopped is resumed by reading the log and both histories, and a task whose code was committed while its record in the home was not gets that record committed before the run goes on. And when a commit in the home fails, the run stops, because every later task builds on that record. The two ways a run can end are restated the same way, and the sentence about a hook that used to guard a merge is removed, because that hook is gone.

## Technical details

- **Back-end** — in `plugin/skills/autopilot/SKILL.md`, every spawn names its agent as `msg:implementer`, `msg:verifier`, `msg:breakdown-reviewer` or `msg:cleaner`, and gives it the project folder and the code repository as two paths in the prompt itself. The skill says why: the context a hook adds is a help, not a promise.
- **Back-end** — "One task" opens with why tasks run one at a time: every agent shares one working tree. That becomes the working trees of the two repositories. The implementer is given the task file's path in the project folder; the checks run in the code repository; the verifier is given the uncommitted changes of both repositories, and afterwards both working trees must be unchanged.
- **Back-end** — "One task", the commit: first one commit in the code repository with the task's code and nothing else; then one in the home with the ticked boxes, the task's `test-script.md` section and the tables `msg sync` rewrote, made as task 01 says a commit in the home is made, with the code commit's short hash in its message. The `task` line of the run log keeps the code commit.
- **Back-end** — the loop's breakdown review: the reviewer's diff is in the home only and holds documents only.
- **Back-end** — "The clean-up": the cleaner is given a range of commits of the code repository; its diff is in the code repository only; the one clean-up commit is made there and holds only the files the cleaner changed, so the words on the tables the sync rewrote go; after a second failure only files of the code repository are restored.
- **Back-end** — "Resuming" reads the log and the history of both repositories. A task with a code commit and no commit in the home gets that commit made, and the run goes on. Uncommitted work a stopped task left, in either repository, is the run's own and stays, which "Before anything" says where it calls uncommitted files someone else's.
- **Back-end** — "Intake" step 1 says to read the project folder and the code repository first, since `project.yml`, the roadmap README and the requirements file are in the project folder.
- **Back-end** — "When the run stops early" lists a commit in the home that fails, as a tool the work cannot go on without. "Ending": `leave-branches` commits the brief and its run log in the home and leaves the code branches; `fast-forward` commits them in the home too, then goes on in the code repository as today: `/msg:commit` for what is left there, check out the target, merge with `--ff-only`. The sentence on the acceptance hook goes.
- **Back-end** — "Ending" and "Report": the brief's `Status` line is updated before the commit at the end, so that commit holds it. The rating question stays the last line of the run, and the answer is the user's to write.
- **Back-end** — the block on `/msg:autopilot` in `test/unit/skills.test.ts` gains one test of the words these rules depend on. The test "names every role and leaves their briefs to the agents" already proves the four `msg:<name>` agents, so the new one does not repeat them. Tests in that file already pin other words of "One task", "The clean-up", "Resuming" and "Ending": keep those words, and where a rule above changes a pinned one, change its test in the same slice.

## Acceptance criteria

- [ ] `(read)` every spawn names its agent with the `msg:` prefix and gives it the project folder and the code repository in the prompt, and the skill says the context a hook adds is a help, not a promise
- [ ] `(read)` "One task" gives the implementer the task file in the project folder, runs the checks in the code repository, gives the verifier the uncommitted changes of both repositories and asks that both working trees are unchanged after it
- [ ] `(read)` a task is committed twice: its code in the code repository and nothing else, then the ticked boxes, the test-script section and the tables in the home, with the code commit's short hash in the message; the `task` log line keeps the code commit
- [ ] `(read)` the breakdown reviewer's diff is in the home only, and the clean-up's range, diff, commit and restoring are in the code repository only, with no table in the clean-up commit
- [ ] `(read)` "Resuming" reads both histories and makes the missing commit in the home for a task that has a code commit
- [ ] `(read)` a commit in the home that fails stops the run; `leave-branches` and `fast-forward` commit the brief, with its `Status` already updated, and its run log in the home; no acceptance hook is named
- [ ] `(unit)` the skill holds the words `short hash` and does not hold `acceptance hook`

## References

- [Roadmap item](../../roadmap/16-run-autopilot-across-the-code-repository-and-the-home/README.md) — the full picture
- `docs/naming.md` — the one rule doc; it holds no rule yet

## Implement with

No project skill covers this; work directly from this file.
