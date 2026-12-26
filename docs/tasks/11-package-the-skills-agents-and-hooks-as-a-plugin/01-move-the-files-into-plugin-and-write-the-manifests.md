# 01 — Move the files into plugin/ and write the two manifests

**Roadmap:** [11](../../roadmap/11-package-the-skills-agents-and-hooks-as-a-plugin/README.md) · **Scope:** back-end · **Depends on:** —

**Tier:** standard — a wide move with no decision left, but every test that reads the old paths has to follow it

## Context

This project is a command-line tool called msg. It supports planning software work in documents, and most of that work is carried out by an AI coding assistant, Claude Code. Three kinds of files teach the assistant how: skills, which are folders of instructions it follows when a person types their name; agents, which describe helpers it can start for one job; and hooks, which are shell scripts it runs at fixed moments.

These files sit in a folder of sources called `templates/`. They used to be copied from there into a code repository by an installer, which no longer exists. Claude Code can load such files itself from one folder, called a plugin: a folder with a small manifest file and, inside it, folders named `skills`, `agents` and `hooks`. A second small file at the top of a repository makes the repository a marketplace, a list of plugins a person can switch on.

This slice creates that folder and moves the files into it. The plugin is called `msg`, and Claude Code puts that name in front of everything in it, so each skill folder and agent file loses the `msg-` at the start of its name: the folder `msg-autopilot` becomes `autopilot`. The files are moved with git's own move command, so that the history of each file follows it. One skill is deleted, because every line of it describes the installer, and so is one template the installer used. Two files that the code-review script reads move beside that script, because it looks for them in its own folder.

Nothing inside a moved file changes in this slice. A skill still calls itself by its old name in its first lines and still names other skills the old way. The two slices after this one rewrite those lines. Keeping the move apart means a reviewer sees pure renames here and real changes there.

What does change is everything around the files: the two manifests are written, the package's own description and version say it now carries a plugin, the list of files the package ships gains the new folder, and every test that read the old folders reads the new ones. When this slice is done the whole test suite passes again.

## Technical details

- **Back-end** — `plugin/.claude-plugin/plugin.json` holds `name` (`msg`), `description` and `author` (an object with `name`, as `package.json` has it), and no `version`. `.claude-plugin/marketplace.json` at the repository's root holds `name` (`msg-cli`), `owner` with `name`, and `plugins` with one entry: `name` `msg`, `source` `./plugin`, a `description`, no `version`.
- **Back-end** — with `git mv`: each `templates/skills/msg-<x>/` to `plugin/skills/<x>/`, each `templates/agents/msg-<x>.md` to `plugin/agents/<x>.md`, `templates/hooks/` to `plugin/hooks/`. Then `plugin/skills/stack-review/stack-brief.md` and `plugin/skills/address-review/judge-brief.md` to `plugin/skills/code-review/`. With `git rm`: `templates/skills/msg-setup/` and `templates/project/Makefile.block`. `templates/` keeps `project/`, `docs/` and `scripts/`.
- **Back-end** — the content of a moved file is not edited in this task: no frontmatter, no name, no path inside it.
- **Back-end** — in `src/core/templates.ts`, `SKILLS_DIR`, `AGENTS_DIR` and `HOOKS_DIR` point into `plugin/`; `findPackageRoot` still looks for `templates/`.
- **Back-end** — `package.json`: version `0.4.0`, a description that says msg is a command line and a Claude Code plugin, `plugin` added to `files`. `package-lock.json` takes the same version, edited by hand, with no `npm install`. `tsconfig.js.json` includes `plugin/skills/**/*.mjs` in place of `templates/skills/**/*.mjs`. `.prettierignore` gains `plugin/` and loses the claim that a test holds `.claude/` equal to the templates, in the comment on `.claude/` and in the one on `scripts/` that repeats its reason.
- **Back-end** — a new `test/unit/plugin-shape.test.ts` proves the manifests and the folder list. The tests that read the old folders, by path or through `src/core/templates.ts`, read `plugin/` and the new folder and file names: `test/unit/skills.test.ts`, `roles.test.ts`, `rules.test.ts` (its `msg-setup` block is deleted), `docs.test.ts`, `review-script.test.ts`, `stack-placement.test.ts`, `test/integration/code-review.test.ts`, `hooks.test.ts`, `pack.test.ts`. `test/integration/address-review.test.ts` and `stack-review.test.ts` run `plugin/skills/code-review/review.mjs` where it is and no longer copy a skill folder together, and `address-review.test.ts` runs the hook scripts from `plugin/hooks/`. `test/integration/bin.test.ts` pins the version and takes `0.4.0`. The tests of `Makefile.block` in `test/unit/description.test.ts`, `test/integration/init.test.ts` and `pack.test.ts` are deleted with the file.
- **Back-end** — a file still calls itself and others by the old names after this task, so a test that compares a file's words with a folder or file name puts `msg-` in front of that name here: the `name:` checks in `test/unit/skills.test.ts` and `roles.test.ts`, the roles `autopilot` names in `skills.test.ts`, and the agents `README.md` names in `docs.test.ts`. Tasks 02, 03 and 04 change each one with the words it reads.
- **Back-end** — this repository's `.claude/` is the installed copy the work is planned with: never read as a source, never edited. No `claude` command is run.

## Acceptance criteria

- [ ] `(unit)` `plugin/.claude-plugin/plugin.json` parses and holds `name` `msg`, a `description`, `author.name`, and no `version`
- [ ] `(unit)` `.claude-plugin/marketplace.json` parses and holds `name` `msg-cli`, `owner.name`, and exactly one plugin entry with `name` `msg`, `source` `./plugin` and no `version`
- [ ] `(unit)` `plugin/skills/` holds exactly eighteen folders, each with a `SKILL.md`, none named `setup` and none starting with `msg-`; `plugin/agents/` holds `breakdown-reviewer.md`, `cleaner.md`, `implementer.md`, `review-agent.md` and `verifier.md` and nothing else
- [ ] `(integration)` the packed tarball lists `plugin/.claude-plugin/plugin.json`, each skill's `SKILL.md`, the five agents, the four hook scripts, and `review.mjs`, `stack-brief.md` and `judge-brief.md` under `plugin/skills/code-review/`, and lists no entry under `templates/skills/`, `templates/agents/` or `templates/hooks/` and no `Makefile.block`
- [ ] `(read)` `address-review.test.ts` and `stack-review.test.ts` run `plugin/skills/code-review/review.mjs` in place and copy no skill file
- [ ] `(integration)` `msg --version` prints `0.4.0`
- [ ] `(read)` git records each moved file as a rename with its content unchanged, and `templates/` holds only `project/`, `docs/` and `scripts/`
- [ ] `(read)` `package.json` has the new description and `plugin` in `files`; `tsconfig.js.json` includes `plugin/skills/**/*.mjs`; `.prettierignore` skips `plugin/` and no longer claims that a test holds `.claude/` equal to the templates

## References

- [Roadmap item](../../roadmap/11-package-the-skills-agents-and-hooks-as-a-plugin/README.md) — the full picture

## Implement with

No project skill covers this; work directly from this file.
