# 04 — Name the plugin and the new names in the README

**Roadmap:** [11](../../roadmap/11-package-the-skills-agents-and-hooks-as-a-plugin/README.md) · **Scope:** back-end · **Depends on:** 03

**Tier:** light — names replaced in one document, two sentences corrected, and one test expectation changed with them

## Context

This project is a command-line tool called msg. It supports planning software work in documents, and most of that work is carried out by an AI coding assistant, Claude Code, which follows instructions called skills and starts helpers called agents. The project's main page, its README, explains to a developer how the pieces fit: which skill to type at which step, what an unattended run does, how a code review works.

The slices before this one changed where those skills and agents live and what they are called. They used to be sources in a folder called `templates/`, copied into a code repository by an installer, and each had a name that started with `msg-`. Now they are a plugin, a folder Claude Code loads directly, in `plugin/`. Claude Code puts the plugin's name in front of everything in it, so a skill is typed as `/msg:` followed by its name, and an agent is started as `msg:` followed by its name.

The README still says the old things. It names every skill and agent with `msg-` in front. Beside each Claude Code form it gives a second form for another assistant, Codex, which nothing delivers the skills to any more. It says in two places that the skills live under `templates/`.

This slice corrects the README so that a developer who reads it types names that exist. It replaces each old name with the new one, removes the forms for the other assistant, and says where the plugin is and what `templates/` still holds: the files a new project starts with, and the program that computes the roadmap tables.

It does not explain how to install the plugin. A later piece of work writes that part, once the hooks and the session context exist, because installing it earlier would switch on something half built. It is its own slice because it changes one document and the one test that reads the agents' names in it.

## Technical details

- **Back-end** — in `README.md`, each skill is written `/msg:<name>` and each agent `msg:<name>`, in prose, in the table of role agents under "Unattended runs" and in the command examples. The `$msg-…` forms for Codex and the words "(Claude)" and "(Codex)" beside them are removed.
- **Back-end** — the opening paragraph and "Development" say the skills, agents and hooks are the plugin in `plugin/`, stored as Claude Code loads them, and that `templates/` holds what `msg add-repo` writes and the engine.
- **Back-end** — the test in `test/unit/docs.test.ts` that looks for every role agent in `README.md` expects `msg:<name>`. It fails without this change, so it belongs to this task. The other tests there, on the headings and on the table of tiers with its Codex column, stay as they are.
- **Back-end** — nothing is added about installing the plugin, and no other part is reworded.

## Acceptance criteria

- [ ] `(unit)` `README.md` names each of the five agents in `plugin/agents/` as `msg:<name>`
- [ ] `(read)` `README.md` holds none of the old `msg-` skill or agent names and no `$msg-` form
- [ ] `(read)` the table of role agents under "Unattended runs" lists `msg:implementer`, `msg:verifier`, `msg:breakdown-reviewer` and `msg:cleaner`
- [ ] `(read)` the opening and "Development" say the plugin is the folder `plugin/` and what `templates/` holds

## References

- [Roadmap item](../../roadmap/11-package-the-skills-agents-and-hooks-as-a-plugin/README.md) — the full picture

## Implement with

No project skill covers this; work directly from this file.
