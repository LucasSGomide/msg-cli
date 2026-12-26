# 04 — The README describes a run across the two repositories

**Roadmap:** [16](../../roadmap/16-run-autopilot-across-the-code-repository-and-the-home/README.md) · **Scope:** back-end · **Depends on:** 03

**Tier:** standard — a short part of one document, read by the person who decides to leave a run alone

**Kind:** documentation — README.md

## Context

msg ships a plugin for the AI coding assistant Claude Code, and one part of it, autopilot, builds roadmap items with nobody watching. The README of msg has a part on these unattended runs. It is written for the developer who is about to start one: it says what a run does for each item, which helper agents it starts, how it is started, what its log holds and in which two ways it can end.

That part still describes a run in one repository. It says every agent shares one working tree. It says each item gets a branch, without saying in which repository. And where it describes the ending that merges the work, it says a hook may refuse the merge, although that hook was removed when the planning documents left the code repository.

The planning documents now live in a home, a git repository of the developer's own, with a project folder for each code repository. A run therefore leaves traces in two places, and the developer who comes back to a finished run has to know where to look. The code is on a stack of branches in the code repository, one for each item, with a commit for each task. The record of the run is in the home: the requirements and the roadmap entry of each item, its breakdown, the boxes each task ticked, and the brief with its log. Nothing there is on a branch, and nothing was pushed.

This slice corrects the part. It says where the brief is, what a run commits in each repository, and that a run stops when it cannot commit in the home, because every later task builds on that record. It removes the sentence about the hook. It does not describe how to install the plugin or how to let a session write in the home: that is the item after this one.

It is a small slice of its own because the README is read by a person and the other documents of this item are read by the assistant, and because it can only be written once the skill and the agent files say what a run does.

## Technical details

- **Back-end** — `README.md`, "Unattended runs": the opening says a run works across the code repository and the home, and that the brief and its run log are in `docs/prompts/` of the project folder. "Writing a brief" says the same of the file it names, and "Starting a run" says the path is taken from the project folder, or is absolute.
- **Back-end** — the same part says what is committed where: in the code repository, a branch for each item and a commit for each task and each clean-up; in the home, no branch, a commit for each item's planning, its breakdown and each task's ticked boxes, and one at the end for the brief; nothing is pushed.
- **Back-end** — it says a commit in the home that fails stops the run. "Resuming" lists the only reasons a run stops early, so this one joins that list.
- **Back-end** — "Resuming" says the skill reads the log and the history of both repositories, and makes the missing commit in the home for a task whose code was committed.
- **Back-end** — "The two endings" loses the sentence on the acceptance hook, and says of both endings that the brief and its run log are committed in the home. In `fast-forward`, what `/msg:commit` commits and the merge are in the code repository.
- **Back-end** — the sentence "every agent shares one working tree" is corrected: the agents share the working trees of the two repositories.
- **Back-end** — `test/unit/docs.test.ts` pins the headings of this part, their order, the agents' names and the tier table: leave those as they are.

## Acceptance criteria

- [ ] `(read)` "Unattended runs" says a run works across the code repository and the home, and that the brief is in `docs/prompts/` of the project folder
- [ ] `(read)` it says what a run commits in the code repository and what it commits in the home, and that nothing is pushed
- [ ] `(read)` it says a commit in the home that fails stops the run, and "Resuming" names both histories and the missing commit in the home
- [ ] `(read)` "The two endings" names no acceptance hook and says the brief and its run log are committed in the home

## References

- [Roadmap item](../../roadmap/16-run-autopilot-across-the-code-repository-and-the-home/README.md) — the full picture
- `docs/naming.md` — the one rule doc; it holds no rule yet

## Implement with

No project skill covers this; work directly from this file.
