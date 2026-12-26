# 01 — Autopilot finds the project and commits the planning in the home

**Roadmap:** [16](../../roadmap/16-run-autopilot-across-the-code-repository-and-the-home/README.md) · **Scope:** back-end · **Depends on:** —

**Tier:** heavy — it sets how a run with nobody watching treats two repositories, and the other three tasks build on its wording

**Kind:** documentation — plugin/skills/autopilot/SKILL.md

## Context

msg ships a plugin for the AI coding assistant Claude Code. One part of it is autopilot, a file of instructions, called a skill, that lets the assistant build several roadmap items with nobody watching. The developer hands over a brief, a document that says what to build, and leaves. For each item the assistant records the requirements, writes the roadmap entry, breaks it into tasks, and then builds them.

The skill was written when everything lay in one repository. It reads the project's manifest beside the code, writes the brief beside the code, creates one branch for each item and commits planning documents and code on it together. The planning documents have since moved. They live in a home, a git repository of the developer's own, with one folder for each code repository, called the project folder. The code repository holds code only.

This slice rewrites the first half of the skill for that. It covers everything up to the moment a task is built. The run starts by finding the project folder, the same way the planning skills do: the text a session is given at its start names it, and a command of msg prints it otherwise. When msg knows no project for the repository, the run stops before it writes anything and points at the command that registers one. The old pointer to a set-up command that no longer exists goes.

The brief is in the project folder, and so is its log. The run still notes which branch it starts from, but it is the branch of the code repository that counts. It lists the uncommitted files of both repositories, because both may hold someone else's work, and in the home everything uncommitted except the brief is treated as someone else's.

Then the planning. The branch for an item is still created in the code repository, with the exact command the plugin's branch guard recognises. The home gets no branch at all. The requirements and the roadmap entry of an item are committed there as one commit, the breakdown as another, each holding only the files the run wrote, under the identity the home is set up with, and never pushed. The two commands that recompute the planning tables are now commands of msg, and the skill names them wherever it named the old ones.

It is one slice because these parts decide where a run reads and writes before any agent is started. The second half of the skill, which starts agents and builds tasks, is the next slice.

## Technical details

- **Back-end** — "Before anything" of `plugin/skills/autopilot/SKILL.md` opens with the passage the planning skills use (see `plugin/skills/pre-roadmap/SKILL.md`): the session context names the project folder on its `Project folder:` line; when it does not, `msg where` prints it; when `msg where` refuses, stop, repeat its error line, name `msg add-repo <path>` and write nothing. The sentence on `npx @lucas-gomide/msg-cli init` goes; a project folder with no `project.yml` stops the run with a sentence that says so, as in that passage. `project.yml`, `docs/prompts/` and every planning path are in the project folder.
- **Back-end** — "Before anything" says: the branch the code repository is on is the run's target unless the brief's Ending names another; the uncommitted files of both repositories are listed and logged once; in the home, everything uncommitted but the brief is someone else's and is never staged or committed.
- **Back-end** — "Invocation" says the brief's path is taken from the project folder, or is absolute. "Intake" writes the brief into `docs/prompts/` of the project folder, from `${CLAUDE_SKILL_DIR}/brief-template.md`, and "A later session" takes the next free number there.
- **Back-end** — the loop says the item's branch is created with exactly `git checkout -b <type>/<NN>-<slug>`, run in the code repository, from the previous item's branch, and that the home gets no branch.
- **Back-end** — the loop says the planning is committed in the home, not on the item's branch: one commit for the requirements and the roadmap entry, with any rule doc the item changes, and one for the breakdown after its review. Each is made with `git -C "<project folder>" add -- <paths>` and `git -C "<project folder>" commit -m "<type>: summary" -- <paths>`, holds only this run's paths, sets no name, email or author, and is never pushed.
- **Back-end** — `msg sync`, then `msg sync --check`, stand wherever `make roadmap-sync` and `make roadmap-check` stood, in the whole file. The commands under `autopilot` → `checks` run in the code repository.
- **Back-end** — the block on `/msg:autopilot` in `test/unit/skills.test.ts` gains one test of the words these rules depend on. Tests in that file already pin other words of the skill, such as `git checkout -b <type>/<NN>-<slug>` and the intake's step 2: keep those words, and where a rule above changes a pinned one, change its test in the same slice.

## Acceptance criteria

- [ ] `(read)` "Before anything" finds the project folder from the session context or `msg where`, and with none stops, repeats the error line, names `msg add-repo <path>` and writes nothing; a project folder with no `project.yml` stops it too
- [ ] `(read)` the brief is read from and written into `docs/prompts/` of the project folder, in "Invocation", "Intake" and "A later session"
- [ ] `(read)` "Before anything" takes the code repository's branch as the target, lists the uncommitted files of both repositories, and calls everything uncommitted in the home but the brief someone else's
- [ ] `(read)` the loop creates the item's branch in the code repository with exactly `git checkout -b <type>/<NN>-<slug>`, gives the home no branch, and commits the planning and the breakdown in the home with the two `git -C` commands, only the run's paths, no identity set and no push
- [ ] `(read)` `msg sync` and `msg sync --check` stand where the two `make` targets stood, and the checks run in the code repository
- [ ] `(unit)` the skill holds `msg where`, `msg add-repo` and `msg sync --check`, and holds neither `make roadmap-` nor `npx @lucas-gomide/msg-cli`

## References

- [Roadmap item](../../roadmap/16-run-autopilot-across-the-code-repository-and-the-home/README.md) — the full picture
- `docs/naming.md` — the one rule doc; it holds no rule yet

## Implement with

No project skill covers this; work directly from this file.
