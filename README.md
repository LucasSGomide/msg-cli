# msg-cli

An AI-assisted planning and development workflow: the Claude Code skills that
drive it, the standards docs they read, and the sync engine that keeps every
derived table honest.

This version installs nothing into a repository. The skills, agents and hooks are
the plugin in `plugin/`, stored as Claude Code loads them. `templates/` holds what
`msg add-repo` writes, the engine and the planning rules `msg context` prints.
`0.2.0` is the last version whose `init` writes into a repository.

## Install

`jq`, `git` and `node` must be on the `PATH`: the plugin's scripts do nothing
without them, and mostly say nothing about it. From this checkout, build the
command line and link `msg` onto the `PATH`:

```sh
npm install         # once, in a fresh checkout
make install-local
```

Then install the plugin for your user. The first command checks the plugin's
files; run it before the others, because a plugin that does not load fails
silently.

```sh
claude plugin validate plugin/
claude plugin marketplace add <path of this checkout>
claude plugin install msg@msg-cli
```

The marketplace is a local folder, so the plugin loads in place. To update, run
`git pull` and `make install-local`: a new session has the new version.

## Let sessions write in the homes

A session may write only in its code repository, and your planning documents are
in a [home](#homes), outside it. Add the folder of the homes to
`~/.claude/settings.json`, once. If the file already has these keys, add the
folder to them.

```json
{
  "permissions": {
    "additionalDirectories": ["~/msg"]
  }
}
```

`~/msg` is the default folder of the homes. On a machine with `MSG_HOMES` set,
name that folder instead.

## Commands

```sh
msg check [--root <dir>]
msg init <name> [--git-name <name>] [--git-email <email>] [--ssh-host <alias|none>] [--remote <address>] [-y]
msg set-remote <address>
msg add-repo <path> [--name <name>] [--new | --existing] [--shape <api|web|both|docs-only>] [--auth | --no-auth] [--seed | --no-seed] [-y]
msg homes
msg where [--root <dir>]
msg context [--short] [--root <dir>]
msg sync [--check] [--root <dir>]
msg status [--quiet] [--all] [--root <dir>]
msg -h, --help
msg -v, --version
```

`msg check` reports on the `project.yml` of the current project, found as
[Projects](#projects) describes. It verifies that every path named in it exists,
and prints the `autopilot` settings in force. `--root` stands in for the working
folder.

`msg init <name>` creates a home, the planning repository described under
[Homes](#homes), or sets one up again when it was cloned. Its options are
described there too.

`msg set-remote <address>` attaches a remote to the home you are in. The address
is an SSH address, `git@host:owner/repo`.

`msg add-repo <path>` creates a project for a git repository in the home you are
in, as described under [Projects](#projects). Its options are described there too.

`msg homes` lists the homes on this machine, with the git email, SSH alias,
remote and projects of each.

`msg where [--root <dir>]` prints the folder of the project you are in, as
described under [Projects](#projects). `--root` picks the folder to start from;
it defaults to the current folder.

`msg context [--short] [--root <dir>]` prints, as Markdown, the name of the
project you are in; the full paths of its folder, its home and its code
repository; where the manifest, the planning folders, the requirements file,
`docs/prompts/` and each area's rule doc are; and the commands that work on the
project. It ends with the planning rules; `--short` leaves them out.

`msg sync [--check] [--root <dir>]` recomputes the tables and derived statuses of
the current project's planning docs, as described under [Projects](#projects).
With `--check` it writes nothing and only reports what is stale.

`msg status [--quiet] [--all] [--root <dir>]` lists what is half done, as
described under [Projects](#projects). `--all` lists every project of every home.
`--quiet` prints only the lines of what is half done, nothing otherwise, and
always exits `0`, also in a folder msg does not know. It cannot be used with
`--all`.

## Homes

A home is a git repository of your own for your planning documents. It is kept
outside every code repository and tied to one git identity, so a personal
planning tool stays out of the history a team shares, and on a machine with two
identities each plan is committed and pushed under the right one.

Homes live in the folder named by `$MSG_HOMES`, or in `~/msg` when that is not
set.

`msg init <name>` creates a home there. It asks for what it is missing: the git
name and email the home commits with, the SSH alias it pushes through, and an
optional remote. With `-y` it asks nothing and takes the defaults: the git name
and email that git reports in the current folder, no alias, and no remote. Each
question has an option that answers it in advance:

- `--git-name` and `--git-email` set the identity the home commits with;
- `--ssh-host <alias|none>` names a `Host` of `~/.ssh/config` that the home
  pushes through, and that `Host` must have a `HostName`;
- `--remote <address>` attaches the remote, as `msg set-remote` does.

`init` writes two files: `home.yml`, with the name of the home, the git name,
the git email and the SSH alias, and `.gitignore`, which keeps `.msg-local.json`,
`.env` and `.env.*` out of the home. It commits both, then sets the home's git
`user.name` and `user.email`. With an alias it also adds a rewrite rule,
`url.git@<alias>:.insteadOf`, so that a push to `git@<HostName>:owner/repo` goes
to `git@<alias>:owner/repo`. Last, it installs the pre-push check.

The pre-push check runs before each push from a home and refuses a push that:

- sends a commit whose author or committer email is not the home's email, or
  whose git `user.email` in the home is not that email;
- adds or changes `.msg-local.json`, `.env` or `.env.*`;
- goes to a remote that is not reached through the home's SSH alias, when the
  home has one.

A home copied from its remote, on another machine, does not carry these
settings, because git does not copy them. Clone it into `$MSG_HOMES` and run
`msg init <name>` with the name of its folder: that applies the git settings,
the rewrite rule and the pre-push check again, read from its `home.yml`.

## Projects

A project is the folder of a code repository inside a home, at `<home>/<name>`.
It holds the planning documents of that repository. `msg add-repo <path>` creates
one: run it inside a home, with the path of a git repository.

It reads the repository first. It refuses a repository that is already registered
in a home, and one whose `git config user.email` is not the home's email; the
message names both emails. Set `user.email` in the repository, or register it in
a home that commits with that email.

Then it asks for the name of the project. The name defaults to the name of the
repository's folder, in lowercase, with every character other than a letter, a
digit or a dash turned into a dash. A name is lowercase letters, digits and
dashes, and no folder of that name may exist in the home yet.

Next it asks whether the repository is new or existing. It defaults to existing
when the repository has a commit, and to new when it has none.

- An existing repository is not asked about its shape. Its shape and areas are
  inferred from the dependencies of its `package.json` files and from paths such
  as `apps/api` or `index.html`. Its rule docs start empty.
- A new repository is asked for its shape (`api`, `web`, `both` or `docs-only`,
  defaulting to what its code shows), for sign-in where the shape can have it
  (defaulting to yes), and for whether its rule docs start from the defaults msg
  ships (defaulting to no).

The options answer these questions in advance: `--name`, `--new` or `--existing`,
`--shape`, `--auth` or `--no-auth`, and `--seed` or `--no-seed`. The shape,
sign-in and seed options describe a new project, so `--existing` refuses them.
`-y` asks nothing and takes the defaults, and so does any run outside a terminal.

It then creates the project: a `project.yml` with the areas of the shape, a
`README.md` in each of `docs/roadmap`, `docs/explorations`, `docs/ditched`,
`docs/tasks` and `docs/prompts`, `docs/requirements.md`, and one rule doc for each
area, such as `docs/naming.md`. The rule docs are empty unless `--seed` gives them
the defaults.

It records the repository's path in the home's `.msg-local.json`, under the name of
the project. That path belongs to this machine, so the file stays out of git: the
home's `.gitignore` lists it, and the pre-push check refuses a push that adds or
changes it.

Last, it commits the project folder alone, as `chore: add project <name>`, under
the home's git identity. Anything else staged in the home stays staged. Nothing is
written into the repository.

`msg where [--root <dir>]` finds the project from the folder it starts in, which
defaults to the current folder. From inside the repository, from a worktree of it,
or from the project folder in the home, it prints that project's folder. A
repository that is not registered is refused, with the command that registers it.

`msg sync`, `msg sync --check` and `msg check` act on the current project, found
the way `msg where` finds it: from inside its registered repository or a worktree
of it, or from its folder in a home. `--root <dir>` stands in for the current
folder. `msg sync` rewrites the tables and derived statuses of the project's
planning docs and commits nothing, so the rewritten files are yours to commit.
`msg sync --check` writes nothing, and exits `1` when a table is stale or the
docs have a problem.

`msg status [--all] [--root <dir>]` lists what is half done in the current
project: each task file with some acceptance boxes ticked and some not, with its
count, and each `test-script.md` with open steps, with how many. A task with
no box ticked is not listed. `--all` does the same for every project of every
home, each under a `home/project` heading. It exits `0` whatever it lists, since
it informs and never blocks.

## What a session gets

The plugin is on for every session of your user, and adds:

- [the session context](#the-session-context), at the start of a session and of a
  sub-agent;
- [the branch guard](#the-branch-guard), before an edit of code;
- [the end-of-session notice](#the-end-of-a-session), of what is half done.

In a repository that is not registered it stays silent: only its skills and
agents are still listed.

## The session context

The session context is what `msg context` prints: the project's name and the
full paths of its folder, home, code repository and planning documents, the
commands that work on it, and the planning rules. The plugin's hook at the start
of a session, also after a compaction, adds all of it; the hook at the start of a
sub-agent adds the short form, without the rules. Both say nothing in a
repository that is not registered. They need `jq` and `msg` on the `PATH`;
`make install-local` puts `msg` there.

## The branch guard

The plugin refuses an edit of code until the session has created a branch for it.
Code is a file under a `src`, `lib`, `app`, `test` or `tests` folder of the code
repository, or a `package.json`, a lockfile, a `Makefile` or a `*.config.*` file
anywhere in it. Documents, and every file outside the repository, the home
included, are edited without a branch.

Creating a branch in the code repository lifts the refusal for the rest of the
session: `git checkout -b`, `git switch -c`, either with `git -C <dir>`, or
GitButler's `but branch new` and `but commit -b`. A branch created in the home or
in another repository does not.

The guard acts only in a session started in a registered repository or a worktree
of it. It needs `jq`, `git` and `msg` on the `PATH`, and does nothing without them.

## The end of a session

The plugin's hook at the end of a session prints what is half done in the
project: `msg: half done in <project>`, then the lines of `msg status --quiet`.
It says nothing when nothing is half done or the repository is not registered.
It only informs: nothing blocks a merge.

## The workflow

Skills are invoked as `/msg:<name>`. For example:

1. `/msg:roadmap-plan-item` grills an idea into a numbered roadmap item, an
   exploration, or a ditched record.
2. `/msg:roadmap-task-breakdown` slices a committed item into implementable tasks
   whose acceptance criteria double as its tests.
3. `/msg:roadmap-task-review` audits the breakdown against its parent item.
4. `msg sync` recomputes every derived status and table from the docs.

The engine is the only thing that writes tables; humans and skills write prose and
tick checkboxes. That split is what keeps the derived state real.

The planning skills find the project folder, read and write the planning
documents there, and commit what they wrote in the home, never in the code
repository.

Rule docs start empty by default. A rule gets written the first time a decision
repeats — not up front.

When the defaults are close but not right — a different framework, database or
design baseline — run `/msg:docs-adapt`.
It interviews you about how this project differs, then rewrites the rule docs
and `project.yml` to match, keeping each doc's headings, rule format and
numbering. It also fills empty stubs from your answers.

## The skills and agents

| Skill                         | What it does                                                                 |
| ----------------------------- | ---------------------------------------------------------------------------- |
| `/msg:address-review`         | Settle the review comments on your own pull request or stack.                |
| `/msg:api-contracts`          | Write an OpenAPI contract for every endpoint a roadmap item adds or changes. |
| `/msg:autopilot`              | Build roadmap items end to end with nobody watching.                         |
| `/msg:brainstorm`             | Explore an open-ended idea before there is anything like a plan.             |
| `/msg:code-review`            | Review a change with fresh sub-agents.                                       |
| `/msg:commit`                 | Commit uncommitted changes as an ordered set of semantic commits.            |
| `/msg:docs-adapt`             | Adapt a project's rule docs to how the project differs from them.            |
| `/msg:grill-me`               | Interview you relentlessly about a plan or design.                           |
| `/msg:pre-roadmap`            | Turn a raw feature idea into recorded user needs and requirements.           |
| `/msg:roadmap-plan-item`      | Grill an idea into a roadmap item, an exploration, or a ditched record.      |
| `/msg:roadmap-sync`           | Recompute every derived status and table under the docs tree.                |
| `/msg:roadmap-task-breakdown` | Break a roadmap item into implementable task files.                          |
| `/msg:roadmap-task-review`    | Audit a task breakdown against its roadmap item and fix the gaps.            |
| `/msg:sequence-diagrams`      | Draw sequence diagrams for every new API route a roadmap item adds.          |
| `/msg:stack-review`           | Review a stack of pull requests as one change.                               |
| `/msg:wireframes`             | Draw a wireframe for every screen a roadmap item describes.                  |
| `/msg:write-prompt`           | Structure a prompt as a markdown block.                                      |
| `/msg:write-prompt-slides`    | Structure a prompt whose deliverable is a slide deck.                        |

| Agent                    | What it does                                                                  |
| ------------------------ | ----------------------------------------------------------------------------- |
| `msg:breakdown-reviewer` | Reviews one item's task breakdown in an unattended run and applies its fixes. |
| `msg:cleaner`            | Removes what a finished item did not need, in an unattended run.              |
| `msg:implementer`        | Implements one task file, test first, in an unattended run.                   |
| `msg:review-agent`       | Runs one step of a code review or a stack review.                             |
| `msg:verifier`           | Gives a verdict per acceptance criterion on one task's change, never a fix.   |

The old names, `/msg-<name>` for a skill and `msg-<name>` for an agent, belong
to the old copy.

## Unattended runs

`/msg:autopilot` builds roadmap items with nobody watching. For each item it
records the requirements, plans the item, breaks it into tasks, has a reviewer
agent check the breakdown, then builds the tasks one by one: an implementer
agent writes each one test first, the orchestrator runs the checks itself, a
verifier agent judges the change against the task file, and the orchestrator
commits it. One task at a time, because the agents share the working trees of
the two repositories.
After an item's last task, a clean-up agent removes what the item did not need
— a test that proves no behaviour, a comment that repeats the code, a document
nobody asked for — as one more commit.

A run works across two repositories: your code repository and the home. The
brief and its run log are in `docs/prompts/` of the project folder.

- **In the code repository**, a branch for each item, stacked, and a commit for
  each task and each clean-up.
- **In the home**, no branch: a commit for each item's planning, one for its
  breakdown, one for each task's ticked boxes, and one at the end for the brief.

Nothing is pushed.

It is a skill, run by your main session — never inside a sub-agent — so you can
watch the run and stop it. The four role agents it spawns come with the
plugin:

| Agent                    | What it does                                                      | May edit             |
| ------------------------ | ----------------------------------------------------------------- | -------------------- |
| `msg:implementer`        | Builds one task test first; makes no commit                       | Code inside its task |
| `msg:verifier`           | Gives a verdict per acceptance criterion, never a fix             | Nothing              |
| `msg:breakdown-reviewer` | Runs `/msg:roadmap-task-review` on one item and applies its fixes | Documents            |
| `msg:cleaner`            | Removes what a finished item did not need; adds nothing           | Code inside its item |

### Writing a brief

A run is described by one prompt file under `docs/prompts/` of the project
folder, numbered and headed the way `/msg:write-prompt` does it. Its sections,
from the template the
skill ships beside its `SKILL.md`: the goal; the scope, as an ordered list of
features with each one's behaviour already decided; **Where things stand**,
facts with the date they were checked; **Guardrails**, your project's own limits
in prose, which every agent receives word for word; **Fixed answers**, what the
interview skills are answered with; **Ending**; **Nice to haves**, in a run
that focuses on MVP; and **Not in this run**.

You do not have to write it yourself. Run the skill with no argument and start
from an idea: it brainstorms it with you, then grills you on what kind of
application it is (web, desktop, command line, an API, …), its stack, and each
feature's behaviour. Then it writes the brief and asks for one approval. That is
the only conversation of the run. In a repository with no application code yet,
the first item is a foundation: the framework scaffold, the test runner and the
check commands. If your rule docs are still stubs or name another stack, the
intake says so — run `/msg:docs-adapt` before you start the run.

Its first question is "Do you want to focus on MVP?", and yes is the
recommended answer. With yes, the interview sorts the idea into must-haves and
nice-to-haves, and every question recommends the option that keeps the scope
small, and says so. Once the scope is set you are offered the extras once,
ordered by least effort and most value. What you do not pick stays in the brief
under **Nice to haves**, and running the skill on that brief after its run has
ended offers the list again and builds your picks from a new brief. With no,
the full scope is built. The same question opens `/msg:brainstorm`,
`/msg:grill-me`, `/msg:pre-roadmap`, `/msg:roadmap-plan-item`,
`/msg:roadmap-task-breakdown` and `/msg:roadmap-task-review` when you run one by
hand; a skill called by another is told the answer and does not ask again.

### Starting a run

```
/msg:autopilot docs/prompts/12-capture-and-export.md
```

The path is taken from the project folder, or is absolute.

Give roadmap item numbers instead (`/msg:autopilot 04 05`) to build items that
are already planned; the skill skips planning them. Give nothing to start the
intake.

### The run log

The skill appends a `## Run log` section to the brief and writes to it as it
goes: every decision it took in your place, each blocker and how it was settled,
each check command it had to skip, one line per task with its tier, the tier of
each attempt and its commit, and every check that needs a person. A run takes
hours and the session's context gets summarised along the way, so the log, not
the conversation, is the run's memory.

### Resuming

Run the skill again on the same brief. If its log has no `Run ended` line, the
skill reads the log and the `git log` of both repositories and carries on at the
first task without a code commit. It never redoes a committed task. For a task
whose code was committed but not yet recorded in the home, it makes the missing
commit there. A run stops early only on the third failure of one task, a missing
tool the work needs, a commit in the home that fails, since every later task
builds on that record, or a hook refusing an action with no obvious honest fix.

### Tiers and models

Every task carries a `**Tier:**` line — `light`, `standard` or `heavy` — that
`/msg:roadmap-task-breakdown` writes from a rubric and `/msg:roadmap-task-review`
checks. A task without one is `standard`. The implementer runs on its task's
tier, the verifier one tier above and never below `standard`, and the breakdown
reviewer on `heavy`. A failed task is retried at the same tier, then one tier up;
a third failure stops the run.

| Tier       | Claude Code | Codex                     |
| ---------- | ----------- | ------------------------- |
| `light`    | `haiku`     | reasoning effort `low`    |
| `standard` | `sonnet`    | reasoning effort `medium` |
| `heavy`    | `opus`      | reasoning effort `high`   |

Claude Code takes model aliases, so a default does not go stale when a model
version moves on. Codex names models by release, so its defaults are reasoning
efforts on the session's own model. To change one, add the optional `autopilot`
block to `project.yml` — nothing writes or reformats it for you:

```yaml
autopilot:
  claude.heavy: fable # <harness>.<tier>: an alias for Claude Code
  codex.heavy: xhigh # an effort level, or a model name
  checks: [npm test, npm run typecheck] # must pass before a task is committed
  ending: leave-branches # or fast-forward
  manualChecks: report # or task-files
```

Quote a check command that holds a comma. `msg check` prints the settings in
force, marking each default, and fails on a block it cannot read.

### The two endings

- **`leave-branches`** (the default) — each item has its own branch, stacked on
  the one before, and the run leaves them unmerged for you to review.
- **`fast-forward`** — in the code repository, the run commits what is left with
  `/msg:commit`, then moves the target branch to the last item's branch with a
  fast-forward merge only.

Both endings commit the brief and its run log in the home. Neither ending
pushes, opens a pull request, deletes a branch or retires a
breakdown. Checks that need a person stay out of the task files by default and
come as one list in the final report; `manualChecks: task-files` keeps them as
`(manual)` criteria instead.

## Code review

`/msg:code-review` reviews a pull
request, a branch, or the current branch against its target. The session that
runs it reviews nothing itself, because it may have written the change. It
spawns fresh agents, one after the other:

1. A **scout** (`light`) lists the rules, the acceptance criteria and the code
   the reviewer has to read. It judges nothing: the script copies the lines it
   names, and the reviewer can open anything else.
2. A **reviewer** (`heavy`) looks for what must change — bugs, security issues, broken
   project rules, crucial behaviour with no test — for copied code and for docs
   the change made false, and for what can be removed. It reports no optional
   change.
3. A **validator** (`standard`) gets each finding without the reviewer's proof and tries to
   refute it. It answers `confirmed`, `refuted` or `unproven`, with its own
   proof. It also checks the findings against each other: when one fix changes
   the premise of another, both proofs say so.
4. When the validator refutes a must-fix, a **second validator** (`heavy`)
   answers it again without knowing that anyone did, and its answer counts. A
   must-fix that is only `unproven` goes to you in the report instead.

[Tiers and models](#tiers-and-models) says which model each tier is. The models
set in `project.yml` change nothing here. Every one of them is spawned as
`msg:review-agent`, which starts with few tools and so costs less. Where only
the skill is installed, that agent is missing, and a general one does the work.

Everything with one right answer is done by a script the skill ships,
`review.mjs`. It copies the code, with the installed dependencies, into a
temporary folder, runs the project's checks there once, runs the change's tests
on the old code as well, and hands each agent what it has to read in a few
files. It then checks each report — is every place
real, is every name in the code — sorts the findings, posts them and prints the
report. It needs Node, `git` and, for a pull request, `gh`. Nothing in your
checkout changes. An untracked or changed file that looks like a secret, such as
`.env`, is left out of the review and named.

The project's rules and checks are read from its project folder, the one
`msg where` prints. The checks are the ones under `autopilot` → `checks` in the
`project.yml` there, else the `typecheck`, `lint` and `test` scripts in
`package.json`. When the project has neither, or a fresh copy needs a command
first, such as generating code, say so when you start the review.

With no project, as in a repository msg does not know, the review still runs. Its
report then holds the line `No msg project was found`, with the reason.

Given a pull request, the skill posts the findings both sides agree on as one
comment review, and replaces the one an earlier run left there. They come in
three groups, in this order: **must-fix**, **should-fix** and **remove**. A
should-fix is copied code, or a doc or a description the change makes false; a
matter of taste is still not reported. A duplication or a removal ends with the
lines its fix saves, such as `−106 lines`.
Each comment has three parts: a **Problem Statement** and a **Proposed Solution**,
one sentence each, for people, and a folded **Additional Context** with the places
and the proof, for the agent that will work on it. The validator checks the
solution too, and replaces one that would not work.
The report after both rounds is short: which comments were posted, and each
must-fix still in dispute. It edits no code.

### A stack of pull requests

A stack is a chain of pull requests, each one built on the one below.
`/msg:stack-review <link to the stack, or to any pull request in it>` reviews all
of it as one change, with the same agents, once. A reviewer who sees one pull
request alone cannot tell that a function is used higher up, or that a bug is
already fixed there.

- **It asks you one question, before it starts.** It drafts the goal of the
  stack, and the results that must be there, from the text of the pull requests.
  You correct or confirm them. The review is held to what you confirmed.
- **It posts each finding once, on the pull request where it is easiest to
  fix**: the earliest one where no higher pull request changes the same lines, so
  the fix causes no conflict. The script works that out from git. When the
  problem comes from another pull request, the comment names it. The one
  exception is a doc the stack never touched: its finding goes on the lowest pull
  request that made the doc wrong.
- **It reads the stack from GitHub**, so the pull requests have to be in one of
  GitHub's own stacks. Those already merged are left out. When one does not
  contain the commits of the one below it, the review stops and says which one to
  rebase.

A later run replaces the comments an earlier one left on the stack, and leaves
those of `/msg:code-review` alone.

### Answering a review

`/msg:address-review <pull request, or stack link>` is for the other side: the
comments on your own pull request, from a person or from the skills above. It
lists them, and you say for each one whether to address it, that you are not sure,
or nothing at all.

- **It answers with a recommendation or an explanation**, a sentence for each part.
  A fresh agent judges the comments you left open. Nothing is fixed or posted
  before you decide.
- **It fixes on the pull request's own branch**, then pushes, then replies to each
  comment: `Status` and `Solution`, or `Status` and `Reason`. In a stack, it merges
  each fix into the pull requests above. It never force-pushes on its own.
- **It resolves the thread of a comment it addressed.** One you turned down stays
  open, for the reviewer.
- **It leaves alone each comment you already replied to**, also in a later round.

The branch guard hook lets it edit without a new branch, on the branches it checked
out and no other.

## Moving a repository off the old copy

`0.2.0` and earlier copied msg into the repository, planning documents included.
Nothing updates that copy any more. To move the repository to a home:

1. Create a home with `msg init <name>`, or pick one that `msg homes` lists.
2. From the home, run `msg add-repo <path>`, with the path of the repository. It
   creates the project folder and prints its path.
3. Copy the planning documents:
   `cp -a <repository>/docs/. <project folder>/docs/`
4. Copy the `areas` and `autopilot` blocks of the repository's `project.yml` into
   the project folder's `project.yml`. The old `areas` block takes the place of
   the one `msg add-repo` wrote.
5. In the project folder, run `msg sync --check`. If it reports a stale table,
   run `msg sync`.
6. In the project folder, commit in the home:
   `git add . && git commit -m "docs: move the planning documents" -- .`
7. Remove the old copy from the repository. Delete what is listed here, and
   nothing of your own:
   - `.claude/skills/msg-*`
   - `.claude/agents/msg-*`
   - `.claude/hooks/branch-guard-pre.sh`
   - `.claude/hooks/branch-guard-post.sh`
   - `.claude/hooks/acceptance-criteria-gate.sh`
   - `.claude/hooks/retire-breakdown-post.sh`
   - the entries of those four hooks in `.claude/settings.json`
   - `scripts/roadmap-sync.mjs`
   - the msg blocks of the `Makefile` and of `.gitignore`, each from the line
     `# --- msg-roadmap:start` to the line `# --- msg-roadmap:end`
   - the msg block of `CLAUDE.md`, from `<!-- msg-roadmap:start -->` to
     `<!-- msg-roadmap:end -->`
   - the `msg-*` folders under `.agents/skills/`
   - `project.yml`
   - the documents under `docs/` that you moved

   The rest of `.claude/settings.json`, the `Makefile`, `CLAUDE.md` and
   `.gitignore` stays.

Where the old copy was never committed, there is nothing to undo in the history:
deleting the files and restoring the ones it edited (`.claude/settings.json`,
`Makefile`, `CLAUDE.md` and `.gitignore`) is all.

## Development

```sh
npm install
npm run typecheck
npm test
npm run build
```

The skills, agents and hooks are the plugin in `plugin/`, stored as Claude Code
loads them. `templates/` holds what `msg add-repo` writes, the engine and the
planning rules `msg context` prints. The
payload in `templates/` ships byte-identical — it is never bundled or formatted.
`templates/scripts/roadmap-sync.mjs` is hand-written with zero
non-builtin imports, enforced by a test.

## License

MIT
