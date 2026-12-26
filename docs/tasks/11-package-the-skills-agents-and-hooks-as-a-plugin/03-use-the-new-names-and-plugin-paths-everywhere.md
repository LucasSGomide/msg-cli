# 03 — Use the new names and the plugin's paths in every file

**Roadmap:** [11](../../roadmap/11-package-the-skills-agents-and-hooks-as-a-plugin/README.md) · **Scope:** back-end · **Depends on:** 02

**Tier:** heavy — a rewrite across every skill, agent, hook and brief, and the review script's own strings, where one missed name breaks a skill

## Context

This project is a command-line tool called msg. Part of it is a plugin for the AI coding assistant Claude Code: a folder of skills, which are instructions the assistant follows when a person types their name, agents, which describe helpers the assistant starts for one job, and hooks, which are shell scripts it runs at fixed moments. Two earlier slices moved these files into the plugin folder and gave each one a name and settings Claude Code can read.

The text of the files still belongs to the old world. A skill that hands work to another skill names it the old way, with `msg-` in front, and that name no longer exists: Claude Code puts the plugin's name before everything in it, so the skill once called `msg-roadmap-plan-item` is now typed as `/msg:roadmap-plan-item`, and the agent once called `msg-verifier` is started as `msg:verifier`. A skill that needs a file of its own, such as the template for a run brief, points at the place an installer used to copy it to, inside the code repository. That place is never written any more. Two skills say that the script which does the mechanical part of a code review sits beside them. It used to, as a copy; now it exists once, in the folder of the code-review skill.

This slice corrects every such line. A skill is always written with a slash, the plugin's name and a colon. An agent is written with the plugin's name and a colon. A file in a skill's own folder is named through a variable that Claude Code replaces with that folder, and a file elsewhere in the plugin through a variable it replaces with the plugin's folder. The script's own text changes too, where it names a skill in a message or in the hidden line it puts in each comment it posts.

What a skill tells the assistant to do stays as it is. A skill that says to run a `Makefile` target, or to look for the project's manifest at the top of the code repository, still says so after this slice, although both are out of date. Later pieces of work rewrite those instructions, a group of skills at a time. Changing them here would hide changes of meaning inside a change of names.

## Technical details

- **Back-end** — in every file under `plugin/` (skills, briefs, agents, hooks, `review.mjs`), a skill is written `/msg:<name>` and an agent `msg:<name>`. None of the nineteen old skill names (`msg-setup` included) or the five old agent names is left, in prose, in a description, in a hook's comment or message, or in a string the script prints. One string is the exception, `msg-cleaner.${extension}` in `review.mjs`, explained below. A phrase about the skills as a family, such as "the msg-roadmap skills", is reworded without an old name.
- **Back-end** — a skill names a file of its own folder as `${CLAUDE_SKILL_DIR}/<file>`: `autopilot` names `${CLAUDE_SKILL_DIR}/brief-template.md`, and `code-review` runs `node ${CLAUDE_SKILL_DIR}/review.mjs <command>`.
- **Back-end** — `stack-review` and `address-review` run `node ${CLAUDE_PLUGIN_ROOT}/skills/code-review/review.mjs <command>` and no longer say the script, or a brief, is beside them. `address-review` hands its sub-agent `judge-brief.md`, which task 01 moved, as `${CLAUDE_PLUGIN_ROOT}/skills/code-review/judge-brief.md`.
- **Back-end** — a reference to `templates/agents/` or `templates/skills/<x>/SKILL.md`, as `roadmap-plan-item` has, becomes `${CLAUDE_PLUGIN_ROOT}/agents/` or `${CLAUDE_PLUGIN_ROOT}/skills/<x>/SKILL.md`, with `<x>` the new name. No file under `plugin/` holds the text `.claude/` or `templates/`.
- **Back-end** — what a skill instructs does not change: `make roadmap-sync`, `make roadmap-check`, `project.yml` at the repository's root and `npx @lucas-gomide/msg-cli` stay. `review.mjs` keeps its file name, and keeps reading the cleaner's rules the way it does, from the file `msg-cleaner.${extension}` that the old installer wrote into a repository: that string stays until item 15 changes where the rules are read from.
- **Back-end** — the two messages of `review.mjs` that name a skill change, to `/msg:code-review` and `/msg:stack-review`. The hidden markers of posted comments do not change: `<!-- msg-code-review -->`, `<!-- msg-stack-review -->` and `<!-- msg-address-review <key> -->` are how the script recognises comments it posted, on pull requests that already hold some, and they are a format on GitHub, not a reference to a skill. Renamed, a new review would post its findings a second time.
- **Back-end** — `test/unit/plugin-shape.test.ts` gains: no old name, with only two things of `review.mjs` left out of the search, the string `msg-cleaner.${extension}` and the comment markers that start `<!-- msg-`; no `.claude/`; no `templates/`; and every `${CLAUDE_SKILL_DIR}/<path>` and `${CLAUDE_PLUGIN_ROOT}/<path>` a file names exists, the first resolved from the folder of the file's skill. A path that ends in a placeholder such as `<command>` is checked up to the file.
- **Back-end** — the existing tests that pin words holding an old name or an old path (in `test/unit/skills.test.ts`, `roles.test.ts`, `review-script.test.ts` and the three review integration tests) change to the new words, the roles that `skills.test.ts` looks for in `autopilot` as `msg:<name>` included; none is deleted for being inconvenient.

## Acceptance criteria

- [ ] `(unit)` no file under `plugin/` holds one of the nineteen old skill names or five old agent names, the string `msg-cleaner.${extension}` and the comment markers that start `<!-- msg-` in `review.mjs` excepted
- [ ] `(unit)` no file under `plugin/` holds the text `.claude/` or `templates/`
- [ ] `(unit)` every `${CLAUDE_SKILL_DIR}/<path>` and `${CLAUDE_PLUGIN_ROOT}/<path>` named by a file under `plugin/` exists
- [ ] `(integration)` for a pull request in no stack, the review script refuses with a message that names `/msg:code-review`
- [ ] `(read)` the three comment markers of `review.mjs` are unchanged, and the tests that post and recognise a comment are not edited for them
- [ ] `(read)` `autopilot` names `${CLAUDE_SKILL_DIR}/brief-template.md`, `code-review` runs `node ${CLAUDE_SKILL_DIR}/review.mjs`, and `stack-review` and `address-review` run `node ${CLAUDE_PLUGIN_ROOT}/skills/code-review/review.mjs`; `address-review` names `${CLAUDE_PLUGIN_ROOT}/skills/code-review/judge-brief.md`
- [ ] `(read)` every skill another skill invokes is written `/msg:<name>`, and every agent a skill spawns `msg:<name>`, `msg:review-agent` in `code-review` and `stack-review` included
- [ ] `(read)` the diff changes names and paths only: no instruction of a skill, an agent or a hook is added, removed or changed in meaning

## References

- [Roadmap item](../../roadmap/11-package-the-skills-agents-and-hooks-as-a-plugin/README.md) — the full picture

## Implement with

No project skill covers this; work directly from this file.
