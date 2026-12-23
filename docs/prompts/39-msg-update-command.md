# Goal: Add a `msg update` command that brings an installed project up to the running msg version without losing anything its owner changed, on a CI that passes

**Status:** not executed
**Rating:** —
**Focus:** MVP

## Context

`msg` is a command-line tool in TypeScript, run with Node. It installs planning
skills, agents, hooks and docs into a project. Its users are developers who have
it in several repositories.

Upgrading a project is manual today. `msg init` can be run again, but it only
refreshes the `msg-*` skills and agents. It leaves every other existing file alone,
because it cannot tell an old version of msg's own file from one the owner edited.
So hooks, the sync engine and the msg section of the instructions file stay old
forever. On 2026-12-23 three projects were upgraded by hand: each hook was compared
with msg's git history, deleted and installed again, and a throwaway script
refreshed the instructions file. This run turns that work into one command.

The idea behind it: msg ships a record of every version of these files it ever
released. A file that matches one of them was never edited, so it is safe to
replace. A file that matches none belongs to the owner, and stays.

CI has to pass first. It fails on every push today, at its first check, so it says
nothing about a change.

Run with `/msg-autopilot docs/prompts/39-msg-update-command.md`.

## Scope

1. **Make CI pass** — module: Continuous integration.
   - **Who and why** — the maintainer. A CI that always fails hides the push that
     really breaks something.
   - **Behaviour**
     - Every step of `.github/workflows/ci.yml` passes in a fresh clone, on Node 20 and
       on Node 22. No step is removed, skipped or made weaker.
     - `npm run format:check` fails on files that skills and `msg init` write. Add them
       to `.prettierignore`, with the reason in a comment as the file already does:
       `docs/prompts/`, `docs/requirements.md`, `project.yml` and `CLAUDE.md`. Do not
       format them. Prettier would rewrite the msg section of `CLAUDE.md`, and then item
       3 could no longer recognise it as unedited.
     - Everything else stays formatted and checked, `src/`, `test/` and the README
       included.
     - `test/integration/hooks.test.ts` uses one fixed session name for its flag file in
       `/tmp`, so two test runs at the same time break each other. Give each run its own
       name, as `test/integration/address-review.test.ts` does.
     - In `project.yml`, `npm run format:check` takes the place of
       `npx prettier --check src test` under `autopilot` → `checks`, so that the rest of
       the run is held to what CI checks.
   - **Errors** — none: nothing here is seen by a user of the CLI.

2. **Update the files msg installed** — module: Update.
   - **Who and why** — a developer whose project has an older msg. They want the
     current one with one command, and want to trust that their edits survive.
   - **Behaviour**
     - `msg update [--root <dir>] [--dry-run]`. The root is the current folder by
       default.
     - It asks nothing, because it never overwrites something the owner changed.
     - Areas and harnesses are read from `project.yml`. It never guesses the shape
       of the project, and creates no rule doc, folder README or requirements file:
       filling those in is the job of `init`.
     - **Skills and agents** (`msg-*`): created when missing, replaced when
       different, exactly as `init` does.
     - **The four hooks and `scripts/roadmap-sync.mjs`**: created when missing. When
       the content is an older released version, replaced. When it matches no
       released version, kept and reported. A replaced hook is executable.
     - **The hook configuration** (`.claude/settings.json`, `.codex/hooks.json`):
       merged as `init` does.
     - **`project.yml`**: missing top-level keys are filled in as `init` does, and
       `msg_version` becomes the running version, last, once every other write
       worked. It is added when it was missing. Nothing else in the file changes, not
       a comment and not the order.
     - **A skills-only install** has no `project.yml`. Then only the portable skills
       already on disk are refreshed, for each harness they are found in. No skill is
       added.
     - `--dry-run` prints the same lines from the same code path, and writes nothing.
     - A second run right after the first changes nothing and says so.
     - Files are compared with line endings normalised, as the rest of the CLI does.
   - **The record of released versions**
     - A JSON file under `src/core/`, bundled into the CLI. It is not part of
       `templates/`, which is only what lands in a project.
     - For each hook and the engine it holds the SHA-256 of every version in this
       repository's git history, for each harness as that harness receives it.
     - A small developer script creates it from the git history, and adds the current
       version when a template changes. The CLI itself never needs git.
     - A test fails when the current version of one of these files is not in the
       record, and names the command that adds it. It must not read the git history:
       CI checks out one commit only.
   - **Output** — one line for each file, in the words and layout of `init`:
     `created`, `updated`, `kept`. Unchanged files are not listed. A kept file says
     why and what to do: "you changed it — to take msg's version, delete it and run
     msg update again". Then the old and the new version, such as `0.1.0 → 0.2.0`.
   - **Errors** — each one stops before anything is written, with one sentence:
     - no `project.yml` and no `msg-*` skill: nothing here was installed by msg, run
       `msg init`;
     - `project.yml` records a newer version than the running one: update msg first;
     - `project.yml` names an unknown harness: the message `uninstall` gives.
     Exit codes follow `uninstall`. A kept file is not an error: exit code 0.

3. **Update the msg sections in shared files** — module: Update.
   - **Who and why** — the same developer. The agents read the instructions file, so
     an old msg section gives them old rules.
   - **Behaviour**
     - It covers the section between msg's markers in `CLAUDE.md`, `AGENTS.md` and the
       `Makefile`. Everything outside the markers stays byte for byte the same,
       including the line endings.
     - The instructions section has the project's own list of areas in the middle,
       where the template says `{{areas}}`, and owners write their own text there too.
       So the record holds, for each released version, the length and the hash of the
       part before `{{areas}}` and of the part after it. A section that starts with
       the first part and ends with the second, of the same version, is unedited.
       Both parts are replaced and what is between them stays as it is.
     - The `Makefile` section has no such gap. It is compared as a whole.
     - A section that matches no released version is kept and reported.
     - No markers in the file, or no file: the owner removed the section, or never had
       it. It is not added. The report says so and names `msg init`.
     - The same record, script and test as in item 2, extended to these templates.
   - **Output and errors** — as in item 2. The way out for a kept section is to delete
     it, markers included, and run `msg init`.
   - **Documentation** — the README describes the command where it lists the others,
     and its paragraph on updating the branch guard hooks by hand is replaced by one
     sentence that names `msg update`. The usage text lists it too.

## Where things stand

Checked 2026-12-23:

- This repository is set up for msg itself: `project.yml` names one area, Naming, and
  the four checks under `autopilot`. Start the run in a new session, so that the hooks
  and the agents are loaded.
- All four checks pass on `main`. `npm run build` comes before `npm test`, because one
  test runs the built CLI.
- CI fails at `npm run format:check`, so every step after it is skipped. That step fails
  on 23 files: 20 under `docs/prompts/`, and `docs/requirements.md`, `project.yml` and
  `CLAUDE.md`. With those four paths in `.prettierignore` it passed in a fresh clone.
- The skipped steps were tried in fresh clones, on Node 20.20 and 22.22. They all pass
  when one runs at a time. Run together, one hook test failed once: both runs used the
  same flag file in `/tmp`.
- The real CI runs only after a push, which this run does not do. A fresh clone in a
  temporary folder, on both Node versions, takes its place. Both are installed with
  `nvm`.
- `npm run build` writes `dist/`, and the global `msg` command on this machine is a
  link to it. During the run, `msg` is whatever was built last.
- `docs/naming.md` is an empty stub. The rules of this project are in
  `CLAUDE.md`, and in how the code under `src/` is written.
- The version stayed at `0.2.0` through many template changes, and two of the three
  projects still record `0.1.0`. So the recorded version cannot say which files a
  project has. Only their content can.
- Versions in the git history: four of `branch-guard-pre.sh`, three of
  `branch-guard-post.sh`, four of `acceptance-criteria-gate.sh`, three of
  `retire-breakdown-post.sh`, six of `roadmap-sync.mjs`, twelve of `claude-block.md`,
  two of `Makefile.block`. In every version of `claude-block.md`, `{{areas}}` stands
  exactly once.
- The comparison in item 3 was tried on two real `CLAUDE.md` files from before the
  manual upgrade. Each matched exactly one old version, also the one whose owner had
  written a long section of their own after the areas.
- Codex support began with commit `f2cebb9`. Codex receives the same templates with
  some names replaced (`renderText` in `src/core/harness.ts`).
- Code to build on: `describeScaffold` and `describeSkills` list every file,
  `Recorder` writes and reports, `healManifest` and `mergeHooks` do their parts,
  `stripBlock` finds a section by its markers, `detectSkillsOnlyHarnesses` finds an
  install without a manifest.
- A comment in `src/core/manifest.ts` warns against writing `msg_version` without
  knowing which templates made the files, because `uninstall` compares with the
  running ones. After an update it is safe: a file that was kept does not match, and
  `uninstall` leaves what does not match. Correct that comment to say so.

## Guardrails

Passed to every agent of the run word for word, never summarised.

- Never run `msg`, or the built CLI, on a real project: not on this repository, and
  not on any other folder of this machine. Use a temporary folder that the test
  creates and removes. The command overwrites files.
- When it is not certain that a file is msg's own, unedited version, keep it. Losing
  an owner's edit is worse than leaving a file old.
- Change no file under `templates/`. This run changes how they are installed, not what
  they say.
- `msg init` and `msg uninstall` keep their behaviour and their output.
- Add no dependency. The CLI has to run with Node 20 and no packages.
- The command runs no git command and changes no git state.
- Do not push, publish, tag or change the version in `package.json`.
- Two branches called `worktree-agent-…` and `feat/10-heal-a-manifest-missing-a-key`
  belong to earlier work. Leave them alone.

## Fixed answers

What the interview skills are answered with, in the user's place.

- **Research** — skip it. Everything needed is in this repository.
- **Front-end reference** — none. There are no screens, so no wireframes and no API
  contracts.
- **Where planning documents are committed** — on the item's branch, with the code.
  `CLAUDE.md` asks to land documents on `main` at once, but that is for sessions that
  only write documents. This one changes code.
- **Commit tool** — plain `git`, as `CLAUDE.md` says.
- **Name of the command** — `update`.
- **Does it ask for confirmation?** — no. `--dry-run` is for who wants to look first.
- **What if the owner edited a skill?** — it is replaced, as `init` does today. The
  `msg-*` names belong to msg.

## Ending

`leave-branches`, target `main`. Checks that need a person go to the report.
One of them is to look at CI on GitHub after the branches are landed.

## Nice to haves

1. **A hint from `init`** — when `init` keeps a file that is an older version, it says
   to run `msg update`.
   - **Effort:** small — the record already answers the question.
   - **Value:** medium — people find the command when they need it.
2. **Several projects at once** — `msg update <dir> <dir> …`, with a short summary for
   each.
   - **Effort:** small — a loop around the command, and one more line of output.
   - **Value:** medium — three projects take one command and not three.
3. **Remove what msg no longer ships** — delete `msg-*` skills and agents that a later
   version dropped or renamed.
   - **Effort:** medium — needs a record of every name ever shipped.
   - **Value:** medium — an agent can still call an old skill today.
4. **Show the difference of a kept file** — print what the owner changed against msg's
   version.
   - **Effort:** medium — needs the old text and not only its hash.
   - **Value:** medium — makes merging by hand quicker.

## Not in this run

- Updating the msg CLI itself. The command updates a project, with the msg that runs.
- The `.gitignore` section. Its content depends on what the owner picked, and `init`
  already rewrites it.
- Rule docs, folder READMEs and `docs/requirements.md`. They are the owner's from the
  day they are written.
- A way to force msg's version over an edited file. Deleting the file does that.
- Formatting the old prompt files. They are ignored, not rewritten.
