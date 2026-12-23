# 04 — Refresh a skills-only install

**Roadmap:** [02](../../roadmap/02-update-the-files-msg-installed/README.md) · **Scope:** back-end · **Depends on:** 03

**Tier:** standard — it reuses the plan, and adds one way in and one error

## Context

Not every project takes the whole setup. A developer can also pick a few skills, which are instruction files for an assistant, and install only those. Such a project has no description file, no planning folders and no guarding scripts. Nothing in it records which skills were picked or which version of the tool wrote them. The only trace is the skill files themselves.

After this slice the update command works there too. It looks into the folders where the two supported assistants, Claude Code and Codex, keep their skills. Of the skills that can be installed alone, it brings each one that it finds up to date. A skill that is not there is not added, because the developer chose not to have it. When both assistants have skills, both are refreshed, each with its own.

The developer sees the same report as everywhere else, with one line for each file that changed. There is no line with the old and the new version, because no version was ever written down in such a project. When everything is already current, the command says that there is nothing to do.

This slice also settles what happens in a folder where the tool never installed anything. There is no description file and there are no skills with the tool's name. The command then stops, says that nothing here was installed by the tool, and names the command that installs it. Nothing is written. Without this, someone who runs the command in the wrong folder would get a report that says everything is fine.

It is its own slice because it starts from what is found on disk and not from a description file. The rest of the command stays the same.

## Technical details

- **Back-end** — with no `project.yml`, `src/core/updatePlan.ts` takes the harnesses from `detectSkillsOnlyHarnesses` (`src/core/plan.ts`). For each one, it describes with `describeSkills` only the `PORTABLE_SKILLS` whose `SKILL.md` is on disk for that harness.
- **Back-end** — these are owned entries, planned as in a full install: replaced when different, and a file that a present skill ships beside its `SKILL.md` is created when missing. Nothing else is written: no `project.yml`, hook, agent or document.
- **Back-end** — the output has no version line.
- **Back-end** — with no `project.yml` and no `msg-*` skill for either harness, the command writes nothing, exits 1, and prints one sentence on standard error: nothing here was installed by msg, run `msg init`.

## Acceptance criteria

- [ ] `(integration)` with an outdated portable skill for one harness and another for the other, each is refreshed where it is, and no other skill, `project.yml`, hook, agent or document is added
- [ ] `(integration)` a file that a present skill ships beside its `SKILL.md` is created when it is missing
- [ ] `(integration)` the output lists the refreshed files and has no version line, and a second run says there is nothing to do
- [ ] `(integration)` `--dry-run` prints the same file lines and changes nothing on disk
- [ ] `(integration)` a folder with no `project.yml` and no `msg-*` skill exits 1, names `msg init`, and stays empty

## References

- [Roadmap item](../../roadmap/02-update-the-files-msg-installed/README.md) — the full picture

## Implement with

No project skill covers this; work directly from this file.
