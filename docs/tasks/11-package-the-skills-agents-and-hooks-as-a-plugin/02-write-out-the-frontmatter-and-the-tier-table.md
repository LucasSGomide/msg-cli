# 02 — Write out the frontmatter and the tier table

**Roadmap:** [11](../../roadmap/11-package-the-skills-agents-and-hooks-as-a-plugin/README.md) · **Scope:** back-end · **Depends on:** 01

**Tier:** standard — fixed mappings applied to twenty-three files, with tests that pin them

## Context

This project is a command-line tool called msg. Part of it is a plugin for the AI coding assistant Claude Code: a folder of skills, which are instructions the assistant follows, and agents, which describe helpers the assistant can start for one job. The slice before this one moved those files into the plugin folder without changing a line of them.

Each skill and agent file starts with a few lines of settings, called frontmatter. Claude Code reads them to learn the file's name, when to use it, and for an agent which tools it may use and which model it runs on. The files do not yet say this in words Claude Code understands. They were sources for an installer that no longer exists. An agent's source says, in msg's own words, which kind of access it needs, one of three, and how heavy its work is, one of three tiers. The installer turned the first into a list of tools and the second into a model name. Four skills hold a placeholder line where the installer wrote a small table. And every name still starts with `msg-`, which the plugin's own name now replaces.

This slice writes all of that out by hand, once. Each skill is named after its folder. Each agent is named after its file, its access becomes the list of tools it always meant, and its tier becomes the model. The placeholder becomes the table of the three tiers with the model each one maps to by default, and a sentence that says how the value is passed when a helper is started.

After this slice Claude Code could read every file's settings. The text below the settings still names other skills the old way; the next slice changes that. This slice is kept apart because its changes are mappings that can be checked one by one against a short list, while the next one is a rewrite of prose across every file.

## Technical details

- **Back-end** — each `plugin/skills/<x>/SKILL.md` has `name: <x>` in its frontmatter; its `description` line is not reworded here.
- **Back-end** — each `plugin/agents/<x>.md` has `name: <x>`, its `description`, `tools:` in place of `access:` and `model:` in place of `tier:`. `read` is `Read, Grep, Glob, Bash`; `docs` is `Read, Grep, Glob, Bash, Edit, Write, Skill`; `edit` is `Read, Grep, Glob, Bash, Edit, Write, Skill, WebFetch, WebSearch`. `light` is `haiku`, `standard` is `sonnet`, `heavy` is `opus`.
- **Back-end** — so: `implementer` the `edit` tools and `sonnet`; `cleaner` the `edit` tools and `opus`; `breakdown-reviewer` the `docs` tools and `opus`; `verifier` and `review-agent` the `read` tools and `opus`.
- **Back-end** — in `plugin/skills/autopilot/SKILL.md`, `code-review/SKILL.md`, `stack-review/SKILL.md` and `address-review/SKILL.md`, the line `{{tier-models}}` becomes a table with the rows `light` `haiku`, `standard` `sonnet`, `heavy` `opus`, then the sentence that the tier's value is passed as the `model` of the spawn, and that Claude Code takes an alias there, not a full model id. The same text in all four.
- **Back-end** — `test/unit/plugin-shape.test.ts` gains the frontmatter and placeholder tests. The placeholder test looks for `{{word}}`, letters and dashes between the braces, because `review.mjs` writes object types in type comments as `{{ path: string }}`. Tests in `test/unit/roles.test.ts` or `skills.test.ts` that pin `access:`, `tier:`, `{{tier-models}}` or an old `name:` change with them, the `name:` checks that task 01 left with `msg-` in front included.
- **Back-end** — nothing below a file's frontmatter changes except the placeholder line.

## Acceptance criteria

- [ ] `(unit)` every skill's frontmatter has `name` equal to its folder name and a non-empty `description`
- [ ] `(unit)` every agent's frontmatter has `name` equal to its file name without `.md` and with no colon, a non-empty `description`, `tools` and `model`
- [ ] `(unit)` `implementer` has the nine `edit` tools and `sonnet`, `cleaner` the same tools and `opus`, `breakdown-reviewer` the seven `docs` tools and `opus`, and `verifier` and `review-agent` the four `read` tools and `opus`
- [ ] `(unit)` no file under `plugin/` holds a placeholder of the form `{{word}}`
- [ ] `(read)` the four skills hold the same tier table, with `haiku`, `sonnet` and `opus`, and the sentence about the `model` of the spawn and the alias, where the placeholder stood
- [ ] `(read)` no agent file holds `access:` or `tier:`, and nothing below any frontmatter changed except the placeholder line

## References

- [Roadmap item](../../roadmap/11-package-the-skills-agents-and-hooks-as-a-plugin/README.md) — the full picture

## Implement with

No project skill covers this; work directly from this file.
