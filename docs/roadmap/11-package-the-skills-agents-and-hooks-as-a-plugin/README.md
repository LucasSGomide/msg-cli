# 11 — Package the skills, agents and hooks as a plugin

**Depends on:** 10 · **Status:** done · **Estimate:** 8 · **Merged:** 2026-12-29

## Context

This project is a command-line tool called msg. It supports a way of planning software work in documents, and most of that way of working is carried out by an AI coding assistant, Claude Code. Three kinds of files teach the assistant how. A skill is a folder of instructions the assistant follows when a person types its name: plan a roadmap item, break it into tasks, review a change. An agent is a description of a helper the assistant can start for one job, with the tools it may use and the size of model it runs on. A hook is a small shell script the assistant runs at fixed moments, for example before it edits a file.

Until recently msg had an installer. It read these files from a folder of sources, changed them a little for each assistant it supported, and wrote the result into the code repository of the project being planned. The sources were therefore never loadable as they were. An agent's source says which kind of access it needs and how heavy its work is, in msg's own words, and the installer translated that into the list of tools and the model name the assistant understands. Four skills hold a placeholder where the installer wrote a table. Every skill refers to its own files by the path the installer copied them to.

The installer is gone. An earlier piece of work moved the planning documents out of the code repository into a home, a git repository of the developer's own, and removed every command that wrote into a code repository. What it left behind is a folder of sources that nothing can turn into loadable files, and no way to bring the skills, agents and hooks to a session at all.

Claude Code has its own way to load such files from one folder: a plugin. A plugin is a folder with a small manifest and, inside it, folders of skills, agents and hooks in the exact form the assistant reads. A second small file makes a repository a marketplace, a list of plugins a person can switch on. Claude Code puts the plugin's name in front of everything in it, so a skill folder called `autopilot` in a plugin called `msg` is typed as `/msg:autopilot`.

This item turns the sources into that plugin. The files move into a new folder, with their history, and are rewritten into the form that loads. Each skill and agent loses the `msg-` at the start of its name, because the plugin's name now stands there. Each agent's access and weight are written out as the tools and the model they always meant. The placeholder becomes the table it stood for. Every place where one file names another skill, agent or file is changed to the new name or to a path the assistant resolves inside the plugin. One skill is deleted, because every line of it describes the installer, and so is one template the installer used.

The program that does the mechanical part of a code review is a script inside one of the skills. Two other skills use the same script, and the installer used to give each its own copy. Now it exists once, and the two skills point at it.

Nothing in this item switches the plugin on, registers a hook or changes what a skill tells the assistant to do. A skill that says to look for the planning documents in the code repository still says so when this item is done; later items change that, one group of skills at a time. This item is the move and the renaming, kept apart so that the later changes are read as changes of meaning and not lost in a rename.

Because no test may start Claude Code, tests prove the shape instead: the two manifests hold the right keys, every skill and agent has the fields the assistant needs, no old name and no placeholder is left, and every path a file names exists.

## Technical Details

### Back-end

The project has no rule doc for the back-end. `docs/naming.md` is the only rule doc and holds no rule yet, so the work follows the code under `src/` and the conventions in `CLAUDE.md`. The brief's guardrails hold throughout: this repository's installed copy under `.claude/` is never touched or read as a source, no `claude` command is run, a file is moved with `git mv` and never copied, and no dependency is added.

**The manifests.** `plugin/.claude-plugin/plugin.json` holds `name` (`msg`), `description` and `author` (an object with `name`, taken from `package.json`), and no `version`. `.claude-plugin/marketplace.json` at the repository's root holds `name` (`msg-cli`), `owner` with `name`, and `plugins` with one entry: `name` `msg`, `source` `./plugin`, a `description`, and no `version`.

**The move.** With `git mv`: each `templates/skills/msg-<x>/` becomes `plugin/skills/<x>/`, each `templates/agents/msg-<x>.md` becomes `plugin/agents/<x>.md`, and `templates/hooks/` becomes `plugin/hooks/` with its four scripts unchanged in behaviour. `templates/skills/msg-setup/` and `templates/project/Makefile.block` are deleted with `git rm`. `templates/` keeps `project/`, `docs/` and `scripts/`. `plugin/skills/stack-review/stack-brief.md` and `plugin/skills/address-review/judge-brief.md` move beside the review script, into `plugin/skills/code-review/`, because `review.mjs` reads each brief from its own folder. In `src/core/templates.ts`, `SKILLS_DIR`, `AGENTS_DIR` and `HOOKS_DIR` point into `plugin/`; `findPackageRoot` still looks for `templates/`, which keeps its name.

**Package files.** `package.json` takes version `0.4.0`, a description that says msg is a command line and a Claude Code plugin, and `plugin` in `files`. `tsconfig.js.json` includes `plugin/skills/**/*.mjs` where it includes `templates/skills/**/*.mjs`. `.prettierignore` gains `plugin/`, and its comment that a test holds `.claude/` equal to the templates is corrected: no such test exists.

**Frontmatter.** Each `plugin/skills/<x>/SKILL.md` has `name: <x>`. Each `plugin/agents/<x>.md` has `name: <x>`, its `description`, `tools:` in place of `access:` and `model:` in place of `tier:`. `read` is `Read, Grep, Glob, Bash`; `docs` is that plus `Edit, Write, Skill`; `edit` is that plus `WebFetch, WebSearch`. `light` is `haiku`, `standard` is `sonnet`, `heavy` is `opus`. So `implementer` has the `edit` tools and `sonnet`; `verifier` and `review-agent` the `read` tools and `opus`; `breakdown-reviewer` the `docs` tools and `opus`; `cleaner` the `edit` tools and `opus`.

**The tier table.** In `autopilot`, `code-review`, `stack-review` and `address-review`, the line `{{tier-models}}` is replaced by a table of `light`, `standard` and `heavy` with the defaults `haiku`, `sonnet` and `opus`, followed by the sentence that the tier's value is passed as the `model` of the spawn, and that Claude Code takes an alias there, not a full model id.

**Names and paths.** In every file under `plugin/`, a skill is written `/msg:<name>` and an agent a skill spawns `msg:<name>`; an old name such as `msg-roadmap-plan-item` or `msg-verifier` appears nowhere, in prose, in a hook's comment or message, or in a description. A skill names a file of its own folder as `${CLAUDE_SKILL_DIR}/<file>`, so `autopilot` names `${CLAUDE_SKILL_DIR}/brief-template.md` and `code-review` runs `node ${CLAUDE_SKILL_DIR}/review.mjs <command>`. `stack-review` and `address-review` run `node ${CLAUDE_PLUGIN_ROOT}/skills/code-review/review.mjs <command>` and no longer say the script is beside them. A reference to `templates/agents/` or `templates/skills/<x>/SKILL.md`, as `roadmap-plan-item` has, becomes `${CLAUDE_PLUGIN_ROOT}/agents/` or `${CLAUDE_PLUGIN_ROOT}/skills/<x>/SKILL.md`. No file names `.claude/skills/`, `.claude/agents/` or `templates/`. What a skill tells the assistant to do is not changed here: `make roadmap-sync`, `project.yml` at the repository's root and the installer's name stay until the items that rewrite those skills.

**Tests.** A new `test/unit/plugin-shape.test.ts` proves the shape: both JSON files parse and hold the keys above and no `version`; there are eighteen skill folders, each with a `SKILL.md` whose `name` equals the folder and which has a `description`; there are five agents, each with `name` with no colon, `description`, `tools` and `model`; no file under `plugin/` holds a placeholder of the form `{{word}}`, one of the nineteen old skill names or five old agent names, or the text `.claude/`; and every `${CLAUDE_SKILL_DIR}/<path>` and `${CLAUDE_PLUGIN_ROOT}/<path>` a file names exists, the first resolved from the folder of the file's skill. The placeholder test looks for `{{word}}` and not for `{{` alone, because `review.mjs` writes object types in its type comments as `{{ path: string }}`. The existing tests that read `templates/skills`, `templates/agents` or `templates/hooks`, by path or through `src/core/templates.ts`, read `plugin/` with the new names: `test/unit/skills.test.ts`, `roles.test.ts`, `rules.test.ts` (its `msg-setup` block is deleted), `docs.test.ts`, `review-script.test.ts`, `stack-placement.test.ts`, `test/integration/code-review.test.ts`, `hooks.test.ts` and `pack.test.ts`, which lists the tarball's entries under `plugin/`. `test/integration/address-review.test.ts` and `stack-review.test.ts` run `plugin/skills/code-review/review.mjs` where it is and no longer copy a skill folder together. The tests of `Makefile.block` in `test/unit/description.test.ts`, `test/integration/init.test.ts` and `pack.test.ts` are deleted with the file.

**README.** `README.md` names each skill as `/msg:<name>` and each agent as `msg:<name>`, drops the `$msg-…` forms for Codex, since nothing delivers the skills there any more, and says in its opening and in "Development" that the skills, agents and hooks are the plugin in `plugin/` while `templates/` holds what `msg add-repo` writes and the engine. How the plugin is installed is not described here; a later item writes that.

### Front-end

None. The item has no screen.

### Technical References

- From the Claude Code documentation, as the brief records it on 2026-12-26: a plugin's manifest is `.claude-plugin/plugin.json` inside the plugin folder; a marketplace is `.claude-plugin/marketplace.json` at a repository's root; skill and agent names are prefixed with the plugin's name; `${CLAUDE_PLUGIN_ROOT}` and `${CLAUDE_SKILL_DIR}` resolve in skill text and in hook commands and are not set in the Bash tool; a plugin agent may set `tools` and `model`.

## As built

- The hidden markers of posted review comments (`<!-- msg-code-review -->` and its two siblings) keep their old names. Renamed, the script would no longer recognise the comments already on a pull request and would post its findings twice.

## Blockers

- `plugin/skills/code-review/review.mjs` builds the path of the cleaner's rules from `.claude/agents/` and `.codex/agents/` in code, not as one string. The shape test's search for `.claude/` does not see it, and this item leaves it: item 15 changes where the script reads those rules from. The same line holds the old name `msg-cleaner`, so the shape test's search for old names leaves out that one string.
- The four hook scripts moved to `plugin/hooks/` are registered nowhere after this item and two of them name `make roadmap-sync` in a message. They are tested as scripts by `test/integration/hooks.test.ts`, which keeps passing; items 12 and 13 register, rewrite or delete them.
