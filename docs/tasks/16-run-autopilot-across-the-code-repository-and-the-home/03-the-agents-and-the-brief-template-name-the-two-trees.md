# 03 — The agents and the brief template name the two trees

**Roadmap:** [16](../../roadmap/16-run-autopilot-across-the-code-repository-and-the-home/README.md) · **Scope:** back-end · **Depends on:** 02

**Tier:** standard — five short agent files and a template, each told the same thing in its own words

**Kind:** documentation — plugin/agents/implementer.md, plugin/agents/verifier.md, plugin/agents/breakdown-reviewer.md, plugin/agents/cleaner.md, plugin/agents/review-agent.md, plugin/skills/autopilot/brief-template.md

## Context

msg ships a plugin for the AI coding assistant Claude Code. When the assistant builds roadmap items with nobody watching, it starts helper agents, and the plugin ships a file for each of them that says what the agent is given, what it does and what it must never do. There are five. An implementer builds one task. A verifier judges the result and edits nothing. A breakdown reviewer checks how an item was split into tasks, before any code exists. A cleaner removes what an item did not need once its last task is in. And a review agent does one step of a code review, in a temporary folder a script prepared for it.

The first four files were written for one repository. They tell an agent to read the project's manifest, the task file and the rule docs, and to write its code and tick its boxes, as if all of it lay in one place. It no longer does. The planning documents live in a home, a git repository of the developer's own, with a project folder for each code repository. The code repository holds the code.

The assistant that starts an agent now hands it both paths in the prompt. That is not enough on its own: an agent follows its own file first, and a file that still speaks of one repository leaves the agent to guess which path a sentence means. An implementer that ticks a box in the wrong tree, or a cleaner that edits a task file because it believes it part of the code, breaks a run nobody is watching.

This slice makes each file say, in its own words, three things: where the task file is, which tree holds what, and that the agent commits nothing in either. For the implementer that means code and tests in the code repository, and the manifest, the task file, the rule docs and the test script in the project folder. For the verifier it means the changes of both trees are its subject and neither may change. For the breakdown reviewer it means documents in the project folder only. For the cleaner it means reading in the project folder and removing in the code repository only. The review agent has no task file and no second tree: its file says that the code and the rules in its folder are copies and that it commits nothing.

The template a brief is written from is corrected in the same slice, since an agent's guardrails come from the brief. It keeps the line that says how a run is started, and its hint on what was checked before the run names both repositories.

## Technical details

- **Back-end** — `plugin/agents/implementer.md`: "What you are given" gains the project folder and the code repository. The steps say `project.yml`, the task file, the rule docs and `test-script.md` are in the project folder, and code and tests are in the code repository, where the checks run. "Limits" says it commits in neither, and its last sentence, that every agent shares one working tree, names the working trees of the two repositories.
- **Back-end** — `plugin/agents/verifier.md`: it is given both paths and the uncommitted changes of both. To see the old code run it exports the base commit of the code repository. It edits nothing in either tree.
- **Back-end** — `plugin/agents/breakdown-reviewer.md`: it is given both paths. The item and its task files are in the project folder; it edits documents there and nothing in the code repository; it commits nothing. `/msg:roadmap-task-review` ends by committing unless it is told that the run is unattended, so the step that runs it says to tell it so in so many words.
- **Back-end** — `plugin/agents/cleaner.md`: it is given both paths. `project.yml` and the task files are in the project folder and are read, never edited; the range of commits and every removal are in the code repository; it commits nothing.
- **Back-end** — `plugin/agents/review-agent.md`: the code and the project's rules in the run folder are copies; it commits nothing.
- **Back-end** — `plugin/skills/autopilot/brief-template.md` keeps `Run with /msg:autopilot docs/prompts/NN-slug.md`; the hint under "Where things stand" says the facts are checked in the code repository and in the project folder.
- **Back-end** — `test/unit/roles.test.ts` gains one test over the five files, on the words `project folder` (`run folder` for `review-agent.md`) and `no commit`. Tests in that file already pin other words of the implementer, the verifier and the cleaner, such as `**Make no commit and change no git state.**`: keep those words, and where a rule above changes a pinned one, change its test in the same slice.

## Acceptance criteria

- [x] `(read)` `implementer.md` says what is in the project folder and what is in the code repository, that the checks run in the code repository, and that it commits in neither
- [x] `(read)` `verifier.md` says it is given the changes of both trees, exports the old code from the code repository, and edits nothing in either
- [x] `(read)` `breakdown-reviewer.md` edits documents in the project folder only, and `cleaner.md` reads there and removes in the code repository only; each says it is given both paths and commits nothing, and `breakdown-reviewer.md` says to tell `/msg:roadmap-task-review` that the run is unattended
- [x] `(read)` `review-agent.md` says the code and the rules in the run folder are copies and that it commits nothing
- [x] `(read)` `brief-template.md` holds `Run with /msg:autopilot docs/prompts/NN-slug.md`, and its "Where things stand" hint names the code repository and the project folder
- [x] `(unit)` the four role files hold `project folder`, `review-agent.md` holds `run folder`, and all five hold `no commit`

## References

- [Roadmap item](../../roadmap/16-run-autopilot-across-the-code-repository-and-the-home/README.md) — the full picture
- `docs/naming.md` — the one rule doc; it holds no rule yet

## Implement with

No project skill covers this; work directly from this file.
