# Goal: Move msg's planning state out of the code repository into homes, and redefine the CLI around them

**Status:** not executed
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
