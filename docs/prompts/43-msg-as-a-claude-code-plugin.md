# Goal: Ship msg's skills, agents and hooks as a Claude Code plugin that works from a home

**Status:** executed on 2026-12-26
**Rating:** —
**Focus:** MVP

## Context

msg is a command-line tool in TypeScript (`node:util` `parseArgs`,
`@clack/prompts`, one `tsup` bundle, `vitest`) that supports planning software
work in documents. Brief 41 moved the planning state out of the code repository
into **homes**: git repositories of the user's own under `~/msg`, one project
folder per code repository. Since then nothing brings the skills, agents and
hooks to a session, and none of them knows that a project lives in a home. This
run packages them as a **Claude Code plugin** in this repository, makes them
find the project through the `msg` command, and writes nothing into a code
repository. It is for one person on their own machines; nothing is published.
Evals of what the skills produce are the next brief, not this one.

Run with `/msg-autopilot docs/prompts/43-msg-as-a-claude-code-plugin.md`.

## Scope

Rules every item shares:

- **The plugin** is the folder `plugin/` of this repository. Its name is `msg`.
  Claude Code puts that name in front of everything in it: a skill folder
  `autopilot` is `/msg:autopilot`, an agent `implementer` is `msg:implementer`.
- **Old name, new name.** Every skill and agent loses its `msg-` prefix:
  `msg-roadmap-plan-item` becomes `roadmap-plan-item`, `msg-verifier` becomes
  `verifier`. In text, a skill is always written `/msg:<name>` and an agent
  `msg:<name>`.
- **The current project** is the one `msg where` prints: from a registered
  repository, a worktree of it, or the project folder itself. **The project
  folder** holds `project.yml` and `docs/`. **The code repository** is the
  repository the session works in. **The home** is the git repository that
  holds the project folder.
- **Silent where not registered.** The plugin is switched on for the user, so
  it loads in every session on the machine. In a folder with no current
  project, every hook prints nothing and exits `0`.
- **Nothing is written into a code repository** by a skill, an agent or a hook,
  except the code a task asks for. A planning document goes into the project
  folder or nowhere.
- **Hooks are shell scripts** that need `bash`, `jq`, `git` and `msg` on the
  `PATH`, as today's hooks need the first three. What takes parsing lives in
  the CLI, where it is tested; a hook script stays a few lines.
- **No test starts Claude Code.** A hook is tested by running its script with
  the JSON Claude Code would send. A skill or agent file is tested for its
  shape and for the words a rule depends on.
- **Exit codes, refusals and `--root`** are as brief 41 left them: `0` ok, `1`
  a refusal, `2` wrong arguments; a refusal prints one line on stderr that
  starts with `error:` and says what to do next.
- **The README and the usage text** describe each thing in the item that builds
  it.

1. **Make the engine name the CLI** — module: Planning commands. The sync
   engine stops naming commands that are gone, and shares its checkbox reading.
   - **Who and why** — the developer who runs `msg sync --check` in a home and
     is told to run `make roadmap-sync`, which does not exist there.
   - **Behaviour** — in `templates/scripts/roadmap-sync.mjs`:
     - the stale message ends `Run \`msg sync\`.`;
     - the message for a roadmap item that is still one file says to move it to
       `<slug>/README.md` and names no command;
     - the message for a missing roadmap folder says to create the folder or
       correct `structure.roadmap` in `project.yml`, and names no command;
     - the line it writes for an item with no breakdown names
       `/msg:roadmap-task-breakdown NN`;
     - comments that describe the in-repository layout are corrected.
     The engine exports what reads a checkbox line. `src/commands/status.ts`
     uses it for `test-script.md` and holds no pattern of its own. The golden
     files and the tests that pin the old strings change with them. The engine
     file keeps its place and its name.
   - **Errors** — none of its own. A project synced before this change shows
     its no-breakdown lines as stale once; `msg sync` rewrites them.

2. **Package the skills, agents and hooks as a plugin** — module: Plugin. The
   files move from `templates/` into `plugin/`, stored as Claude Code loads
   them.
   - **Who and why** — the maintainer: `templates/` holds sources that only a
     deleted renderer could turn into loadable files.
   - **Behaviour**
     - `plugin/.claude-plugin/plugin.json` holds `name` (`msg`), `description`
       and `author`, and no `version`: a version there would pin an installed
       copy.
     - `.claude-plugin/marketplace.json` at the repository's root makes the
       repository a marketplace named `msg-cli`, with `owner.name` and one
       plugin entry: `name` `msg`, `source` `./plugin`, no `version`.
     - Moved with `git mv`, so history follows: `templates/skills/msg-<x>/` to
       `plugin/skills/<x>/`, `templates/agents/msg-<x>.md` to
       `plugin/agents/<x>.md`, `templates/hooks/` to `plugin/hooks/`. Nothing
       registers the hooks yet; items 3 and 4 do.
     - `templates/` keeps what `msg add-repo` writes (`project/`, `docs/`) and
       the engine (`scripts/`). `templates/project/Makefile.block` is deleted.
     - The skill `msg-setup` is deleted: every line of it describes the old
       installer. Eighteen skills remain.
     - Each skill's `name:` is its folder name, without the prefix.
     - Each agent's frontmatter is written out. `name:` loses the prefix.
       `access:` becomes `tools:` — `read` is `Read, Grep, Glob, Bash`; `docs`
       adds `Edit, Write, Skill`; `edit` adds `WebFetch, WebSearch` to that.
       `tier:` becomes `model:` — `light` `haiku`, `standard` `sonnet`, `heavy`
       `opus`.
     - `{{tier-models}}` is replaced, in the four skills that hold it, by the
       table of the three tiers with their Claude Code defaults and the
       sentence that the tier's value is passed as the `model` of the spawn, as
       an alias.
     - Every reference changes to the new names: a skill as `/msg:<name>`, an
       agent a skill spawns as `msg:<name>`.
     - A skill names a file of its own folder as `${CLAUDE_SKILL_DIR}/<file>`
       and a file elsewhere in the plugin as `${CLAUDE_PLUGIN_ROOT}/<path>`.
       No skill names `.claude/skills/`, `.claude/agents/` or `templates/`.
     - The review script exists once, in `plugin/skills/code-review/`, with
       every brief it reads beside it, `stack-brief.md` included. The skills
       `stack-review` and `address-review` call it as
       `${CLAUDE_PLUGIN_ROOT}/skills/code-review/review.mjs`. The script keeps
       the name `review.mjs`, which the branch guard looks for.
     - `package.json` becomes version `0.4.0`; its description says msg is a
       command line and a Claude Code plugin; `files` gains `plugin`.
       `tsconfig.js.json` type-checks `plugin/skills/**/*.mjs`, and
       `.prettierignore` skips `plugin/`.
     - Tests prove the shape, since nothing here can load the plugin: both JSON
       files parse and hold the keys above and no `version`; every skill has
       `name` equal to its folder and a `description`; every agent has `name`
       with no colon, `description`, `tools` and `model`; nothing under
       `plugin/` holds `{{`, an old `msg-` skill or agent name, or a path
       through `.claude/`; every `${CLAUDE_SKILL_DIR}/…` and
       `${CLAUDE_PLUGIN_ROOT}/…` path a file names exists. The tests that read
       `templates/skills`, `templates/agents` or `templates/hooks` read
       `plugin/` instead; the address-review and stack-review tests stop
       building the skill folder themselves.
   - **Errors** — none of its own.

3. **Tell a session which project it is in** — module: Plugin. A new command,
   `msg context`, prints what a session needs to know; two hooks hand it to the
   session and to each sub-agent.
   - **Who and why** — the developer, whose planning rules used to be a block
     in the repository's `CLAUDE.md`. That file is no longer touched, so the
     rules have to reach the session another way.
   - **Behaviour — `msg context [--short] [--root <dir>]`** prints Markdown for
     the current project, in this order:
     - the project's name, then the absolute paths of the project folder, the
       home and the code repository;
     - where things are, as absolute paths: `project.yml`, each folder under
       `structure`, the requirements file, `docs/prompts/`, and one line for
       each area with its rule doc;
     - the commands: `msg sync`, `msg sync --check`, `msg status`, `msg where`;
     - then, unless `--short`, the planning rules. They are the text of
       `templates/project/claude-block.md`, moved to
       `templates/project/session-context.md` and rewritten to say what this
       brief decides: the project folder is the manifest's place, not the
       repository's root; requirements come first; numbers are permanent; only
       the engine writes tables; planning documents are committed in the home
       (item 5); a branch before the first code edit, in the code repository;
       accepting a task is ticking every box and writing its test-script
       section; nothing gates a merge any more, and `msg status` lists what was
       left half accepted; a breakdown is retired after its branch shipped, on
       a `**Merged:** <date>` or `**Landed:** <date>` line written by hand on
       the roadmap item. It names no `make` target, no `CLAUDE.md` block, no
       `.claude/` path and no installer.
     The whole output stays under 10,000 characters, the most a hook may add; a
     test proves it for a project with every area.
   - **Behaviour — `msg context --hook <event>`** is what the hook scripts
     call. `<event>` is `SessionStart` or `SubagentStart`. It prints one JSON
     object, `{"hookSpecificOutput": {"hookEventName": "<event>",
     "additionalContext": "<text>"}}`, and always exits `0`. The text is the
     full context for `SessionStart` and the `--short` one for `SubagentStart`:
     a sub-agent has its own brief and needs the paths, not the rules. With no
     current project because the folder is in no git repository, or its
     repository is not registered, it prints nothing. For any other refusal of
     finding the project, the text is the one `error:` line, so the session can
     tell the user.
   - **Behaviour — the hooks.** `plugin/hooks/hooks.json` wraps its events in a
     top-level `hooks` key and registers `plugin/hooks/session-start.sh` for
     `SessionStart`, with no matcher, so it runs again after a compaction, and
     `plugin/hooks/subagent-start.sh` for `SubagentStart`. Each command is
     written `"\"${CLAUDE_PLUGIN_ROOT}\"/hooks/<file>"`. A script reads `cwd`
     from the JSON on stdin and calls `msg context --hook <event> --root <cwd>`.
     When `msg` is not on the `PATH`, `session-start.sh` prints the same JSON
     shape with one line that says so and names `make install-local`, and
     `subagent-start.sh` prints nothing. When `jq` is missing, both print
     nothing.
   - **Errors** — `msg context` without `--hook`: those of finding the current
     project; an unknown `<event>` is a wrong argument.

4. **Keep the branch guard and replace the two gates** — module: Plugin. Of
   the four hooks, the branch guard stays; the acceptance gate and the retire
   hook go; a check at the end of a session takes their place.
   - **Who and why** — the developer. Task files are in a home now, so a merge
     in the code repository carries none: the gate has nothing to judge and the
     retire hook nothing to stamp. Something still has to say what was left
     half accepted.
   - **Behaviour — the branch guard** (`branch-guard-pre.sh`,
     `branch-guard-post.sh`) does what it does today, with four changes:
     - it acts only in a session whose working folder has a current project. It
       asks `msg where` once for each session and remembers the answer beside
       its other flags;
     - what counts as code is judged on the file's path **relative to the root
       of the code repository**. A file outside that repository, the home
       included, is never code. A repository under `~/src/` no longer makes
       every file code;
     - a branch unlocks code edits only when it was created in the code
       repository. One created from a working folder in another repository, or
       with `git -C <dir>` naming another repository, does not;
     - its message points at the session context, not at a `CLAUDE.md` section.
   - **Behaviour — removed**: `acceptance-criteria-gate.sh` and
     `retire-breakdown-post.sh`, with their tests. No hook needs a target
     branch any more.
   - **Behaviour — `msg status --quiet`** prints only the lines of what is half
     done. With nothing to list, or with no current project, it prints nothing.
     It always exits `0`.
   - **Behaviour — the session-end check**: `plugin/hooks/session-end.sh`,
     registered for `SessionEnd` with a `timeout` of 10 seconds, because the
     default there is 1.5. It calls `msg status --quiet --root <cwd>`. When
     that prints lines, the script writes `msg: half done in <project>` and the
     lines to stderr, the one channel a session-end hook has to the user.
     Otherwise it prints nothing. It always exits `0`.
   - **Behaviour — `hooks.json`** gains `PreToolUse` with the matcher
     `Write|Edit|MultiEdit` for the guard, `PostToolUse` with the matcher
     `Bash` for its second half, and `SessionEnd`.
   - **Errors** — a hook never fails a session: with `msg`, `jq` or `git`
     missing, each script exits `0` and prints nothing.

5. **Make the planning skills work in a home** — module: Plugin. The skills
   that read and write planning documents find them in the project folder and
   commit them in the home.
   - **Who and why** — the developer, in a repository that holds no msg file:
     today every planning skill looks for `project.yml` at the repository's
     root and finds nothing.
   - **Behaviour — every planning skill** (`pre-roadmap`, `roadmap-plan-item`,
     `roadmap-task-breakdown`, `roadmap-task-review`, `roadmap-sync`,
     `docs-adapt`, `api-contracts`, `sequence-diagrams`, `wireframes`):
     - it takes the project folder from the session context, and runs
       `msg where` when the context does not hold it. When that refuses, it
       stops, repeats the refusal, and writes nothing;
     - `project.yml` and every planning path are read from the project folder.
       "The repository", where a skill reads code, a `package.json` or a served
       API description, stays the code repository;
     - `msg sync` and `msg sync --check` stand where `make roadmap-sync` and
       `make roadmap-check` stood. No skill names `npx @lucas-gomide/msg-cli`,
       `msg init` as an installer, `add-area`, `migrate-roadmap`, `uninstall`,
       a `Makefile` or a vendored engine;
     - a reference to code is written as a path from the code repository's
       root. A link between two planning documents stays relative.
   - **Behaviour — committing.** A skill that wrote planning documents ends by
     committing them in the home: on the branch the home is on, only the paths
     it wrote, with a message in the `<type>: summary` form. It sets no name,
     email or author: the home's own git settings carry the identity. It never
     pushes, never creates a branch in the home, and never stages a file it did
     not write. Other changes in the home stay as they are. When the commit
     fails, it prints git's message and leaves the files. A skill told that the
     run is unattended leaves the commit to its caller.
   - **Behaviour — skill by skill**
     - `api-contracts` no longer writes `openapi.json` at a repository's root
       when it finds no manifest; it stops. It looks for the served description
       in the code repository and for other items' contracts in the project
       folder.
     - `roadmap-task-breakdown` says `test-script.md` sits in
       `docs/tasks/<item>/`, beside the task files, and drops the single-file
       item shape and the gate's rules. In their place: nothing blocks a merge,
       and `msg status` lists a task left half accepted.
     - `roadmap-sync` says the marker that retires a breakdown is written by
       hand after the item's branch was merged in the code repository, then
       `msg sync`, then the folder is retired with a commit in the home.
     - `docs-adapt` reads the stack from the code repository and writes the
       rule docs in the project folder. To add an area it says to add the line
       under `areas:` in `project.yml` and create the doc, by hand.
     - `write-prompt` and `write-prompt-slides` write into the project's
       `docs/prompts/`. With no current project they give the prompt in the
       conversation, write no file, and say `msg add-repo <path>` registers the
       repository.
     - `brainstorm`, `grill-me` and `commit` work anywhere and change only
       where they name another skill. `commit` says it commits the code
       repository only.
   - **Errors** — no current project: the refusal of `msg where`, repeated, and
     nothing written.

6. **Read the project's rules from the home in a code review** — module: Code
   review. The review script finds the project folder and treats it as a
   source.
   - **Who and why** — the author of a change: with the docs in a home, a
     review finds no manifest, falls back to generic conventions and says
     nothing about it.
   - **Behaviour** — `review.mjs` runs `msg where --root <the repository>`.
     With a project folder it reads from there what it read from the
     repository: `project.yml` for the check commands and the areas, the rule
     docs, the task files and the roadmap entry of the item the branch names,
     and the brief whose run log names the task. It copies them into the run
     folder as it does today. What it reads from the code repository itself, a
     `CLAUDE.md` or a contributing guide of a touched folder, is unchanged.
     With no project, or no `msg` on the `PATH`, it goes on as it does today
     with no manifest, and the report says in one line that no msg project was
     found. The cleaner's rules are read from `agents/cleaner.md` of the
     plugin, found from the script's own folder, no longer from
     `.claude/agents/` or `.codex/agents/`. The base of a review is found as
     today; the three skills say to pass `--target` when the work targets
     another branch than the remote's default.
   - **Errors** — none new. A repository registered in two homes is reported
     in the same line as "no msg project", with the refusal.

7. **Run autopilot across the code repository and the home** — module:
   Autopilot. The skill `autopilot` and the five agents are rewritten for two
   working trees.
   - **Who and why** — the developer who starts an unattended run: the skill
     assumes the brief, the task files and the code share one repository and
     one commit.
   - **Behaviour**
     - The brief and its run log live in the project's `docs/prompts/`. The
       skill takes a path from the project folder or an absolute one.
     - Before anything it finds the project folder as item 5 says. With none it
       stops and names `msg add-repo <path>`.
     - The branch the code repository is on is the run's target. Uncommitted
       files are listed for both repositories; in the home, everything
       uncommitted but the brief is someone else's.
     - **In the code repository**: one branch for each item, created with
       exactly `git checkout -b <type>/<NN>-<slug>` from that repository, items
       stacked; one commit for each task, holding the task's code and nothing
       else; one clean-up commit for each item.
     - **In the home**: no branch. One commit for an item's requirements and
       roadmap entry, one for its breakdown, and one for each task: the ticked
       boxes, the task's test-script section and the tables `msg sync` rewrote,
       made right after the task's code commit, with that commit's short hash
       in its message. One at the end for the brief and its run log. Each as
       item 5 says: only this run's paths, the home's own identity, no push.
     - The checks of `autopilot` → `checks` run in the code repository.
       `msg sync`, then `msg sync --check`, stand where the two `make` targets
       stood.
     - An implementer writes code in the code repository, ticks boxes and
       writes its test-script section in the project folder, and commits in
       neither. A verifier is given the uncommitted changes of both, and both
       working trees must be unchanged after it. The breakdown reviewer's
       changes are in the home only. The cleaner's are in the code repository
       only.
     - Every spawn names the agent as `msg:<name>` and gives it the project
       folder and the code repository as paths, in the prompt itself: the
       context a hook adds is a help, not a promise.
     - The run log's `task` line keeps the code commit. Resuming reads the log
       and the history of both repositories. A task with a code commit and no
       commit in the home gets that commit made, and the run goes on.
     - `leave-branches` commits the brief and its run log in the home and
       leaves the code branches. `fast-forward` merges in the code repository
       as today. Neither names the acceptance hook.
     - `brief-template.md` is named as `${CLAUDE_SKILL_DIR}/brief-template.md`
       and says `Run with /msg:autopilot docs/prompts/NN-slug.md`.
     - The five agent files say the same in their own words: where the task
       file is, which tree holds what, and that an agent commits nothing.
   - **Errors** — a commit in the home that fails stops the run, as a tool the
     work cannot go on without: later tasks build on that record.

8. **Describe installing the plugin and leaving the old copy** — module:
   Plugin. A documentation item: the README says how the plugin is switched on
   and how a repository with msg installed the old way is moved.
   - **Who and why** — the developer, with two repositories on the old copy
     that nothing can update.
   - **Behaviour** — the README gains, in this order:
     - **Install**: `make install-local` for the command line; then
       `claude plugin marketplace add <path of this checkout>` and
       `claude plugin install msg@msg-cli`, for the user. Because the
       marketplace is a local folder, the plugin loads in place: after a
       `git pull` and `make install-local`, a new session has the new version.
       It names `claude plugin validate plugin/` as the first thing to run, and
       `jq`, `git` and `node` as what must be on the `PATH`.
     - **Let sessions write in the homes**: add the homes folder to
       `permissions.additionalDirectories` in `~/.claude/settings.json`, once,
       with the lines to paste.
     - **What a session gets**: the context of item 3, the hooks of item 4, and
       that the plugin stays silent in a repository that is not registered,
       apart from its names being listed.
     - **The skills and agents**, with their new names.
     - **Moving a repository off the old copy**, as steps to run by hand:
       create or pick a home; `msg add-repo <path>`; copy `docs/` and the
       `areas` and `autopilot` blocks of the old `project.yml` into the project
       folder; `msg sync --check`; commit in the home; then remove from the
       repository `.claude/skills/msg-*`, `.claude/agents/msg-*`, the four
       files under `.claude/hooks/` and their entries in
       `.claude/settings.json`, `scripts/roadmap-sync.mjs`, the msg blocks of
       the `Makefile`, `CLAUDE.md` and `.gitignore`, `.agents/skills/`,
       `project.yml` and the moved docs. Where the old copy was never
       committed, deleting the files and restoring the edited ones is all.
   - **Errors** — none.

## Where things stand

Checked 2026-12-26:

- The branch is `msg-cli-v1`, level with `origin/msg-cli-v1`. Fifteen files
  under `.claude/skills/` (the three review skills) are modified and
  uncommitted. They are not this run's.
- This repository still runs on msg installed the old way: `.claude/`,
  `scripts/roadmap-sync.mjs`, the msg blocks of the `Makefile` and `CLAUDE.md`,
  `project.yml` at the root, `docs/`. **The run uses that copy**, with its old
  names (`/msg-pre-roadmap`, the agent `msg-implementer`, `make roadmap-sync`),
  to build the plugin. `plugin/` is what the run builds, never what it runs.
- `project.yml` → `autopilot` sets only `checks`: typecheck, format check,
  build, test. Ending and manual checks take their defaults. The next roadmap
  number is 10.
- `templates/` holds 19 skills, 5 agents, 4 hooks, the engine, 9 project
  templates and 7 seed rule docs, and no hook registration and no manifest.
  Four skills hold a literal `{{tier-models}}`; the agents use `access:` and
  `tier:`; `templates/project/claude-block.md` holds a literal `{{areas}}`.
  The code that rendered them was deleted in `efd6d9e`; the old tool lists are
  in `git show efd6d9e^:src/core/harness.ts`.
- `stack-review` and `address-review` call a `review.mjs` that exists only in
  `templates/skills/msg-code-review/`. The script finds its briefs beside
  itself.
- `src/core/templates.ts` finds `templates/` when the module loads, so that
  folder has to keep its name. Only the engine is bundled into `dist/cli.js`;
  `msg add-repo` reads `templates/project/` and `templates/docs/` from disk.
- `.prettierignore` says a test holds `.claude/` equal to the templates. No
  such test exists, and after this run the two differ on purpose.
- CI runs on pushes to `main` and on pull requests, not on `msg-cli-v1`. It
  runs `make roadmap-check`, which the old copy serves.
- `docs/naming.md`, the one rule doc, is an empty stub.
- `msg` is on the `PATH` of this machine through `npm link`. Claude Code here
  is `2.1.358`.
- Checked against the Claude Code documentation on 2026-12-26, and relied on
  above: a plugin's layout and manifest; names prefixed with the plugin's; a
  plugin from a local-folder marketplace loads in place; `hooks.json` needs a
  top-level `hooks` key; `${CLAUDE_PLUGIN_ROOT}` and `${CLAUDE_SKILL_DIR}`
  resolve in skill text and in hook commands and are **not** set in the Bash
  tool; `SessionStart` runs again after a compaction and a hook's added context
  is capped at 10,000 characters; `SubagentStart` can add context to a
  sub-agent; a plugin agent may set `tools` and `model`, and its `hooks` and
  `permissionMode` are ignored; a `SessionEnd` hook has 1.5 seconds by default
  and shows only stderr to the user; files under
  `permissions.additionalDirectories` follow the rules of the working folder.
- Not said by the documentation, and so left to a person: whether the context
  of `SessionStart` reaches a sub-agent; whether a sub-agent inherits
  `additionalDirectories`; whether a skill can be called without the plugin's
  name in front.

## Guardrails

Passed to every agent of the run word for word, never summarised.

- Write only inside this repository and the system temporary folder. Create or
  change nothing under `~/msg`, `~/.config`, `~/.ssh`, `~/.gitconfig` or any
  `~/.claude*` folder. This run builds a plugin and hooks that act on those
  places, and the user's real ones must not be the test bed.
- Never start Claude Code: no `claude` command of any kind, `claude -p`,
  `claude plugin install`, `claude plugin validate` and `--plugin-dir`
  included. It would use the account signed in on this machine, could cost
  money, and could switch a half-built plugin on in the user's real settings.
  Whether the plugin loads is a check for a person.
- Every test, and every command you run by hand, points the home folder
  (`HOME`), the homes folder (`MSG_HOMES`) and git's global settings
  (`GIT_CONFIG_GLOBAL`) at temporary locations, and sets
  `GIT_CONFIG_NOSYSTEM`, `NPM_CONFIG_UPDATE_NOTIFIER=false` and
  `NPM_CONFIG_OFFLINE=true`. No test reads the real SSH config or the real git
  identity: a test that passes only on this machine proves nothing.
- No network. No push, fetch or clone to a real address; a remote in a test is
  a bare repository in a temporary folder. Never call `gh` or Jira. A work
  identity is on this machine and must not be used by a run nobody watches.
- Read and write no other repository on this machine. What this brief takes
  from other projects is already written in it.
- Do not touch this repository's own installed msg copy: `.claude/`,
  `scripts/roadmap-sync.mjs`, the msg blocks of the `Makefile` and `CLAUDE.md`,
  `project.yml`, and `.github/workflows/ci.yml`. The run itself depends on
  them, and the uncommitted files under `.claude/` belong to someone else.
- This run's own planning documents stay in this repository's `docs/`, written
  with the installed skills and checked with `make roadmap-sync` and
  `make roadmap-check`. Never try the skills under `plugin/` on this run.
- `templates/` and `plugin/` are this run's to change. Move a file with
  `git mv`; never keep a second copy of a skill, an agent or a hook.
- Add no dependency, runtime or development, and publish nothing. The CLI
  ships as one bundle.

## Fixed answers

What the interview skills are answered with, in the user's place.

- **Research** — skip it. What the Claude Code documentation says is under
  "Where things stand".
- **Front-end reference** — none. Nothing here has a screen.
- **API contracts, sequence diagrams, wireframes** — none: no endpoint, no
  route, no screen.
- **Kind of record** — each scope entry is a roadmap item, not an exploration.
- **Modules** — as each scope entry names them: Planning commands and Code
  review exist; Plugin and Autopilot are new.
- **Kind of task** — a task that changes only skill, agent or README text is a
  documentation task, held to its criteria. A test of such a file checks its
  shape and the words a rule depends on, never one test for each sentence.
- **A question none of this answers** — take the smallest option that keeps
  every rule above and still meets the scope, and log it as a decision.

## Ending

`leave-branches`, on top of `msg-cli-v1`. Never `main`. Checks that need a
person go to the report. The first of them, whatever else the run finds: run
`claude plugin validate plugin/`, install the plugin as the README says, and
open one session in a registered repository and one in a repository that is
not.

## Nice to haves

What was set aside, least effort first. This run builds none of it. The ones
marked *suggested* were not raised in the interview.

1. **Instructions of the project's own** — a file in the project folder whose
   text is added to the session context, for rules a work repository must not
   hold. *Suggested.*
   - **Effort:** small — one more part in `msg context`, and its place in the
     10,000 characters.
   - **Value:** high — the user's own rules for a repository reach every
     session without a line in that repository.
2. **What is half done, at the start of a session** — `msg status` in the
   session context, so Claude knows too. *Suggested.*
   - **Effort:** small — a few lines in `msg context`.
   - **Value:** medium — a session picks up where the last one stopped.
3. **A target branch for each project** — a `target` key in `project.yml` that
   code review and autopilot read.
   - **Effort:** small — one key, read in two places.
   - **Value:** medium — no `--target` to remember on a working branch such as
     `msg-cli-v1`.
4. **A command that marks an item as merged** — `msg landed <NN>` writes the
   `**Merged:**` line, in place of the deleted retire hook.
   - **Effort:** small — one command over the engine's header writing.
   - **Value:** medium — one command for a date written by hand.
5. **The commit skill also commits the home** — `/msg:commit` lists what is
   uncommitted in the project folder and commits it there.
   - **Effort:** small — a second plan in one skill.
   - **Value:** medium — nothing is left uncommitted in a home after a manual
     edit.
6. **A check script for the plugin** — `npm run validate:plugin` runs
   `claude plugin validate plugin/ --strict`. *Suggested.*
   - **Effort:** small — one script; it needs Claude Code, so it stays out of
     `npm test`.
   - **Value:** medium — a broken manifest is found before a session is.
7. **The project folder as a variable** — the session-start hook exports
   `MSG_PROJECT` for Bash calls. *Suggested.*
   - **Effort:** small — two lines in one hook.
   - **Value:** low — skills already have the path in their context.
8. **Installing from GitHub** — the README says how someone else adds the
   repository as a marketplace, pinned to a branch.
   - **Effort:** small — documentation, and a first install tried from a
     clone.
   - **Value:** low — nobody else uses it yet.
9. **A hook that allows writes in the project folder** — in place of the line
   in the user's settings.
   - **Effort:** medium — a `PreToolUse` hook, and proof that an allow from it
     holds outside the working folder, which the documentation does not give.
   - **Value:** medium — nothing to set up by hand.
10. **A command that moves a repository into a home** — `msg import <path>`
    copies the old `project.yml` and `docs/` into the project folder and lists
    what to delete.
    - **Effort:** medium — a command with its refusals and tests.
    - **Value:** medium — used once for each repository on the old copy; two
      exist.
11. **A launcher** — `msg claude` starts Claude Code with the plugin only where
    the repository is registered.
    - **Effort:** medium — a command that builds a settings file outside the
      repository and passes it on.
    - **Value:** medium — no msg names in the context of other sessions.
12. **A skill that sets a project up** — what `msg-setup` was, for homes: it
    walks through `msg init` and `msg add-repo`.
    - **Effort:** medium — a new skill.
    - **Value:** medium — the README says the same.
13. **Decision records, one glossary, a scratch folder** — the structure ideas
    seen in another project: a numbered record for each decision, one file of
    terms with the words to avoid, and working notes kept out of the product.
    - **Effort:** medium — three conventions, their first content, and the
      skills that should read them.
    - **Value:** medium — decisions stop living only in run logs.
14. **Evals that prove each skill works in a home** — a smoke case for each
    skill, on top of the evals of the next brief.
    - **Effort:** medium — a fixture home and one case for each skill.
    - **Value:** medium — says the plugin works, little about quality.
15. **The plugin ships the CLI** — the built bundle under the plugin's `bin/`.
    - **Effort:** medium — a built file in git and a test that it matches.
    - **Value:** low — one install step fewer.
16. **A command that sets up the user's settings** — in place of the line
    pasted by hand.
    - **Effort:** medium — a command that edits `~/.claude/settings.json`.
    - **Value:** low — the line is pasted once.
17. **Evals that measure quality** — judged suites with repeated trials and a
    with-and-without comparison.
    - **Effort:** large — many cases and real model spend.
    - **Value:** medium — says whether a skill or a rule earns its cost.
18. **A public version 1** — a release on npm, versions, and a way up from
    `0.2.0`.
    - **Effort:** large — release work and documentation for strangers.
    - **Value:** medium — nobody is waiting for it.

## Not in this run

- **Evals.** They are the next brief, 44, written once this run has ended.
  See "Decided for the evals brief".
- Switching the plugin on, on this machine: installing it, the line in
  `~/.claude/settings.json`. The user does that from the README.
- Moving the docs of this and other repositories into a home, removing their
  old copy, and dropping `make roadmap-check` from this repository's CI. The
  user does that from the README, after the run, because the run depends on
  the old copy.
- A replacement for `add-area`; rule docs written by a model from the code.
- A signal that a task landed in a repository whose merges happen on GitHub.
- Codex. The Codex handling the hooks already hold is left as it is and not
  extended.
- The Jira tracker, branch patterns and ticket keys, HTTPS remotes.
- Merging `msg-cli-v1` into `main`.

## Decided for the evals brief

Recorded on 2026-12-26 so that brief 44 starts from it. None of it is built
here.

- **Their first job** is to catch a skill or an agent getting worse after an
  edit. Proving the plugin works in a home and measuring quality come later
  (nice-to-haves 14 and 17).
- **Who runs them and when** — the user, by hand, from their own command,
  after changing a skill or an agent. Never as part of `npm test`, the
  autopilot checks or CI: they call a model, cost money and need the network.
- **The runner** — try Claude Code's own `claude plugin eval` first (a case is
  a prompt with graders; it repeats runs, caps the cost and writes a JSON
  report). Write a runner only for what it cannot do. Its documentation does
  not say how it answers a skill that asks the user a question; the Agent SDK
  can, through its `canUseTool` callback.
- **Dependencies** — an eval dependency is a development dependency. The CLI
  still ships as one bundle.
- **Ideas to take**, in msg's own code and words: suites kept beside what they
  test, under their own file suffix and command; small fake repositories
  copied to a temporary folder for each case; plain checks first (a file
  exists, a heading is there, a planted defect is reported), a model judge
  only to classify while code decides; a clean case beside each planted
  defect; a second model session that plays the person from a hidden brief,
  within a round budget; the raw output of a run kept, so it can be scored
  again after a grader is fixed; the graders themselves covered by free tests.
- **What an eval loads** — the plugin from `plugin/`, with a home and a
  registered repository in a temporary folder.
- **Left to brief 44** — which skills and agents get the first suites, the
  cost cap of a run, and whether a judge needs its own check first.

## Run log

Started 2026-12-26 on `msg-cli-v1`.

- uncommitted · 15 files under `.claude/skills/` (msg-address-review, msg-code-review, msg-stack-review) were modified before the run; someone else's, never staged
- decision · 10 pre-roadmap · module → "Planning commands" (brief)
- decision · 10 pre-roadmap · research skipped (brief, Fixed answers)
- decision · 10 pre-roadmap · the README and usage text get no row: this item changes no command a user types (simplest)
- decision · 10 plan-item · outcome → roadmap item, estimate 2, depends on nothing (brief)
- decision · 10 plan-item · the engine rewrites an existing no-breakdown line, and the seeded `templates/project/tasks-README.md` holds the engine's exact line: the brief says an old line is stale once, and today the engine never rewrites one (simplest way to make the brief true)
- decision · 10 plan-item · the exported reader is a function `checkboxState(line)`, not the pattern itself (simplest)
- decision · 10 plan-item · branch type `fix`: the item corrects messages and removes a copy, and adds no feature (simplest)
- decision · 10 breakdown · slice list approved unattended — wave 1: 01 engine messages and the no-breakdown line (back-end, standard, deps —); wave 2: 02 share the engine's checkbox reading (back-end, light, deps 01, same engine file)
- decision · 10 breakdown review · 8 gaps applied to task 01 (comments the change makes false, the trailing newline of the no-breakdown line, the nine fixtures); task 02 unchanged
- task · 10/01 · standard · standard · 238e6aa
- task · 10/02 · light · light · 4c37278
- clean-up · 10 · nothing to remove
- kept · 10/01 · test/unit/engine-pure.test.ts `noBreakdownLine` test — it overlaps the tasksReadme test, but it is the direct test of the ticked criterion on the exact line and its newline
- kept · 10/01 · test/unit/engine-pure.test.ts `tasksReadme with no open breakdown` test — the only test that a line in older words is rewritten; its second assertion backs "returned unchanged"
- kept · 10/01 · test/unit/engine-pure.test.ts `not.toContain('msg migrate-roadmap')` — it checks that a name is absent, but in the engine's output, and the ticked criterion asks for exactly that
- kept · 10/01 · test/integration/sync.test.ts "passes --check on a project add-repo just created" — not a repeat of the test above it, which runs `msg sync` first; only this one proves the seeded index is not stale
- kept · 10/01 · test/integration/sync.test.ts stale-message and missing-folder strings — pinned strings the task names, each backing a criterion
- kept · 10/01 · test/fixtures/projects/*/docs/tasks/README.md (9) and test/fixtures/golden/* (20) — only the strings the task changes differ
- kept · 10/01 · templates/project/tasks-README.md no-breakdown line — the task asks for the engine's exact line
- kept · 10/01 · templates/scripts/roadmap-sync.mjs reworded comments — each old text was false, and the task names each one
- kept · 10/01 · templates/scripts/roadmap-sync.mjs self-execute comment, "the golden tests still run it as a script" — a bullet asks for it
- kept · 10/02 · templates/scripts/roadmap-sync.mjs JSDoc on `checkboxState` — it gives the meaning of the three return values, which the signature does not
- kept · 10/02 · test/unit/engine-pure.test.ts `checkboxState` test — each assertion is a case the criterion lists
- kept · 10/02 · src/commands/status.ts — only the import, the use of it, and the deleted copy; nothing extra
- note · 10/01 · templates/scripts/roadmap-sync.mjs opening comment does not say the engine is bundled into the msg command, which the item's Technical Details asks for; no criterion checks it (found by the clean-up, which may only remove)
- note · 10 · docs/tasks/10-make-the-engine-name-the-cli/test-script.md holds section 02 above Teardown and section 01 below it; left, because ticked sections are never reordered
- decision · 11 pre-roadmap · module → "Plugin", new (brief); research skipped (brief)
- decision · 11 plan-item · outcome → roadmap item, estimate 8, depends on 10 (brief; the items stack)
- decision · 11 plan-item · the placeholder test looks for `{{word}}`, not `{{` alone: `review.mjs` writes object types in type comments as `{{ path: string }}` (repository)
- decision · 11 plan-item · `judge-brief.md` moves beside `review.mjs` with `stack-brief.md`: the script reads every brief from its own folder (repository)
- decision · 11 plan-item · the README takes the new names in this item and drops the `$msg-…` Codex forms: nothing delivers the skills to Codex any more (simplest that keeps "the README describes each thing in the item that builds it")
- decision · 11 plan-item · what a skill instructs is not changed in this item (`make roadmap-sync`, `project.yml` at the root stay), only names, paths and frontmatter; items 14 to 16 rewrite the instructions (brief)
- decision · 11 plan-item · `review.mjs` still reads the cleaner's rules through `.claude`/`.codex` joined in code; left to item 15, as the brief's scope entry 6 says
- decision · 11 breakdown · slice list approved unattended — wave 1: 01 move the files into plugin/ and write the manifests (standard, deps —); wave 2: 02 write out the frontmatter and the tier table (standard, deps 01); wave 3: 03 new names and plugin paths in every file (heavy, deps 02); wave 4: 04 the README (light, documentation, deps 03)
- decision · 11 breakdown review · 16 gaps applied across the four tasks (tests that pin `0.3.0` and old names, `judge-brief.md`'s new path, the `msg-cleaner.${extension}` string left to item 15); task 04 lost its documentation kind because `test/unit/docs.test.ts` reads the README
- decision · 11 breakdown · the hidden markers of posted review comments (`<!-- msg-code-review -->`, `<!-- msg-stack-review -->`, `<!-- msg-address-review <key> -->`) keep their old text and are left out of the old-name test: renamed, the script would no longer recognise comments already on a pull request and would post findings twice (overrules the reviewer, which renamed them; simplest that breaks nothing already posted)
- note · 11 · `templates/project/prompts-README.md` and `templates/project/requirements.md`, which `msg add-repo` writes, still name `msg-write-prompt`, `msg-pre-roadmap` and `msg-roadmap-plan-item`; comments in `src/core/tiers.ts`, `src/core/autopilot.ts` and `src/commands/check.ts` name old skills too. No scope entry covers them
- note · 11 · `roadmap-plan-item` says the agents folder holds "only the four role agents"; there are five. Already wrong before this run, and item 11 changes no meaning
- task · 11/01 · standard · standard · 514a14d
- task · 11/02 · standard · standard · 71bd3f0
- note · 11/02 · plugin/skills/autopilot/SKILL.md says each tier's model comes from `project.yml`, which may hold a full model id, while the sentence under the new table says a spawn takes an alias only (reported by the implementer; the surrounding prose was not this task's to change)
- task · 11/03 · heavy · heavy · 3b53f3f
- person · 11/03 · in a session with the plugin loaded, check that `${CLAUDE_SKILL_DIR}` and `${CLAUDE_PLUGIN_ROOT}` resolve in skill text, and that `/msg:<name>` and `msg:<name>` start the right skill and agent
- task · 11/04 · light · light · 317c652
- note · 11/04 · README.md, "Unattended runs": "The four role agents it spawns are installed beside the skills" is no longer exact, since the plugin ships the agents; left for item 17, which writes the install part
- clean-up · 11 · removed 1, kept 12 · 091eb12
- removed · 11/01 · test/integration/init.test.ts:24, the `readProjectTemplate` import: nothing uses it since task 01 deleted the `Makefile.block` test
- kept · 11/01 · test/unit/plugin-shape.test.ts, the manifest and folder-list tests: each is the only test behind its unit criterion
- kept · 11/02 · test/unit/plugin-shape.test.ts, the "no colon" and "tools and a model" assertions: they overlap with the exact-name and exact-tools checks, but a unit criterion names each one
- kept · 11/02 · the tier table and `model` sentence, repeated in the SKILL.md of autopilot, code-review, stack-review and address-review: a Technical details bullet asks for the same text in all four
- kept · 11/03 · test/unit/plugin-shape.test.ts, the comment in the old-name test: it says why the markers and `msg-cleaner.${extension}` are left out of the search
- kept · 11/03 · test/unit/plugin-shape.test.ts, `expect(named).not.toEqual([])`: without it the path test would pass if its pattern matched nothing
- kept · 11/03 · plugin/skills/code-review/review.mjs, the `msg-cleaner.${extension}` string and the `<!-- msg-` markers: the task file says they stay
- kept · 11/01 · test/integration/pack.test.ts, "ships nothing from the old folders": it is the only test behind that part of the tarball criterion
- kept · 11/01 · .prettierignore, the new and corrected comments: the task asks for the `plugin/` entry and the two corrections, and the new comment says why the folder is skipped
- kept · 11/01 · src/core/templates.ts, the `ROOT` and `PLUGIN` constants: both are used, and three folder paths have to point into `plugin/`
- kept · 11/04 · README.md, the `plugin/` and `templates/` sentences in both the opening and "Development": a criterion asks for them in both places
- kept · 11/03 · test/unit/review-script.test.ts and skills.test.ts, the renamed `describe` labels: the old labels held skill names that no longer exist
- decision · 12 pre-roadmap · module → "Plugin" (brief), need UN.2; research skipped (brief)
- decision · 12 plan-item · outcome → roadmap item, estimate 8, depends on 11 (brief; the items stack)
- decision · 12 plan-item · the code repository line, when `msg context` runs from inside the project folder, is the path recorded in the home's `.msg-local.json`, or a line that says none is recorded on this machine (simplest; the brief does not say)
- decision · 12 plan-item · the two refusals a hook stays silent on are told apart by a kind on `Refusal`, not by matching the message's words (simplest that does not break when a message is reworded)
- decision · 12 plan-item · `--hook` ignores `--short`, and an unknown event exits `2` although a valid one always exits `0` (brief, Errors)
- decision · 12 plan-item · the README part of this item names the command and the two hooks only; item 17 writes "What a session gets" (brief)
- decision · 12 breakdown · slice list approved unattended — wave 1: 01 msg context prints the project's paths and commands (standard, deps —); wave 2: 02 the planning rules end the context (standard, deps 01); wave 3: 03 msg context --hook (standard, deps 02); wave 4: 04 the two hooks and hooks.json (standard, deps 03)
- decision · 12 breakdown review · 13 gaps applied (`withProject` passes the refusal's kind on; `additionalContext` is the output without its final line break; a test `PATH` links only the programs its case needs; "no `make roadmap-`" in place of "no `make `"; the README and usage text say what `--short` leaves out)
- note · 12/02 · the "Unattended runs" part of the old `claude-block.md` is not among the rules the item lists, so it and its test in `test/unit/docs.test.ts` go
- person · 12 · in a session with the plugin loaded, in a registered repository, check that the SessionStart text arrives, and arrives again after a compaction
- person · 12 · check that a sub-agent receives the SubagentStart short form, and whether the SessionStart text reaches it as well
- person · 12 · check that a session in an unregistered repository shows no text and no error
- task · 12/01 · standard · standard, standard · c1ed5c4
- extra · 12/02 · test/unit/description.test.ts:107-108 asserts `/msg:pre-roadmap` and `/msg:roadmap-plan-item` are present, which test/unit/docs.test.ts:130 already proves; only the order check there is new
- task · 12/02 · standard · standard · 56fe2f4
- task · 12/03 · standard · standard · 47e3f97
- decision · 12/03 · `msg context --hook` also catches an error that is no refusal and hands it on as `error: <message>`, exit `0`, with one test for it: the task's Context says the command ends successfully whatever happens (implementer; the verifier accepted it as in scope)
- task · 12/04 · standard · standard · 0222c7e
- person · 12/04 · start Claude Code with the plugin and confirm it loads `plugin/hooks/hooks.json`
- note · 12/04 · with `msg` missing from the `PATH`, the session-start line about `make install-local` appears in every session on the machine, registered repository or not: the script cannot ask without `msg` (as the brief asks)
- clean-up · 12 · removed 1, kept 9 · 33b1e9b
- removed · 12/02 · test/unit/description.test.ts:108-109, the `toContain('/msg:pre-roadmap')` and `toContain('/msg:roadmap-plan-item')` assertions — test/unit/docs.test.ts ("names the commands, skills and marker lines…") proves both are present and backs the (unit) criterion; the order check stays
- kept · 12/02 · test/unit/description.test.ts, rest of "the planning rules and the requirements step" — the order check and the `docs/requirements.md` check are proved nowhere else; the task moves these older tests to the new file and deletes only those whose subject is gone
- kept · 12/02 · test/unit/docs.test.ts, planning-rules test — it is the only test behind the (unit) criterion on the words the rules must and must not hold
- kept · 12/02 · test/integration/context.test.ts, `toContain(template)` in the 10,000-character test — it shows that the measured text includes the rules
- kept · 12/03 · test/integration/context.test.ts, "hands on an error that is not a refusal" — no criterion names it, but it is the only test of the `catch` in `hookContext`, and the item says a valid event always exits 0
- kept · 12/04 · test/integration/session-hooks.test.ts, silent-in-an-unregistered-repository and hand-on tests — they overlap the `--hook` tests, but each backs its own criterion on the scripts
- kept · 12/04 · README.md "The session context" — it partly repeats the `msg context` paragraph under "Commands", but the task asks for both and a (read) criterion names it
- kept · 12/01 · src/commands/context.ts comment in `codeRepository` — it says why the working folder is not used inside a home
- kept · 12/03 · src/commands/context.ts `hookContext` comment and src/core/git.ts `Refusal` comment — they say why the hook must not fail and what the kind means
- kept · 12/04 · plugin/hooks/session-start.sh and subagent-start.sh header comments — they say why the scripts always exit 0
- decision · 13 pre-roadmap · module → "Plugin" (brief), need UN.3; research skipped (brief)
- decision · 13 plan-item · outcome → roadmap item, estimate 8, depends on 12 (brief; the items stack)
- decision · 13 plan-item · the guard remembers, in `/tmp/claude-branch-guard/<session>.repo`, the root of the code repository as `git rev-parse --show-toplevel` prints it for the session's `cwd`; the file is empty, and the guard does nothing, where `msg where` refuses or the session started inside the home (simplest that keeps "asks once, remembers beside its other flags")
- decision · 13 plan-item · roots are compared as text, so a linked worktree other than the one the session started in is outside the code repository: a file there is not code and a branch created there unlocks nothing. Looser, never a wrong refusal (simplest)
- decision · 13 plan-item · `git -C <dir> checkout -b` and `git -C <dir> switch -c` are recognised as branch-creating, which today's pattern does not match, so that `-C` naming the code repository unlocks and one naming another repository does not (brief). A `cd` inside the command is not followed (simplest)
- decision · 13 plan-item · with no `session_id` in the JSON both guard scripts do nothing; today the first one would refuse with nowhere to remember an answer (simplest)
- decision · 13 plan-item · `msg status --quiet` prints nothing and exits `0` for every refusal of finding the project, a repository registered in two homes included; `--quiet` with `--all` is a wrong argument, exit `2` (brief: "always exits 0"; the pair is not in scope)
- decision · 13 plan-item · `<project>` in `msg: half done in <project>` is the last part of the folder `msg where` prints (repository: a project folder is named after its project)
- decision · 13 plan-item · text in `plugin/skills/roadmap-task-breakdown`, `plugin/skills/roadmap-sync`, `plugin/skills/autopilot` and the README's autopilot part that still names the two removed hooks stays until items 14 and 16 rewrite those skills (brief, entries 5 and 7)
- decision · 13 breakdown · slice list approved unattended — wave 1: 01 msg status --quiet prints only what is half done (standard, deps —), 03 remove the acceptance gate and the retire hook (light, deps —); wave 2: 02 a hook says what is half done when a session ends (standard, deps 01); wave 3: 04 the branch guard acts only on the code repository of a project (heavy, deps 02, 03). Built one at a time in the order 01, 02, 03, 04
- decision · 13 breakdown · the guard is one task, not one for each script: both scripts need the remembered answer of `msg where`, and its lines exist once, in a file both use (guardrail: no second copy)
- decision · 13 breakdown review · 12 gaps applied (01: every refusal of finding the project, two homes and a `--root` that does not exist included; 02: `msg` failing passes none of its stderr on, and the missing-`git` case; 02 and 04 cite the item's references on `${CLAUDE_PLUGIN_ROOT}` and the top-level `hooks` key; 04: the two limits of the item's Blockers stated, only the `-C` of the command that creates the branch counts and `<dir>` may be quoted, the guard cases of address-review.test.ts run on a temporary environment, criteria for the kept Codex patch reading, the kept pull-request branch and a payload with no `session_id`)
- note · 13/04 · `git -C "$VAR" checkout -b` names a folder the script cannot expand, so the edit stays refused; the item does not say whether such a line should lift the refusal (breakdown reviewer)
- note · 13/04 · the guard's answer comes from the `cwd` of its first run, not from the session's start: if the first Bash command already moved into the home, the guard is off for the whole session (breakdown reviewer; the item settles it this way)
- note · 13/04 · `git rev-parse --show-toplevel` resolves symlinks and `msg where` may not: through a symlinked repository path the guard may not act, and through a symlinked homes folder the "started inside the home" test may miss (breakdown reviewer)
- person · 13/02 · end a real Claude Code session with a half-accepted task and see that the notice appears
- person · 13/04 · check in a real session that the `cwd` sent to the `PostToolUse` hook is the folder the Bash command ran in
- person · 13/04 · check in a real session that an edit under `src/` is refused, and let through after a branch is created
- task · 13/01 · standard · standard · 5efa19d
- task · 13/02 · standard · standard · c38b5a4
- note · 13/02 · given input that is not JSON, `session-end.sh` lets `jq`'s own parse error reach stderr; it still exits `0` (verifier; no criterion covers it, and the two start hooks do the same)
- task · 13/03 · light · light · a627664
- task · 13/04 · heavy · heavy · 10af60d
- decision · 13/04 · a file counts as inside the code repository when git, asked from the file's nearest existing folder, reports the remembered root; the item planned a comparison of paths as text. A file in a worktree, submodule or other repository nested inside the registered one is therefore not code, where a text match would have refused it with no way to lift the refusal from there (implementer; the verifier accepted it)
- decision · 13/04 · the lines that ask `msg where` and remember the answer are `plugin/hooks/branch-guard-common.sh`, sourced by both guard scripts and not executable; every branch-creating git command of a line is checked with its own `-C`, and a leading `~/` in `<dir>` is expanded; the refusal also names the repository's path (implementer)
- decision · 13/04 · `BRANCH_GUARD_PRE_SRC` is removed from `src/core/templates.ts`: the rewritten tests find the scripts by path and nothing else used it (implementer)
- clean-up · 13 · nothing to remove
- kept · 13/03 · test/integration/pack.test.ts, the two `not.toContain` lines — they test that names are gone, but criterion 3 of task 03 asks for them
- kept · 13/04 · test/integration/hooks.test.ts, the `README.md` and `CHANGELOG.md` rows of "lets %s through" — they overlap each other and the nested-repository test, but are carried over from the tests before this item
- kept · 13/04 · test/integration/hooks.test.ts, the "named another repository" row — the row beside it also uses `git -C <other>`, but the criterion names both cases
- kept · 13/04 · test/integration/hooks.test.ts, the "named another by a relative path" row — it is the only test using a quoted, relative `-C` folder, which a Technical details bullet asks for
- kept · 13/02 · test/integration/session-hooks.test.ts, the "no-git" and "failing-msg" cases — both end with nothing printed, but the criterion names each one
- kept · 13/04 · test/integration/address-review.test.ts, the setup of a registered repository and built PATH — it resembles the setup in hooks.test.ts, but the task asks for it, and sharing it would mean adding code
- kept · 13/04 · plugin/hooks/branch-guard-pre.sh, `basename -- "$path"` instead of the old `"$file"` — the old text would do for ordinary paths, but can differ for a path ending in a slash, so I left the running code alone
- kept · 13/04 · plugin/hooks/branch-guard-common.sh, branch-guard-pre.sh and branch-guard-post.sh, comments — they say why (symbolic links, folders that do not exist yet, nested repositories, never breaking a session) and cite no task or item; the header edits are asked for by the task
- kept · 13/02 · plugin/hooks/session-end.sh, both comments — they say why it exits quietly and why it writes to stderr
- kept · 13/01 · src/commands/status.ts, comment "A refusal is the only result with another code" — it says why the exit code is enough to test
- kept · 13/03, 13/04 · src/core/templates.ts, removal of the three script constants — task 03 names two; the third, `BRANCH_GUARD_PRE_SRC`, has no user left after task 04 rewrote the tests
- kept · 13/01, 13/02, 13/04 · README.md, the `--quiet` text and the parts "The branch guard" and "The end of a session" — each is asked for by a `(read)` criterion
- kept · 13/01 · src/usage.ts, the `--quiet` text — asked for by a `(read)` criterion
- kept · 13/02, 13/04 · test/unit/plugin-shape.test.ts, the changed test title — the old one said "the two hooks", which is no longer true
- decision · 14 pre-roadmap · module → "Plugin" (brief), need UN.4; research skipped (brief)
- decision · 14 plan-item · outcome → roadmap item, estimate 8, depends on 13 (brief; the items stack)
- decision · 14 plan-item · the item covers fourteen skills: the nine planning skills and `write-prompt`, `write-prompt-slides`, `brainstorm`, `grill-me`, `commit`. `code-review`, `stack-review`, `address-review`, `autopilot` and the agents keep their old words until items 15 and 16 (brief)
- decision · 14 plan-item · `write-prompt` and `write-prompt-slides` also commit the prompt file in the home, by the same rule as the planning skills: a prompt file is a document in the project folder, and the brief says a skill that wrote planning documents commits them
- decision · 14 plan-item · a skill that another skill invoked commits its own paths, so `roadmap-plan-item` and its three artifact skills make up to four commits (simplest that keeps "only the paths it wrote")
- decision · 14 plan-item · a project folder with no `project.yml` means stop and say so; no command is named for it, because none repairs it (simplest)
- decision · 14 plan-item · "`msg init` as an installer" is held as: none of the fourteen skills names `msg init` at all, since none has a reason to name the command that creates a home (simplest for the test)
- decision · 14 plan-item · the test of the skills holds words, never sentences: `msg where`, `Project folder`, the heading "Commit what you wrote", `never push`, the absence of each gone command, and one or two words for each skill-by-skill change (brief, Fixed answers)
- decision · 14 breakdown · slice list approved unattended — five documentation tasks, each standard, each depending on the one before it because all extend one test block: 01 pre-roadmap and roadmap-plan-item; 02 roadmap-task-breakdown and roadmap-task-review; 03 roadmap-sync and docs-adapt; 04 api-contracts, sequence-diagrams and wireframes; 05 write-prompt, write-prompt-slides, brainstorm, grill-me, commit and the README paragraph
- decision · 14 breakdown · each task has one `(unit)` criterion beside its `(read)` ones, for the words a rule depends on: the brief's Fixed answers allow that test for a documentation task, where the breakdown skill alone would allow none
- decision · 14 breakdown review · 21 gaps applied (all: the commit part holds the literal words "never push", and the tasks say the skills are written as if writing in the home is allowed; 01: tier → heavy, `roadmap-plan-item` tells the artifact skills when the run is unattended, an exploration, a ditched record and a revived ditched doc are committed by the same rules, `pre-roadmap`'s "an install that predates" wording goes; 02 to 04: an invoked skill commits its own paths; 03: `roadmap-sync` names `msg sync` where it said "the script" and the folder deletion is part of the home commit, `docs-adapt`'s description names no `init`; 04: every place of the `api-contracts` fallback, one search in each repository, `wireframes` split from `sequence-diagrams`; 05: "don't paste the contents into chat" holds only when a file was written; criteria corrected to match)
- decision · 14 breakdown review · two of the reviewer's open questions answered: `roadmap-plan-item`'s table says `test-script.md` is in `docs/tasks/<item>/` (it said the item's folder, against the breakdown skill), and `roadmap-sync` keeps one sentence of the dropped passage, that `msg sync --check` also fails on a `project.yml` path pointing at nothing (repository: both are true today)
- note · 14/05 · running a prompt later updates its Status and Rating lines in the home, and nothing says who commits that change (breakdown reviewer; the brief does not decide it)
- person · 14 · check in a real session with the plugin loaded whether a skill can write in the home without asking
- note · 14/01 · plugin/skills/roadmap-plan-item/SKILL.md, "Write a path to code" passage: "the two no longer share a folder" does not say which two; it means the planning documents and the code
- task · 14/01 · heavy · heavy · a537cf8
- decision · 14/01 · the "Commit what you wrote" part gives two git commands that name the paths in both `add` and `commit`, so a file someone else had already staged in the home is not taken along; `pre-roadmap` names the requirements file only, since it never runs `msg sync` (implementer)
- person · 14/01 · run `/msg:pre-roadmap` and `/msg:roadmap-plan-item` in a real session and see that they find the project folder and commit in the home
- task · 14/02 · standard · standard · 4cebf8d
- note · 14/03 · "Commit what you wrote" in roadmap-sync gives `git add -- <paths>` with the deleted task folder among the paths; git refuses that path when the folder was never committed in the home, a rare case
- task · 14/03 · standard · standard · 9595340
- note · 14/04 · sequence-diagrams and wireframes "Locate context" still say to name "the msg-cli planning workspace" as missing when there is no project.yml; the project folder exists in that case and only its project.yml is missing
- note · 14/04 · api-contracts "Find it", precedence 2, still calls another item's contract "this repo's house style"; those contracts are now in the project folder, not the repository
- task · 14/04 · standard · standard · b4e2f95
- task · 14/05 · standard · standard · daa33c3
- note · 14/05 · plugin/skills/write-prompt/SKILL.md and plugin/skills/write-prompt-slides/SKILL.md, "Executing a written prompt" has a later session update `Status` and `Rating` in the prompt file, now in the home; neither skill says who commits that later edit, and no criterion asks for it
- decision · 14 clean-up · the clean-up shortened one test title to match the assertion it removed; counted as text cut shorter, not as an addition (simplest)
- clean-up · 14 · removed 2, kept 13 · 48f311b
- removed · 14/03 · test/unit/skills.test.ts, test "docs-adapt starts from what msg add-repo leaves" — it only checks for text in a document, and neither the item's "Tests" list nor any `(unit)` criterion asks for it; the behaviour is a `(read)` criterion of 14/03
- removed · 14/03 · test/unit/skills.test.ts, the `msg sync --check` assertion in the roadmap-sync test — same reason: the `(unit)` criterion asks only that the two hook names are absent; the test title was cut to "roadmap-sync names no hook" to match
- kept · 14/01-05 · test/unit/skills.test.ts, the rest of the block "the skills in a home" — every remaining check is named in a `(unit)` criterion and is the only automated test behind it
- kept · 14/01-05 · plugin/skills/*/SKILL.md, "Find the project folder first" and "Commit what you wrote" — the bullets ask for both, and each skill file is read alone
- kept · 14/01 · plugin/skills/roadmap-plan-item/SKILL.md, "from the code repository's root" said at the top, in the Pattern rule and in Blockers — the item's Technical Details name each of those places
- kept · 14/01 · plugin/skills/roadmap-plan-item/SKILL.md, the artifact skills committing their own paths, said in "Artifact generation" and at the end — the first covers telling them the run is unattended, the second covers committing the README and tables last; the bullet asks for both
- kept · 14/01 · plugin/skills/roadmap-plan-item/SKILL.md, reworded `test-script.md` row and paragraph — the bullet asks for the new location, and the old text placed the file in the item's folder
- kept · 14/01, 14/02 · plugin/skills/{pre-roadmap,roadmap-plan-item,roadmap-task-breakdown,roadmap-task-review}/SKILL.md, the short "Commit" steps in the flows — they say when the commit happens in the numbered flow
- kept · 14/03 · plugin/skills/roadmap-sync/SKILL.md, "the script" changed to `msg sync` throughout — the bullet asks for it
- kept · 14/03 · plugin/skills/docs-adapt/SKILL.md, reworded opening, "code repository" and "Add an area" — the bullet and a `(read)` criterion ask for them
- kept · 14/04 · plugin/skills/{api-contracts,sequence-diagrams,wireframes}/SKILL.md, "any table `msg sync` rewrote" and the closing "Commit here also when `/msg:roadmap-plan-item` invoked this skill" — the commit bullet asks for both
- kept · 14/04 · plugin/skills/api-contracts/SKILL.md, the second `find` — the bullet asks for one search in each place, and a ticked test-script step runs both
- kept · 14/05 · plugin/skills/{write-prompt,write-prompt-slides}/SKILL.md, "When a file was written, don't also paste" — the bullet asks for that condition
- kept · 14/05 · plugin/skills/commit/SKILL.md, the two sentences on the code repository — a criterion asks for them
- kept · 14/05 · README.md, the paragraph in "The workflow" — a criterion asks for it
- decision · 15 pre-roadmap · module → "Code review", user need UN.3 with FR.3.1 to FR.3.8; research skipped (brief)
- decision · 15 pre-roadmap · with a project folder, `project.yml` is read only from there; the script stops looking for it in the code repository and in the copy of the code, so a repository still on the old copy is reviewed with no manifest until it is registered (simplest: one place for the manifest; the brief says a review with no project goes on "with no manifest")
- decision · 15 pre-roadmap · `stack-review` and `address-review` gain no `--target`: the script takes the base of a pull request from GitHub and has the option only for a branch or the working tree, so only `code-review` says when to pass it (repository)
- decision · 15 plan-item · outcome → roadmap item 15, depends on 14, estimate 5; no front-end reference, no contract, no sequence diagram, no wireframe (brief)
- decision · 15 plan-item · the item's number is read from the branch names only; the changed files are no longer searched for a planning path, since a change in a code repository holds none (simplest)
- decision · 15 plan-item · the report line is `**No msg project was found:** <reason>. The review used no project rules.`, where the reason is that `msg` is not on the `PATH` or the first line of msg's refusal; the context file the agents read gains nothing (simplest: the brief asks for the report only)
- decision · 15 plan-item · the plugin's `agents/cleaner.md` is copied to `rules/plugin/agents/cleaner.md` of the run folder; the Codex copy `.codex/agents/msg-cleaner.toml` is no longer read (brief)
- decision · 15 breakdown · slice list approved in the user's place: 01 read the manifest and the planning files from the project folder (heavy, deps —) · 02 say in the report that no msg project was found (standard, deps 01) · 03 read the cleaner's rules from the plugin (standard, deps 02) · 04 the review skills and the README say where the rules are read (standard, documentation, deps 03); every task runs alone, 01 to 03 share `review.mjs` and its test file (simplest)
- person · 15 · run `/msg:code-review` in a registered repository and read that the report names rules from the project folder; run it in one that is not registered and read the line "No msg project was found"
- decision · 15 review · the breakdown review applied 13 gaps: the guardrails for tests in 01; `test/integration/stack-review.test.ts` also runs `prepare` and is held off the machine's `msg`; the case that read the item number from a changed task file is dropped; the two-homes set-up is written by hand because `msg add-repo` refuses a second home; criteria added for the contributing guide, a secret-looking path, a missing `cleaner.md` and the tests' `PATH` (review)
- decision · 15 review · task 03 also corrects the sentence of `reviewer-brief.md` that calls the cleaner's file the project's, since the task makes it false (simplest)
- note · 15/01 · the task has 10 criteria, the cap: a further one means splitting it
- decision · 15/01 · when `msg` cannot be started for any reason the reason is "`msg` is not on the `PATH`"; when it fails and prints nothing the reason is "`msg where` failed: exit N", because an empty reason means a project was found (implementer)
- decision · 15/01 · an area whose doc is empty or a folder is skipped: copying it would have crashed `prepare` (implementer)
- decision · 15/01 · the review tests share a new helper, `test/tools/review-env.ts`, that gives them a `PATH` of one temporary folder and temporary `HOME`, `MSG_HOMES`, `GIT_CONFIG_GLOBAL` and `XDG_CONFIG_HOME` (implementer)
- note · 15/01 · the implementer ran a few `npx prettier` calls with the real `HOME` before it set the temporary environment; they changed only this repository's test files, and npm may have written a log under `~/.npm`
- task · 15/01 · heavy · heavy · c8cee3b
- task · 15/02 · standard · standard · d269e58
- task · 15/03 · standard · standard · 8bedfa3
- note · 15/04 · README.md "The project's rules and checks are read from its project folder" leaves out that the CLAUDE.md and AGENTS.md of each touched folder are still read from the code (plugin/skills/code-review/review.mjs, gatherRules); the task file asks for this wording
- task · 15/04 · standard · standard · 24427eb
- clean-up · 15 · nothing to remove
- kept · 15/01 · plugin/skills/code-review/review.mjs, fallback reason "`msg where` failed: exit N" in `findProject` — it is running code; without it, a refusal with empty stderr leaves the reason empty and the report silent
- kept · 15/01 · plugin/skills/code-review/review.mjs, comments on `noProject`, `findProject` and `findChecks` — they say what an empty reason means and where the manifest is; the edited "Instructions are often ignored by git" replaces text that became false
- kept · 15/01 · test/unit/review-script.test.ts, two `findProject` tests — the unit criterion asks for both reasons, though the integration reports also show the missing-`msg` one
- kept · 15/01 · test/tools/review-env.ts, the helper and its program list — three test files share it to stay off the machine's `msg`, and the tests or the script use every program listed
- kept · 15/01 · test/integration/code-review.test.ts, "reads no project.yml of the repository itself" — one test backs two criteria: checks from package.json, and the contributing guide as conventions
- kept · 15/02 · test/unit/review-script.test.ts, `reportText` test — the unit criterion on a failed first round asks for it, though the integration case "failed twice" shows the same line
- kept · 15/02 · test/integration/code-review.test.ts and test/integration/stack-review.test.ts, the line added to whole-report expectations — a Technical details bullet asks for it, and exact comparisons fail without it
- kept · 15/02 · test/integration/code-review.test.ts, "the project of a report" (3 tests) — each is the only test behind its criterion
- kept · 15/03 · test/integration/code-review.test.ts, three cleaner tests — each backs its own criterion
- kept · 15/03 · test/unit/plugin-shape.test.ts, shortened exception and comment — the exception for `msg-cleaner` is no longer needed, so this edit is itself a removal
- kept · 15/03 · plugin/skills/code-review/reviewer-brief.md, one sentence — a criterion asks for it
- kept · 15/04 · plugin/skills/code-review/SKILL.md, plugin/skills/stack-review/SKILL.md, plugin/skills/address-review/SKILL.md — only sentences the bullets name changed, including the one on the `autopilot` models
- kept · 15/04 · README.md, "Code review" part — a criterion asks for each new statement, and the rest of the part is untouched
- kept · 15/04 · test/unit/skills.test.ts, wording test over three skills — it tests text in a document, but a unit criterion and a bullet ask for it
- decision · 16 pre-roadmap · module → "Autopilot", new, user need UN.1 with FR.1.1 to FR.1.14; research skipped (brief)
- decision · 16 plan-item · outcome → roadmap item 16, depends on 15, estimate 8; no front-end reference, no contract, no sequence diagram, no wireframe (brief)
- decision · 16 plan-item · the item changes text only: the autopilot skill, the brief template, the five agent files and the README; no command of the CLI changes, so every task is a documentation task (brief)
- decision · 16 plan-item · `review-agent.md` has no task file and no second tree, so its file says the code and the rules in its run folder are copies and that it commits nothing (simplest reading of "the five agent files say the same in their own words")
- decision · 16 plan-item · `fast-forward` commits the brief and its run log in the home as `leave-branches` does, then merges in the code repository; the brief names the home commit only for `leave-branches` (simplest: the brief has to be committed under both endings)
- decision · 16 plan-item · a rule doc an item changes is committed in the home with the item's requirements and roadmap entry (simplest: rule docs are in the project folder)
- decision · 16 breakdown · slice list approved in the user's place: 01 autopilot finds the project and commits the planning in the home (heavy, deps —) · 02 autopilot builds a task across the two repositories (heavy, deps 01) · 03 the agents and the brief template name the two trees (standard, deps 02) · 04 the README describes a run across the two repositories (standard, deps 03); all four are documentation tasks and run alone, in order (simplest)
- person · 16 · start `/msg:autopilot` on a small brief in a registered repository and read that the code commits are on a branch of the code repository and the planning commits in the home, each task's home commit naming the code commit
- person · 16 · read in that run whether a sub-agent received the project folder and the code repository from its prompt
- decision · 16 review · the breakdown review applied 17 gaps: tests that already pin words of the skill, the agents and the README follow or are kept; a project folder with no `project.yml` stops the run; the clean-up commit holds no table; `breakdown-reviewer.md` tells the review skill the run is unattended so it commits nothing; the README's "Writing a brief", "Starting a run" and "Resuming" are corrected too (review)
- decision · 16 review · `fast-forward` keeps `/msg:commit`, for what is left in the code repository only; the brief and its log are committed in the home (item: "as today")
- decision · 16 review · the four `msg:<name>` agents stay covered by the existing test and get no second one (review)
- decision · 16 review · the one gap the review left open: the run updates the brief's `Status` after the brief was committed in the home. The skill now updates `Status` before the commit at the end, and the rating question stays the last line; who commits the later `Rating` edit is still open, as the note of 14/05 says (simplest)
- decision · 16/01 · the loop's old step 4 is split: the planning is committed in the home first, then the item's branch is created in the code repository; a run on planned items still skips steps 2 to 4 and now creates the branch (implementer)
- decision · 16/01 · "Before anything" calls everything uncommitted in the code repository someone else's, with no exception, since the brief is no longer there (implementer)
- note · 16/01 · SKILL.md:63 (Intake step 1) says "Read the repository first" and lists project.yml, the roadmap README and the requirements file, but :44 now defines "the repository" as the code repository; :43-44 still places those files in the project folder
- note · 16/01 · SKILL.md:53-56 calls everything uncommitted in both repositories but the brief someone else's; on a resumed run it can be the run's own work left by a stopped task, as "Resuming" (:393) says; the old text had the same gap, and task 02 owns "Resuming"
- decision · 16/02 · both notes of 16/01 are in sections of the skill task 02 touches or neighbours, so its task file gained two sentences that settle them before it is built (simplest)
- task · 16/01 · heavy · heavy · faea2f0
- decision · 16/02 · "Resuming" knows a missing record in the home by two signs: no commit message there carries the code commit's short hash, and the task's ticked boxes are uncommitted (implementer)
- decision · 16/02 · "Ending" writes the `Run ended` line and the `Status` update before the commit of the brief, so the commit holds both (implementer)
- note · 16/02 · under `fast-forward` the brief is committed before `/msg:commit` runs; the lines that step writes to the run log then stay uncommitted in the home (implementer's report; the task file sets this order)
- note · 16/02 · plugin/skills/autopilot/SKILL.md:444 writes `Run ended` before the home commit and the --ff-only merge; if either then fails, the log already says the run ended, so line 27 would not resume it
- note · 16/02 · plugin/skills/autopilot/SKILL.md:413 resumes at "the first task with no code commit"; a finished task that changed only documents in the home would have none and would look unbuilt
- task · 16/02 · heavy · heavy · 70a884e
- task · 16/03 · standard · standard · ac56110
- note · 16/04 · README.md:250-251 says a commit for each clean-up; when the clean-up removes nothing, SKILL.md makes no commit
- task · 16/04 · standard · standard · 3ed286c
- clean-up · 16 · nothing to remove
- kept · 16/01 · test/unit/skills.test.ts "finds the project folder and uses the commands of msg" — it is the only test behind the task's (unit) criterion; the GONE list in the same file does not cover autopilot
- kept · 16/02 · test/unit/skills.test.ts "ties the two commits of a task together and names no removed hook" — it is the only test behind the task's (unit) criterion, and it does not repeat the test of the four agent names
- kept · 16/03 · test/unit/roles.test.ts "are named by each role, and no role commits" — the (unit) criterion asks for these words in all five files; the older cleaner test covers one phrase in one file
- kept · 16/01 · plugin/skills/autopilot/SKILL.md "Before anything", the sentences on a resumed run and the list logged at its start — task 02 asks for the exception, and the list is how a resumed run tells its own files from someone else's
- kept · 16/01 · plugin/skills/autopilot/SKILL.md loop step 4, "Set no name, email or author" and "Never push" — a criterion asks for both
- kept · 16/02 · plugin/skills/autopilot/SKILL.md both paths named at the top and again at each spawn — the criterion asks for them at every spawn, and the top paragraph holds the reason
- kept · 16/02 · plugin/skills/autopilot/SKILL.md "given all that step 2 lists" and "all that step 2 lists" on the two retries — a retry is also a spawn that must get both paths
- kept · 16/02 · plugin/skills/autopilot/SKILL.md "The clean-up" step 3, "it changes no task file and no test-script.md" — "code repository only" now implies it, but the words are older than the item
- kept · 16/02 · plugin/skills/autopilot/SKILL.md "Ending" and the last two lines of "Report" — a bullet asks for the Status update before the commit, the rating question last, and the answer left to the user
- kept · 16/03 · plugin/agents/implementer.md, verifier.md, breakdown-reviewer.md, cleaner.md, the paths and limits that repeat the skill — each file is read alone, and the bullets ask for each one
- kept · 16/03 · plugin/agents/cleaner.md "never edit them there" beside "Edit neither kind of file" — the bullet says "read, never edited", and project.yml is not covered by the older sentence
- kept · 16/03 · plugin/agents/review-agent.md, the copies of the code and rules, and "make no commit" — a criterion asks for both
- kept · 16/03 · plugin/skills/autopilot/brief-template.md hint under "Where things stand" — a criterion asks for both places
- kept · 16/04 · README.md "Nothing is pushed." beside "Neither ending pushes" — a criterion asks for it, a ticked step in test-script.md greps for it, and the second sentence is older than the item
- kept · 16/04 · README.md the project folder named in "Unattended runs", "Writing a brief" and "Starting a run" — one bullet asks for all three
- kept · 16/04 · README.md "since every later task builds on that record" — it gives the reason the run stops, as the task's context does
- decision · 17 pre-roadmap · module → "Plugin", user need UN.5 with FR.5.1 to FR.5.8; research skipped (brief)
- decision · 17 plan-item · outcome → roadmap item 17, depends on 16, estimate 3; no front-end reference, no contract, no sequence diagram, no wireframe (brief)
- decision · 17 plan-item · where the five parts stand: "Install" and "Let sessions write in the homes" after the opening and before "Commands"; "What a session gets" before "The session context"; "The skills and agents" after "The workflow"; "Moving a repository off the old copy" before "Development". The brief gives their order, not their place (simplest: each stands beside the part it introduces)
- decision · 17 plan-item · "What a session gets" is a short overview that links to the three parts items 12 and 13 wrote, and repeats none of them (simplest)
- decision · 17 plan-item · the lines to paste name `~/msg`, the default folder of the homes, and say a machine with `MSG_HOMES` set names that folder (repository: `MSG_HOMES` defaults to `~/msg`)
- decision · 17 plan-item · one test holds the five headings in their order; no other test reads the README's new text (brief: a test of such a file checks its shape)
- decision · 17 breakdown · slice list approved in the user's place: 01 the README says how to install the plugin (standard, deps —) · 02 the README says what a session gets and lists the skills and agents (standard, deps 01) · 03 the README says how to move a repository off the old copy (standard, deps 02); all three are documentation tasks on `README.md` and run alone, in order (simplest)
- person · 17 · run `claude plugin validate plugin/`, then install the plugin as the README's "Install" part says, and open one session in a registered repository and one in a repository that is not
- person · 17 · add the homes folder to `permissions.additionalDirectories` as the README says and check that a planning skill can write in the project folder
- person · 17 · follow "Moving a repository off the old copy" on one of the two repositories still on the old copy, and correct the steps where they do not match what is there
- decision · 17 review · the breakdown review applied 13 gaps: `npm install` comes before `make install-local` on a fresh checkout; the copied `areas` block replaces the one `msg add-repo` writes; `msg sync` rewrites a table `msg sync --check` reports as stale; the msg blocks are named by their marker lines; the new test joins the README block of `docs.test.ts`; task 02 also corrects "the four role agents … are installed beside the skills", which note 11/04 left for this item (review)
- decision · 17 review · `.agents/skills/` is narrowed to its `msg-*` folders, narrower than the brief's words: the item promises the reader deletes nothing of their own (review)
- note · 17 · the reviewer tried steps 1 to 4 of the move in a temporary home, with a copy of this repository's `docs/` and `project.yml`. `msg sync --check` passes. When `areas` was appended beside the generated block, `msg check` still said the manifest was consistent and used only the last block, so the mistake is silent
- note · 17 · the installer in the git history also wrote `.codex/` and a block in `AGENTS.md` for Codex. Neither the brief nor the item lists them, so the README will not either
- note · 17 · a repository whose CI calls `make roadmap-check` breaks once the `Makefile` block is removed. The steps do not say so, since neither the brief nor the item does
- note · 17 · "silent in a repository that is not registered" holds only with `msg` on the `PATH`. Without it, the session-start line appears everywhere (note 12/04)
- person · 17 · check that Claude Code expands `~` in `permissions.additionalDirectories`. If not, the lines to paste need the full path
- person · 17 · on the two repositories to move, look for `.codex/`, an `AGENTS.md` msg block and a CI step that calls `make roadmap-check`
- decision · 17/01 · the README says the plugin's scripts "do nothing without them, and mostly say nothing about it", because the session-start hook does tell a session when `msg` is missing (implementer)
- note · 17/01 · README.md:33-34 give `git pull` and `make install-local` as the whole update, as the criterion asks; a pull that changes the npm dependencies would also need `npm install`
- task · 17/01 · standard · standard · 9da2ccb
- note · 17/02 · README.md:225 says the plugin stays silent in an unregistered repository; when `msg` is not on the PATH, plugin/hooks/session-start.sh adds a line to the session context in any repository, saying to run `make install-local`
- task · 17/02 · standard · standard · 9c6e8c2
- decision · 17/03 · the removal list names "the documents under `docs/` that you moved", not `docs/` as a whole, and the never-committed note names no restore command, because `git restore` would also drop the reader's own uncommitted edits (implementer)
- note · 17/03 · README.md step 7 lists only the Claude Code copy; 0.2.0 set up for Codex also wrote .codex/hooks, .codex/hooks.json, .codex/agents and a block in AGENTS.md. The task file does not ask for these
- note · 17/03 · README.md step 4: a rule doc that `msg add-repo` created for an area the old manifest lacks (docs/design.md, when run on a copy of this repository) stays in the project folder as an unused empty file; the part does not mention it
- task · 17/03 · standard · standard · 3c66c78
- clean-up · 17 · nothing to remove
- note · 17 clean-up · the clean-up agent's first two commands, which only read files of this repository, ran before it set the temporary environment
- kept · 17/01 · README.md `## Install` — a criterion asks for each command. The two reasons given (scripts silent without `jq`/`git`/`node`, a plugin that fails to load is silent) come from the task's Context
- kept · 17/01 · README.md `## Let sessions write in the homes` — a criterion asks for it. "If the file already has these keys, add the folder to them" is in no criterion, but it stops a reader pasting over existing settings
- kept · 17/02 · README.md `## What a session gets` — it overlaps the three parts it links to, but the criteria ask for this overview with its links and the unregistered-repository case
- kept · 17/02 · README.md `## The skills and agents`, agents table — four of its five agents are also in the table under "Unattended runs", but the task asks for both tables
- kept · 17/02 · README.md `## The skills and agents`, skills table and old-names sentence — criteria ask for both
- kept · 17/02 · README.md "Unattended runs" sentence on the four role agents — the old text was false and a criterion asks for the correction
- kept · 17/03 · README.md `## Moving a repository off the old copy`, steps and removal list — a criterion asks for every path, the four hook files by name and the block markers
- kept · 17/03 · README.md same part, "The rest of ... stays" and the closing paragraph — both are asked for. The closing paragraph names the four edited files again, but it is read alone by someone whose copy was never committed
- kept · 17/03 · test/unit/docs.test.ts "goes from installing the plugin to moving off the old copy" — it tests document text, but it is the only test behind the task's `(unit)` criterion
- kept · 17/03 · test/unit/docs.test.ts describe name `the README` — the Technical details ask for the rename
- kept · 17/01-03 · derived statuses and tables in docs/roadmap/ and docs/tasks/ — the sync engine derives them from the ticked boxes

Run ended 2026-12-26: leave-branches, last branch `docs/17-install-and-move-off-the-old-copy`.
