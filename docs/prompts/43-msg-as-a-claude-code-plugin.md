# Goal: Ship msg's skills, agents and hooks as a Claude Code plugin that works from a home

**Status:** not executed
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
