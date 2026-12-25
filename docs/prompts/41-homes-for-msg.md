# Goal: Move msg's planning state out of the code repository into homes, and redefine the CLI around them

**Status:** executed on 2026-12-25
**Rating:** —
**Focus:** full scope

## Context

msg is a command-line tool in TypeScript (`node:util` `parseArgs`,
`@clack/prompts`, one `tsup` bundle, `vitest`). Today `msg init` writes skills,
agents, hooks, planning docs and marker blocks into the repository it runs in.
In a shared repository that leaks a personal tool into shared history: the
edited `.gitignore` and `Makefile` force a stash before every pull. This run moves the planning state into **homes**: git repositories of the
user's own, outside every code repository, each holding one project folder per
code repository. It removes the in-repo commands and builds the commands that
create a home, register a repository, and run sync, check and status against
the project in the home. It is the first of several runs; how skills and hooks
reach a session comes later.

Run with `/msg-autopilot docs/prompts/41-homes-for-msg.md`.

## Scope

Rules every item shares:

- **The homes folder** is `$MSG_HOMES` when set, else `~/msg`. A **home** is a
  direct child of it that holds `home.yml`.
- **The current home**, for commands run inside one, is the nearest ancestor of
  the working folder that holds `home.yml`.
- **The current project**, for `where`, `sync`, `check` and `status`:
  - inside a home, it is the first folder below the home's root on the path to
    the working folder, and it must hold `project.yml`;
  - elsewhere, the working folder is resolved to its main repository (a git
    worktree resolves to the repository it belongs to), and that path is looked
    up in the `.msg-local.json` of every home.
- **`--root <dir>`** on those four commands stands in for the working folder.
- **Exit codes**, as today: `0` ok, `1` a check failed or the command refused,
  `2` wrong arguments. A refusal prints one line on stderr that starts with
  `error:` and says what to do next.
- **Prompts** appear only on a terminal. Off a terminal, or with `-y`, a command
  takes its defaults and asks nothing; a value with no default is then an error.
- **The README and the usage text** describe each command in the item that
  builds it.

1. **Remove the in-repo commands** — module: Command line. The old `init`
   (the skills-only shape included), `update`, `uninstall`, `add-area` and
   `migrate-roadmap` are deleted.
   - **Who and why** — the maintainer: msg no longer writes into a code
     repository, so the commands that do, and the code only they use, go.
   - **Behaviour** — after this item `msg` offers `check`, `help` and
     `version`. A removed command is an unknown command like any other. Deleted
     with the commands: the `.gitignore` block, the marker blocks for
     `CLAUDE.md`, `AGENTS.md` and the `Makefile`, the hook-configuration merge,
     the harness layer, the record of released versions with its script
     (`npm run record-versions`) and fixtures, and every test of those. **Kept**,
     because item 3 reuses it: the code that writes `project.yml`, the planning
     folders with their READMEs, the requirements file and one rule doc per
     area; the shape and area logic; the `autopilot` block reader; the prompt
     helpers. `check` stays and loses two things: the role-agent lines and the
     advice to run `msg init`. A test that proves the content of a template
     through a removed command reads the template directly instead; a test of a
     removed command is deleted. `package.json` becomes version `0.3.0`, and its
     description and keywords stop promising a scaffold.
   - **Errors** — none of its own.

2. **Create a home with `msg init`** — module: Homes. `msg init <name>` creates
   a home; `msg set-remote` attaches a remote; `msg homes` lists what exists.
   - **Who and why** — a developer with a personal and a work git identity
     wants each home to commit and push as the right one, from any terminal
     and for any agent, without thinking about it.
   - **Behaviour — `msg init <name>`**
     - `<name>` is lowercase letters, digits and dashes, starting with a
       letter. It is asked when missing on a terminal.
     - The home is `<homes folder>/<name>`. A missing or empty folder is
       created into. A folder that already holds `home.yml` is **adopted**: the
       git settings and the hook below are applied again and no file changes
       (this is how a cloned home is set up).
     - It asks, each with a flag: the git name (`--git-name`, default: the
       name git reports in the working folder), the git email (`--git-email`,
       default likewise), the SSH alias (`--ssh-host <alias|none>`, a list of
       the `Host` entries of `~/.ssh/config` that are one plain name, plus
       `none`, default `none`), and the remote (`--remote <address>`, default:
       local only).
     - It runs `git init` with the branch `main` and writes two files.
       `home.yml` holds `msg_version`, `name`, and under `git` the `name`,
       `email` and, when one was picked, `sshHost`. `.gitignore` ignores
       `.msg-local.json`, `.env` and `.env.*`.
     - In the home's own git settings it sets `user.name` and `user.email`.
       With an alias it also sets `url."git@<alias>:".insteadOf` to
       `git@<HostName>:`, where `<HostName>` is that alias's `HostName` in the
       SSH config.
     - It installs the pre-push check as `.git/hooks/pre-push`, executable.
     - It commits `home.yml` and `.gitignore` as `chore: create home <name>`.
     - With a remote it then does what `set-remote` does.
     - It prints each thing it created and the next step:
       `cd <home> && msg add-repo <path>`.
   - **Behaviour — the pre-push check** is a shell script that needs only git.
     It reads `home.yml` at push time and refuses the push, with one line for
     each reason, when:
     - git's `user.email` in the home differs from `git.email`;
     - a commit being pushed has an author or committer email that differs
       from it;
     - the home has an `sshHost` and the address the push resolves to (after
       the rewrite rule, as `git ls-remote --get-url` gives it) does not start
       with `git@<sshHost>:`;
     - a commit being pushed adds or changes `.msg-local.json`, `.env` or a
       file whose name starts with `.env.`;
     - `home.yml` is missing or holds no email.
     A push that only deletes a remote branch is not checked.
   - **Behaviour — `msg set-remote <address>`**, run inside a home. It accepts
     `git@<host>:<owner>/<repo>` and `ssh://git@<host>/…`, with or without
     `.git`. It sets `origin`, adding or replacing it, keeps the address as
     typed, and prints the old address when it replaced one and the address the
     push will really use. It contacts nothing.
   - **Behaviour — `msg homes`** prints, for each home: its name, folder,
     email, alias or `none`, remote or `local only`, then each project with its
     repository path, marked `missing` when that path is gone. With no home it
     says so and names `msg init <name>`.
   - **Errors** — `init`: an invalid name; a folder that is not empty and holds
     no `home.yml`; no name or email given and none to default from; an alias
     that is not in the SSH config or has no `HostName`. `set-remote`: not
     inside a home; an address that is not SSH (`use the SSH address,
     git@host:owner/repo`); with an alias, a host that is neither the alias nor
     its `HostName`.

3. **Register a repository with `msg add-repo`** — module: Projects.
   `msg add-repo <path>`, run inside a home, creates that repository's project
   folder in the home; `msg where` prints it.
   - **Who and why** — the same developer wants a repository's roadmap, tasks
     and rules to live in a home, with nothing written into the repository.
   - **Behaviour — `msg add-repo <path>`**
     - The home is the current home; it is never asked.
     - `<path>` must be inside a git working tree. It is resolved to the main
       repository, so a worktree registers the repository it belongs to.
     - The project name is `--name`, else asked with a default: the
       repository's folder name in lowercase, every other character than
       letters, digits and dashes turned into a dash.
     - It asks **new or existing** (`--new`, `--existing`; with `-y`: existing
       when the repository has a commit, else new).
     - **Existing**: it infers and asks nothing more. It reads the
       `package.json` at the root and in each direct child of `apps/`,
       `packages/` and `libs/`, dependencies and dev dependencies. A server
       framework (`@nestjs/core`, `express`, `fastify`, `koa`, `hono`,
       `@hapi/hapi`, `@apollo/server`) or today's path signs (`apps/api`,
       `packages/api`, `src/main.ts`) means api. A front-end framework
       (`react`, `next`, `vue`, `nuxt`, `svelte`, `@sveltejs/kit`,
       `@angular/core`, `solid-js`, `astro`) or today's path signs (`apps/web`,
       `packages/web`, `index.html`) means web. Both give `both`, neither gives
       `docs-only`. Auth is included when the shape has it and a sign-in
       library is found (`passport`, `@nestjs/passport`, `@nestjs/jwt`,
       `jsonwebtoken`, `jose`, `next-auth`, `@auth/core`, `better-auth`,
       `lucia`, or a package under `@clerk/` or `@auth0/`). The lists live in
       one place in the code. Rule docs are created empty, never seeded. It
       prints the shape, the areas, and each sign that decided them. A
       `package.json` that cannot be read is skipped and named.
     - **New**: it asks the shape, auth where the shape has it, and whether to
       seed the rule docs, with today's flags (`--shape`, `--auth`,
       `--no-auth`, `--seed`, `--no-seed`) and today's defaults.
     - It creates `<home>/<name>/` with `project.yml` (no `harnesses` key),
       the planning folders and their READMEs, `docs/requirements.md`,
       `docs/prompts/` with its README, and one rule doc per area: what today's
       scaffold writes for the docs, at the same relative paths.
     - It records the repository's path and the project name in the home's
       `.msg-local.json`, which git ignores.
     - It commits the new project folder, and only that folder, as
       `chore: add project <name>`. Any other change in the home is left as it
       is.
     - It writes nothing into the repository at `<path>`.
   - **Behaviour — `msg where`** prints the absolute path of the current
     project's folder, one line.
   - **Errors** — `add-repo`: not inside a home; `<path>` missing or not in a
     git working tree; the repository already registered, naming the home and
     project; `<home>/<name>` already there; the repository's git email
     differing from the home's, or not set, printing both — this is refused,
     never a warning, because it is how work plans end up in a personal home.
     `where`, and every command that needs the current project: not in a git
     repository; the repository not registered, naming `msg add-repo`; the
     repository registered in two homes, naming both.

4. **Run sync and check against the project in a home** — module: Planning
   commands. `msg sync`, `msg sync --check` and `msg check` act on the current
   project.
   - **Who and why** — the developer and the agents, who can no longer call
     `make roadmap-sync` from a repository that holds no msg files.
   - **Behaviour** — `msg sync` runs the sync engine with the current project's
     folder as its start, and `msg sync --check` runs its check. Output and exit
     code are the engine's own. The engine file is not changed, and it is
     bundled into the CLI as it already is. Neither command commits. `msg check`
     reports on the current project's `project.yml` as it does today.
   - **Errors** — those of finding the current project.

5. **List what is half done with `msg status`** — module: Planning commands.
   - **Who and why** — the developer, before opening a pull request, and later
     the session-end check: acceptance is no longer gated at the merge, so
     something has to say which tasks were left half accepted.
   - **Behaviour** — for the current project it prints one line for each
     numbered task file whose boxes beneath `## Acceptance criteria` are partly
     ticked, with the count (`3/5`), and one line for each `test-script.md`
     with an unchecked step, with the number open. A file with no box ticked
     has not been started and is not listed. With nothing to list it says so,
     naming the project. `--all` does the same for every project of every
     home, under a `home/project` heading each, a project whose repository
     path is gone included. It reads boxes with the engine's own parsing, not
     a second one. It always exits `0`.
   - **Errors** — those of finding the current project; none with `--all`.

## Where things stand

Checked 2026-12-25:

- The branch is `main`. Fifteen files under `.claude/skills/` (the three review
  skills) are modified and uncommitted. They are not this run's.
- `project.yml` → `autopilot` sets only `checks`: typecheck, format check,
  build, test. Ending and manual checks take their defaults.
- CI also runs `make roadmap-check` and `npm pack --dry-run`, so this
  repository's own `Makefile` block and `scripts/roadmap-sync.mjs` must keep
  working.
- The sync engine is `templates/scripts/roadmap-sync.mjs`. Its `main(argv,
  startDir)` already takes a start folder and finds the nearest `project.yml`
  from there. `src/commands/check.ts` already imports from it, and it carries a
  guard so that it never runs itself when bundled.
- `src/core/shapes.ts` detects a shape from six paths only.
- `docs/naming.md`, the one rule doc, is an empty stub.
- `docs/requirements.md` holds the modules Continuous integration, Update and
  Code review. The next roadmap number is 05.
- This repository still uses msg installed the old way. After this run nothing
  can update that copy until the plugin run; the user chose that.

## Guardrails

Passed to every agent of the run word for word, never summarised.

- Write only inside this repository and the system temporary folder. Create or
  change nothing under `~/msg`, `~/.config`, `~/.ssh`, `~/.gitconfig` or any
  `~/.claude*` folder. This run builds commands that write to those places, and
  the user's real ones must not be the test bed.
- Every test, and every command you run by hand, points the home folder
  (`HOME`), the homes folder (`MSG_HOMES`) and git's global settings
  (`GIT_CONFIG_GLOBAL`) at temporary locations. No test reads the real SSH
  config or the real git identity: a test that passes only on this machine
  proves nothing.
- No network. No push, fetch or clone to a real address; a remote in a test is
  a bare repository in a temporary folder. Never call `gh` or Jira. A work
  identity is on this machine and must not be used by a run nobody watches.
- Read and write no other repository on this machine.
- Do not touch this repository's own installed msg copy: `.claude/`,
  `scripts/roadmap-sync.mjs`, the msg blocks of the `Makefile` and `CLAUDE.md`.
  The run itself depends on them, and the uncommitted files there belong to
  someone else.
- Do not delete or edit anything under `templates/`. Reading it is fine. It is
  the source a later run packages as a plugin.
- Add no runtime dependency and publish nothing. The CLI ships as one bundle.

## Fixed answers

What the interview skills are answered with, in the user's place.

- **Research** — skip it.
- **Front-end reference** — none. Nothing here has a screen.
- **API contracts, sequence diagrams, wireframes** — none: no endpoint, no
  route, no screen.
- **Kind of record** — each scope entry is a roadmap item, not an exploration.
- **Modules** — as each scope entry names them: Command line, Homes, Projects,
  Planning commands.
- **A question none of this answers** — take the simplest option that keeps
  every rule above, and log it as a decision.

## Ending

`leave-branches`, on top of `main`. Checks that need a person go to the report.

## Not in this run

- The Claude Code plugin, how it is switched on, and how project instructions
  reach a session. Until then no skill knows about homes: they work through
  the CLI only.
- The session-end check that calls `msg status`.
- The Jira tracker: publishing tasks as tickets, `.env.<project>`, the ticket
  template.
- The per-project branch pattern and ticket keys on tasks. They are built
  together with the Jira tracker.
- HTTPS remotes and a gh account in the profile; creating the remote
  repository.
- Moving the existing docs of msg-cli and of other repositories into a home. The user does
  that by hand.
- Removing this repository's own installed copy of msg.
- A replacement for `add-area`; rule docs written by a model from the code.
- A signal that a task landed in a repository whose merges happen on GitHub.
- Codex.

## Run log

Started 2026-12-25 on `main`.

- not this run's · fifteen modified files under `.claude/skills/` (msg-address-review, msg-code-review, msg-stack-review) were uncommitted at the start; never staged
- decision · 05 pre-roadmap · module → "Command line", new (brief)
- decision · 05 pre-roadmap · research skipped (brief)
- decision · 05 pre-roadmap · the README and usage text lose the removed commands in this item (brief, shared rule: each command is described in the item that builds it)
- decision · 05 plan-item · outcome → roadmap item 05, estimate 8, depends on nothing; no contract, diagram or wireframe (brief)
- decision · 05 plan-item · the two harness names (`claude`, `codex`) move into `src/core/tiers.ts`, because the kept `autopilot` reader and `check` still key on them; the adapter layer itself goes (simplest)
- decision · 05 plan-item · `renderManifest` stops writing the `harnesses:` line in this item, not in 07: nothing installs into a harness any more, and 07 needs a `project.yml` without it (simplest)
- decision · 05 plan-item · `SKILLS`, `ROLES`, `PORTABLE_SKILLS` and the role parser go with the installer; tests of template content list the folders under `templates/` (brief: a template test reads the template directly)
- decision · 05 plan-item · the address-review and stack-review tests build the installed skill folder themselves in the temporary folder, with the files of `msg-code-review` beside them (simplest)
- decision · 05 plan-item · `msg check` with no `project.yml` says `error: no project.yml in <root> — run msg check from a folder that holds one, or pass --root <dir>` (simplest; the brief removes the advice to run `msg init`)
- decision · 05 plan-item · README: the installer sections go, a short paragraph says this version installs nothing and `0.2.0` is the last with `init`; the workflow, unattended-run and code-review sections stay (simplest)
- decision · 05 plan-item · package description → "The msg planning workflow from the command line — check a project's planning docs."; keyword `scaffold` removed (simplest)
- decision · 05 rule doc · none changed: `docs/naming.md` holds no rule
- decision · 05 breakdown · slice list approved unattended (5 tasks):
  - wave 1 — 01 template tests read the templates directly · standard · deps —; 02 check without the role agents and the installer advice · standard · deps —
  - wave 2 — 03 remove update, uninstall, add-area and migrate-roadmap · standard · deps 02
  - wave 3 — 04 remove init and the harness layer · heavy · deps 01, 03
  - wave 4 — 05 version 0.3.0 and a README for what is left · standard · deps 04
- decision · 05 breakdown · the usage text loses each command in the task that removes it; the README changes once, in 05 (simplest)
- decision · 05 breakdown review · 14 gaps applied to the task files by the reviewer; all five tiers hold
- decision · 05 breakdown review · a removed command typed with one of its old flags (`msg update --dry-run`) answers `Unknown option`, exit 2, because the CLI parses flags before the command name; left as it is, since any unknown word does the same (simplest)
- blocker · 05 · `templates/scripts/roadmap-sync.mjs:430` still tells the reader to run `msg migrate-roadmap`; the guardrails forbid editing `templates/`, so it stays for a later run
- blocker · run · the baseline `npm test` before the first task (the orchestrator's, and the implementer's of 05/01) ran with the real `HOME`, `MSG_HOMES` and `GIT_CONFIG_GLOBAL`, against the guardrail; it was the unchanged suite of `main`. Every check since runs through a script that points all three at temporary locations
- task · 05/01 · standard · standard · 80b858a
- task · 05/02 · standard · standard · f02a5d5
- task · 05/03 · standard · standard · d5d1c06
- note · 05/03 · two comments still name functions this task deleted: `src/core/fs.ts:96` (`classifyFile`) and `src/core/manifest.ts:110` (`addAreaLine`); handed to the implementer of 05/04
- blocker · run · an `npx prettier` call by the implementer of 05/04 printed npm's "new version available" notice, so npm probably contacted its registry, against the no-network guardrail; no identity is involved. The check script now sets `NPM_CONFIG_UPDATE_NOTIFIER=false` and `NPM_CONFIG_OFFLINE=true`, and agents are told to do the same
- task · 05/04 · heavy · heavy · efd6d9e
- person · 05/05 · the README now says `0.2.0` is the last version with `init`; the removed section said `0.2.0` was tagged but not published to npm. Check whether it is published, and if not, say in the README that it comes from the git tag
- task · 05/05 · standard · standard · 6c693ce
- clean-up · 05 · nothing to remove
- kept · 05/04 · test/integration/init.test.ts "passes on a freshly scaffolded project" — overlaps the no-role-agents case and the bin test, but the Technical details keep this file's `check` cases
- kept · 05/04 · test/unit/description.test.ts "yields one entry per path scaffold() writes" — overlaps the bin test, but the Technical details keep the cases on kept exports
- kept · 05/04 · test/unit/description.test.ts "lists the manifest, the folder READMEs, ..." — the only unit test behind the describeScaffold order criterion
- kept · 05/04 · test/integration/bin.test.ts scaffold/check/second-scaffold case, with its literal path list — backs its own integration criterion
- kept · 05/04 · test/integration/bin.test.ts "no longer knows init, and writes nothing" — cli.test.ts covers the exit code, but only this proves the built CLI leaves the folder empty
- kept · 05/04 · test/integration/hooks.test.ts apply_patch case — moved from the deleted harness.test.ts; the only test of that hook behaviour
- kept · 05/04 · test/unit/description.test.ts Makefile.block and claude-block.md cases — they test document text, but the Technical details name them as kept
- kept · 05/01 · test/unit/skills.test.ts, roles.test.ts and docs.test.ts template cases — the Technical details keep every case on what a template says
- kept · 05/04 · src/prompts.ts askShape, askAuth, askSeed, isInteractive — nothing uses them yet, but the Technical details keep them for a later item
- kept · 05/04 · src/core/shapes.ts, description.ts and src/prompts.ts reworded comments — the old text described `init` or `uninstall`, so it is no longer true
- kept · 05/05 · README.md edits — each is a cut or rewording the Technical details ask for
- decision · 06 pre-roadmap · module → "Homes", new (brief); research skipped (brief)
- decision · 06 plan-item · outcome → roadmap item 06, estimate 8, depends on 05; no contract, diagram or wireframe (brief)
- decision · 06 plan-item · exit `2` is for a command line wrong in itself (unknown flag, missing argument, a name or address of the wrong form); exit `1` is for a refusal because of what is on the machine (folder not empty, alias not in the SSH config, not inside a home, a host that is neither the alias nor its `HostName`) (simplest reading of the brief's exit codes)
- decision · 06 plan-item · an adopted home takes name, email and alias from `home.yml`; `--git-name`, `--git-email` and `--ssh-host` are not read and nothing is asked; it never commits (simplest; the brief says no file changes)
- decision · 06 plan-item · the pre-push check is a text constant in `src/core/prePushHook.ts`, not a file under `templates/`, and uses shell builtins and git only (guardrails: nothing under `templates/` changes, one bundle)
- decision · 06 plan-item · the pre-push check prints one line for each kind of reason; for commits it names the first one and says how many more (simplest reading of "one line for each reason")
- decision · 06 plan-item · a secret file is matched by its name in any folder, and a commit that only deletes one is not a reason (brief: "adds or changes")
- decision · 06 plan-item · `ssh://git@<host>/…` is accepted by `set-remote` as the brief says, but in a home with an alias the pre-push check then refuses the push, because the rewrite rule only covers `git@<HostName>:`. `set-remote` prints a line that says so and names the `git@<alias>:` form. A second rewrite rule would close the gap; the brief names one rule only (simplest)
- decision · 06 plan-item · the SSH config is read without following `Include` lines (simplest)
- decision · 06 plan-item · `.msg-local.json` is `{ "projects": { "<name>": { "path": "<repository path>" } } }`; `msg homes` lists every folder of a home that holds `project.yml`, and says `not registered on this machine` for one with no recorded path (simplest; a cloned home would otherwise list nothing)
- decision · 06 plan-item · a git name or email that holds a line break or ` #` is a wrong argument, because the YAML reader of `home.yml` could not give it back (repository: `parseSimpleYaml`)
- decision · 06 rule doc · none changed: `docs/naming.md` holds no rule
- decision · 06 breakdown · slice list approved unattended (6 tasks):
  - wave 1 — 01 find homes and list them with msg homes · standard · deps —; 02 the pre-push check · heavy · deps —
  - wave 2 — 03 msg init creates and adopts a home · heavy · deps 01, 02
  - wave 3 — 04 pick the SSH alias of a home · standard · deps 03
  - wave 4 — 05 attach a remote with msg set-remote · standard · deps 04
  - wave 5 — 06 describe homes in the README · light, documentation · deps 05
- decision · 06 breakdown · a push whose every ref is a deletion passes before any check, the one on `home.yml` included (brief: "is not checked")
- person · 06 · run `msg init <name>` on a real terminal, without `-y`, and answer the questions; the tests replace them
- person · 06 · push from a home with an SSH alias to a real remote, once with the right identity and once with a commit made under the other email; no test may use the network or a real identity
- decision · 06 breakdown review · 24 gaps applied to the task files by the reviewer; tiers of 04 and 05 raised from standard to heavy
- decision · 06 breakdown review · the README sentence becomes "`0.2.0` is the last version whose `init` writes into a repository", because `init` exists again (simplest)
- decision · 06 breakdown review · `set-remote` in a home whose alias this machine's SSH config does not resolve refuses whatever the address, exit `1`, and names `msg init <name>` (simplest)
- decision · 06 breakdown review · adopting a `home.yml` with no git name is refused like one with no git email (simplest)
- decision · 06 breakdown review · `msg homes` prints the folder's name for a `home.yml` with no name, and `not set` for a missing email (simplest)
- decision · 06 breakdown review · a `core.hooksPath` that git reports in the home makes git skip `.git/hooks/pre-push`; `init` prints a `warning:` line and changes no setting, because the brief names the settings `init` writes. Setting `core.hooksPath` in the home would close the gap (simplest)
- blocker · 06 · the pre-push check reads the push address with `git ls-remote --get-url`, as the brief says, which does not see a separate `remote.origin.pushurl`; left as the brief has it
- note · 06/01 · `msg homes` on a hand-written home that is not a git repository, inside another repository, would show that repository's `origin`; homes made by `msg init` are repositories
- task · 06/01 · standard · standard · 5726eba
- task · 06/02 · heavy · heavy · 54008fb
- note · 06/02 · the pre-push check also compares the address git passes as its second argument, so a separate `pushurl` is seen; this closes the blocker above and goes past the brief's "as `git ls-remote --get-url` gives it"
- note · 06/02 · the pre-push check has one refusal the brief does not list, `git cannot read the commits to be sent`; no test covers it
- note · 06/03 · an extra positional argument is ignored, so an unquoted `--git-name Ada Lovelace` uses only `Ada`
- note · 06/03 · an empty answer to a question makes the prompt library show `undefined` on that line before msg prints its error
- task · 06/03 · heavy · heavy · cfbd903
- note · 06/03 · after a first commit that failed, `home.yml` is on disk, so a second `msg init` adopts the folder and never makes that commit
- person · 06/04 · decide whether `init` should remove the rewrite rule of the old alias when a home's `sshHost` is changed in `home.yml`; today the old rule stays, git uses it, and the pre-push check refuses the push
- person · 06/04 · decide whether adopting a home whose alias this machine does not resolve should print another hint than "or pass --ssh-host none", which does not help there because the flag is not read
- note · 06/04 · the alias question is asked even when the SSH config has no entry; the list then holds only `none`
- task · 06/04 · heavy · heavy · d56e7f6
- note · 06/05 · an `ssh://` address with a port is refused as a wrong argument, because the brief's form has none
- note · 06/05 · `pushes go to` prints what `git ls-remote --get-url origin` gives, so it does not show a `pushurl` set by hand
- task · 06/05 · heavy · heavy · 0a91820
- note · 06/06 · README.md "Homes" says `init` commits both files, "then sets" `user.name` and `user.email`, and "Last, it installs the pre-push check"; the order is the reverse: `create()` in src/commands/init.ts calls `setUpRepository` (settings, rewrite rule, hook) before it writes and commits the files, and the command's output shows that order. The end state is the same.
- note · 06/06 · README.md first pre-push bullet reads "sends a commit ... whose git `user.email` in the home is not that email"; a commit has no `user.email` in the home. The hook checks the home's configured `user.email` on its own, apart from the commits.
- note · 06/06 · README.md "It asks for what it is missing" holds on a terminal only; off a terminal `init` asks nothing and takes the defaults even without `-y`
- task · 06/06 · light · light · 5bd37e8
- clean-up · 06 · removed 2, kept 3 · a92253c
- removed · 06/01 · src/core/homes.ts:21 comment on `listHomes` — it repeats the sort and the join below it
- removed · 06/02 · test/integration/pre-push-hook.test.ts:56 comment on `commit` — it repeats the helper's name and its last line
- kept · 06/05 · test/integration/set-remote.test.ts:96 "accepts %s" — it overlaps other tests in the file, but it is the direct test of the criterion on accepted addresses, and the only one with the ssh:// form in a home with no alias
- kept · 06/04 · test/integration/init-home.test.ts:302 "sets nothing in an adopted home with the alias %s" — it looks like the new-home refusal test at 281, but it backs its own criterion on adopting
- kept · 06/03 · test/integration/bin.test.ts and test/unit/cli.test.ts, the removed `init` cases — the task's Technical details ask for that, and the dropped `cwd` parameter had no other caller
- decision · 07 pre-roadmap · module → "Projects", a new module; rows UN.1 and FR.1.1 to FR.1.12 (brief)
- decision · 07 pre-roadmap · research skipped (brief)
- decision · 07 plan-item · outcome → roadmap item 07, depends on 06, estimate 5; no contract, diagram or wireframe (brief)
- decision · 07 plan-item · "today's defaults" for a new repository → the shape found from the repository, auth included, rule docs not seeded; these are what the removed `init` took (repository, `git show main:src/commands/init.ts`)
- decision · 07 plan-item · `detectShape` is replaced by the new inference, and its six paths stay as the path signs (simplest)
- decision · 07 plan-item · `--shape`, `--auth`, `--no-auth`, `--seed`, `--no-seed` with an existing repository → wrong argument, exit 2, not silently ignored (simplest that cannot mislead)
- decision · 07 plan-item · a project name must match `^[a-z0-9][a-z0-9-]*$`; a default that does not (a folder such as `.dotfiles` gives `-dotfiles`) is a wrong argument that names `--name` (simplest)
- decision · 07 plan-item · a repository that is itself a home (`msg add-repo .` inside a home) is refused; the brief does not list it (simplest that keeps a home out of itself)
- decision · 07 plan-item · a path that does not exist, or is not in a git working tree, is exit 1 and not 2, as item 06 split the codes: 1 is for what was found on the machine (repository)
- decision · 07 plan-item · the email check runs `git config user.email` in the repository, so it sees what a commit there would use, and comes before any question (simplest)
- decision · 07 plan-item · inside a home, a folder that is not in a project (the home's root, or a folder with no `project.yml`) is one refusal the brief does not word (simplest)
- decision · 07 plan-item · a registered project whose folder holds no `project.yml`, a `--root` that does not exist, and a `.msg-local.json` that cannot be parsed when `add-repo` would write it, are refusals the brief does not list (simplest)
- decision · 07 plan-item · when the commit of the project folder fails, git's message is printed with exit 1 and the folder and the record stay, as `init` leaves a failed first commit (repository)
- decision · 07 plan-item · the project folder is committed with the home's name and email from `home.yml` through the environment, as the first commit of `init` is (repository)
- decision · 07 rule doc · none changed; `docs/naming.md` is the only rule doc and holds no rule (repository)
- blocker · 07 · `git rev-parse --path-format=absolute` needs git 2.31 → this machine has 2.53.0, from `git --version`; a user on an older git gets git's own error
- decision · 07 breakdown · slice list counts as approved (unattended):
  - wave 1 — could run in parallel: 01 find the current project and `msg where` (back-end, heavy, deps —); 02 infer the shape and areas of a repository (back-end, standard, deps —)
  - wave 2 — alone: 03 `msg add-repo` registers a repository, every repository treated as existing (back-end, heavy, deps 01, 02)
  - wave 3 — alone: 04 new or existing, with `--shape`, `--auth`, `--seed` (back-end, standard, deps 03)
  - wave 4 — alone: 05 projects in the README (documentation, light, deps 04)
- decision · 07 breakdown · the refusal for a failed commit of the project folder has no criterion; it is one line of git's own (simplest)
- decision · 07 breakdown review · 10 gaps applied by the reviewer, 0 left open: in 03 the order of the `.msg-local.json` check and of the command-line check, and criteria for a failed commit, a `home.yml` with no git name or email, a repository recorded in another home, `no email` and the `created project` line; in 01 a criterion for a common git folder not named `.git`; in 04 the order of the new-or-existing question, and criteria for `--new` without `--shape` and for `--no-auth` and `--no-seed` on an existing repository
- note · 07/01 · a repository recorded more than once is always reported as "registered in two homes", also with three entries or with two entries in one home
- note · 07/01 · a linked worktree of a repository made with `--separate-git-dir` probably resolves to the worktree itself, so `msg where` there would say it is not registered; not run, and no criterion covers it
- note · 07/01 · whether a folder is inside a home is decided from the path as given, so a symbolic link from outside a home into it is not seen as inside that home; not run
- task · 07/01 · heavy · heavy · 0bffa7a
- note · 07/02 · from reading the code, `inferProject` would throw when `apps`, `packages` or `libs` is a regular file and not a folder; no criterion covers it and it was not run
- task · 07/02 · standard · standard · bf7f785
- note · 07/03 · the checks run in the order of the task file, so a badly formed `--name` outside a home gives the "not inside a home" refusal, exit 1, and not exit 2
- note · 07/03 · when the commit of the project folder fails, the lines up to `recorded …` are still printed, because the folder and the record stay
- task · 07/03 · heavy · heavy · 24c1173
- person · 07/04 · run `msg add-repo <path>` on a real terminal without `-y`, in a throwaway home and repository, and look at the name, new-or-existing, shape, auth and seed questions; the tests mock the prompts
- task · 07/04 · standard · standard · 3dd1100
- note · 07/05 · README.md:117-119 says `--existing` refuses the shape, sign-in and seed options. They are also refused when the repository is taken as existing without that flag: `msg add-repo <repo> --shape api -y` on a repository with a commit exits 2 and asks for `--new`
- note · 07/05 · README.md:97-100 says a name is lowercase letters, digits and dashes. It must also start with a letter or a digit, so the default name for a folder such as `.dot` is refused
- task · 07/05 · light · light · c474f1e
- clean-up · 07 · nothing to remove
- kept · 07/03 · test/integration/add-repo.test.ts:319 name cases — they overlap test/unit/add-repo.test.ts, but an `(integration)` criterion asks for `--name` and the `My_App.js` default, and the `(unit)` criterion covers only what is asked
- kept · 07/03 · test/integration/add-repo.test.ts:197 and :219 output cases — they touch the signs and skipped files that test/unit/core.test.ts proves, but they back the criterion on the printed lines and their order
- kept · 07/05 · README.md `msg where` text in both "Commands" and "Projects" — task 05 asks for both places
- kept · 07/03 · src/commands/init.ts and src/core/homes.ts, `committerEnv` and `readCommittingHome` moved out of `init` — `add-repo` uses both, and putting the old text back would duplicate the code
- decision · 08 pre-roadmap · module → "Planning commands", a new module; rows UN.1 and FR.1.1 to FR.1.5 (brief)
- decision · 08 pre-roadmap · research skipped (brief)
- decision · 08 plan-item · outcome → roadmap item 08, depends on 07, estimate 3; no contract, diagram or wireframe (brief)
- decision · 08 plan-item · `check(folder)` stays a function of a folder and `src/cli.ts` finds the project first, so the tests that call it directly stay (simplest)
- decision · 08 plan-item · the "no project.yml" line of `msg check` is removed, because finding the current project refuses that case first (simplest)
- decision · 08 plan-item · the steps `where` runs to find its project move into one shared function, and `sync` and `check` use it (simplest)
- decision · 08 plan-item · `--check` is read by `sync` only; on another command it is ignored, as the other options are (repository)
- decision · 08 rule doc · none changed (repository)
- blocker · 08 · the engine's messages still name `make roadmap-sync` and `npx @lucas-gomide/msg-cli init` (templates/scripts/roadmap-sync.mjs:55 and :890) → left as they are, because the brief forbids changing the engine; `msg sync --check` prints them
- person · 08 · after this item `msg check` run in this repository refuses, because its plan is still in the repository and not in a home; `make roadmap-check` keeps working. The brief leaves moving the docs to you
- decision · 08 breakdown · slice list counts as approved (unattended):
  - wave 1 — alone: 01 `msg sync` and `msg sync --check`, with the shared steps that find a command's project (back-end, standard, deps —)
  - wave 2 — alone: 02 `msg check` on the current project (back-end, standard, deps 01)
  - wave 3 — alone: 03 sync and check in the README (documentation, light, deps 02)
- decision · 08 breakdown review · 7 gaps applied by the reviewer, 0 left open: in 01 criteria for the engine's exit 1 on a problem, for a linked worktree and for the engine's standard error lines; in 02 what stays of the rewritten test in `test/integration/bin.test.ts`, and that it sets `GIT_CONFIG_NOSYSTEM`; in 03 exit 1 of `sync --check` for a stale table or a problem, the README's workflow step that still says `make roadmap-sync`, and where the new paragraph goes
- task · 08/01 · standard · standard · 2418ae1
- task · 08/02 · standard · standard, standard · d2b6f64
- note · 08/03 · README.md:149-150: `msg sync --check` exits `2`, not `1`, when the engine cannot read the docs at all, such as a missing docs/roadmap/ folder
- task · 08/03 · light · light · 4f6b87f
- clean-up · 08 · nothing to remove
- kept · 08/01 · test/integration/sync.test.ts, refusals and place cases — they overlap where.test.ts on the lookup, but they are the only tests behind two of 08/01's `(integration)` criteria for `msg sync`
- kept · 08/02 · test/integration/check.test.ts, MISSING case — init.test.ts tests `check(folder)` directly; this is the only test of the criterion through `msg check` in a registered repository
- kept · 08/02 · test/integration/check.test.ts, `process.chdir` comment — it says why the mocked working folder is not enough
- kept · 08/01 · src/core/projects.ts, `withProject` doc comment — it says that a refusal is returned as the result, not thrown
- kept · 08/03 · README.md, `msg sync` and `msg check` text in both "Commands" and "Projects" — the Technical details bullets ask for both places
- decision · 09 pre-roadmap · module → "Planning commands", which item 08 opened; rows UN.2 and FR.2.1 to FR.2.6 (brief)
- decision · 09 pre-roadmap · research skipped (brief)
- decision · 09 plan-item · outcome → roadmap item 09, depends on 08, estimate 3; no contract, diagram or wireframe (brief)
- decision · 09 plan-item · "partly ticked" is what the engine's `taskStatus` calls `in-progress`, read through its `loadRoadmap` and `loadTasks` (repository)
- decision · 09 plan-item · a task folder with no roadmap item of its number is skipped for its task files, as the engine skips it (repository)
- decision · 09 plan-item · line formats → `<path>  <ticked>/<total>` and `<path>  <n> open`, paths relative to the project folder; `nothing half done in <project>`; with `--all` a `<home>/<project>` heading and indented lines (simplest)
- decision · 09 plan-item · "always exits 0" covers what it lists; a refusal of finding the current project is still exit 1, as the brief's shared rules and its Errors line say (brief)
- decision · 09 plan-item · when the engine cannot read a project's docs, status prints `cannot read the docs — <message>` for that project and still exits 0 (simplest)
- decision · 09 plan-item · `--all` with no project anywhere prints one line that names `msg add-repo`; `--root` is not read with `--all` (simplest)
- decision · 09 rule doc · none changed (repository)
- blocker · 09 · the engine does not export its checkbox pattern (templates/scripts/roadmap-sync.mjs:45) and never reads `test-script.md`, and the brief forbids editing the engine → task files are read through the engine's `loadTasks`; the open steps of `test-script.md` are counted with the same pattern written once more in `src/commands/status.ts`. This is a second copy of one line, against "not a second one"
- decision · 09 breakdown · slice list, counted as approved: wave 1 — 01 list what is half done in the current project (back-end, standard, deps —); wave 2 — 02 list what is half done in every project with --all (back-end, standard, deps 01); wave 3 — 03 describe msg status in the README (back-end, light, documentation, deps 02) (brief)
- decision · 09 breakdown review · 5 gaps applied, 0 not applied: 02 heading is `<home's folder name>/<project name>`; 01 order across folders; 01 linked worktree; 01 project with no tasks folder; 02 a missing `--root` with `--all` still returns 0 (reviewer)
- note · 09/01 · verifier's observation: folders are listed in name order (`numberedFolders` in src/commands/status.ts), so `100-` would sort before `99-`; the engine lists its folders the same way
- note · 09/01 · implementer's choices: a `test-script.md` in a numbered tasks folder is listed even when no roadmap item has that number; the engine's problems (a task file with no acceptance heading, a tasks folder with no roadmap item) are not printed, so those tasks do not appear
- task · 09/01 · standard · standard · 76f1d11
- extra · 09/02 · src/core/projects.ts:129 the comment on listProjects mostly repeats the code (names, sorted)
- note · 09/02 · the last step of the `## 01` section of docs/tasks/09-list-what-is-half-done-with-msg-status/test-script.md expects the usage line `msg status [--root <dir>]`; task 02 changed it to `msg status [--all] [--root <dir>]`. The ticked step was left as written; the `## 02` section checks the new line
- note · 09/02 · `src/commands/homes.ts` now takes its project list from a shared `listProjects` in src/core/projects.ts, a file the task did not name; same filter and sort, `msg homes` prints the same
- task · 09/02 · standard · standard · dc0ea23
- task · 09/03 · light · light · 46bedf2
- clean-up · 09 · removed 1, kept 0 · 91d2997
- removed · 09/02 · src/core/projects.ts:129 comment — the one-line comment on `listProjects` repeats the function's name, its `string[]` return type and its `.sort()`; found nothing else to remove in the item's diff

Run ended 2026-12-25: leave-branches, last branch `feat/09-msg-status`.
