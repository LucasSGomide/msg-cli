# 01 — Template tests read the templates directly

**Roadmap:** [05](../../roadmap/05-remove-the-in-repo-commands/README.md) · **Scope:** back-end · **Depends on:** —

**Tier:** standard — seven test files change, and each case needs a judgment: keep it on the file, or delete it with its subject

## Context

This project is a command-line tool called msg. It carries a folder of template files: the instructions an assistant follows for each planning step, the briefs of the helper agents that an unattended run starts, and a few scripts. Until now one command, the installer, copied those files into another project, and translated them on the way for one of two assistants, Claude Code or Codex.

Many tests in this project prove what the template files say. One checks that every instruction file starts with a name and a description. Others check that a brief still holds a certain rule, or that a script behaves as it should when it runs. A good number of these tests do not open the template files themselves. They ask the installer's code for the list of files, or they let the installer copy a script into a temporary folder and run it from there.

The installer is about to be removed, together with the code that translates for the two assistants. The template files stay, because a later version will deliver them another way. So the tests that prove their content have to stay too, and they must stop leaning on code that is going away. This slice changes only tests. A test that proves what a template says now reads the file from the template folder. It finds the instruction folders and the agent briefs by listing what is on disk. A test whose real subject is the installer is deleted: that the installer's own list matches the folders, that a file is translated correctly for an assistant, or where a copy lands.

Two of the scripts are a special case. They belong to instructions that share files with a third one, and the installer used to put those shared files beside them. The tests of these two scripts now build that folder themselves, in the system's temporary folder, and run the script from it.

It is its own slice because it removes nothing from the program. After it, the tests of the templates and the installer no longer depend on each other, and the slices that delete the installer can do so without losing a test of something that stays.

## Technical details

- **Back-end** — `test/unit/skills.test.ts`, `test/unit/roles.test.ts`, `test/unit/docs.test.ts`, `test/unit/review-script.test.ts`, `test/integration/pack.test.ts`, `test/integration/address-review.test.ts` and `test/integration/stack-review.test.ts` stop importing from `src/core/harness`, `src/core/roles`, `src/core/description` and `src/core/scaffold`, and stop importing `SKILLS`, `ROLES`, `PORTABLE_SKILLS`, `SHARES_FILES_OF`, `roleSource` and `parsePortableSkills` from `src/core/templates`. The folder constants of `src/core/templates` and everything in `src/core/tiers` and `src/core/autopilot` may still be imported.
- **Back-end** — a case that proves what a file under `templates/` says is kept and reads that file. The skills are the folders under `templates/skills/`; the roles are the `.md` files under `templates/agents/`. A role's `access` and `tier` are read from its frontmatter in the test.
- **Back-end** — a case is deleted when its subject is one of: the installer's lists against the disk, the portable skills, a rendering for a harness (`renderSkill`, `renderAgent`, `renderText`, a path of an adapter), the role parser, or where the installer copies a file. No other case is deleted. A case that asserts both a rendering and what the template says keeps the second half: in `review-script.test.ts`, that `SKILL.md` names the tier each agent is spawned at; in `roles.test.ts`, that a role's name matches its file.
- **Back-end** — the case in `roles.test.ts` that every tier has a default on every harness takes the harness names from the keys of `DEFAULT_TIER_MODELS`.
- **Back-end** — `address-review.test.ts` and `stack-review.test.ts` build the folder they run `review.mjs` from: the skill's own files from `templates/skills/<skill>/`, plus every file `templates/skills/msg-code-review/` keeps beside its `SKILL.md`, in a folder under the system temporary folder.
- **Back-end** — `pack.test.ts` checks the tarball against the folders under `templates/skills/` and the files under `templates/agents/`.
- **Back-end** — no file under `src/`, `templates/`, `.claude/` or `scripts/` changes.

## Acceptance criteria

- [x] `(read)` none of the seven files imports from `src/core/harness`, `src/core/roles`, `src/core/description` or `src/core/scaffold`, or one of the six names above from `src/core/templates`
- [x] `(read)` every case the diff deletes has one of the five subjects named above; a case on what a template says is still there and reads the file under `templates/`
- [x] `(unit)` every folder under `templates/skills/` has a `SKILL.md` whose frontmatter holds a name and a description
- [x] `(unit)` each role file under `templates/agents/` carries the access its work needs: `edit` for the implementer and the cleaner, `read` for the verifier and the review agent, `docs` for the breakdown reviewer
- [x] `(unit)` every role file under `templates/agents/` has a `name` equal to its file name and a `tier` that is one of `TIERS`
- [x] `(integration)` the script of `msg-address-review` passes its cases when run from a folder that holds its own files and the files `msg-code-review` keeps beside its `SKILL.md`
- [x] `(integration)` the script of `msg-stack-review` passes its cases when run from a folder built the same way
- [x] `(integration)` the packed tarball holds every folder under `templates/skills/` and every file under `templates/agents/`
- [x] `(read)` no file under `src/`, `templates/`, `.claude/` or `scripts/` changed

## References

- [Roadmap item](../../roadmap/05-remove-the-in-repo-commands/README.md) — the full picture

## Implement with

No project skill covers this; work directly from this file.
