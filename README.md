# msg-cli

Scaffold an AI-assisted planning and development workflow into any project: the
Claude Code or Codex skills that drive it, the standards docs they read, and the
sync engine that keeps every derived table honest.

```sh
npx @lucas-gomide/msg-cli init --harness codex
```

## What it installs

| Path                                                               | What it is                                                                  |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| `.claude/skills/` and/or `.agents/skills/`                         | The `msg-*` planning skills, `msg-autopilot` among them                     |
| `.claude/agents/` and/or `.codex/agents/`                          | The four role agents `msg-autopilot` spawns                                 |
| `CLAUDE.md` and/or `AGENTS.md`                                     | The marked planning-workflow instructions                                   |
| `.claude/hooks/` and/or `.codex/hooks/`                            | Branch, acceptance, and retirement guards                                   |
| `.claude/settings.json` and/or `.codex/hooks.json`                 | Structurally merged lifecycle hook configuration                            |
| `project.yml`                                                      | The manifest every skill reads — folders and the area→doc map               |
| `docs/roadmap/` `docs/tasks/` `docs/explorations/` `docs/ditched/` | The planning tree                                                           |
| `docs/prompts/`                                                    | Structured prompts written by `msg-write-prompt`, not engine-managed        |
| `docs/<area>.md`                                                   | One rule doc per area, empty by default or seeded with opinionated defaults |
| `scripts/roadmap-sync.mjs`                                         | The sync engine, vendored — the project owns its copy                       |
| `Makefile`                                                         | `roadmap-sync` and `roadmap-check` targets                                  |

Nothing you write is ever overwritten. Re-running `init` fills only the gaps,
and reports as `kept (yours)` anything it left alone. For newer versions of msg's
own files, run `msg update`.

The one exception is the selected harnesses' `msg-*` skill and agent paths,
which msg owns. Those track the installed CLI: `init` replaces them when they have drifted (reported as
`updated (ours)`), and `uninstall` removes them whether or not they were edited.
That is what makes upgrading work — the skills call each other by name, so a
project holding one generation of them and another of the CLI runs a pipeline
with missing steps. To add a skill or an agent of your own, give it its own
name; anything not called `msg-*` is yours and is never touched.

## Commands

```sh
msg init [--harness claude|codex|claude,codex] [--shape api|web|both|docs-only|skills-only] [--areas a,b] [--auth|--no-auth] [--seed|--no-seed] [--gitignore docs,skills,agents,hooks,makefile|all] [--no-gitignore] [--root .] [-y]
msg check [--root .]
msg add-area <slug> [--seed] [--root .]
msg update [--dry-run] [--root .]
msg uninstall [--harness claude|codex|claude,codex] [--dry-run] [--root .] [-y]
```

For a new interactive install, `init` offers Claude Code and Codex as a
checklist, with both selected. `--harness` accepts one or both as a
comma-separated list; non-interactive runs and `-y` default to Claude for
compatibility. A full scaffold records the selected harnesses in `project.yml`,
and later init/uninstall runs use it automatically. Manifests created before the
field existed are treated as Claude projects and are not silently rewritten.

Re-running init can add another harness without replacing the existing one. To
remove a harness, use uninstall and select it from the checklist.

Codex loads repository hooks only from a trusted project layer and asks you to
review new or changed hooks. Use `/hooks` in Codex after init to inspect and
trust the four installed guards.

`init` detects the project shape from its layout and offers that as the default.
Run it with `--shape` or `--areas` to answer the project-shape question directly.

Not every project has something to sign in to, so **auth is a question, not a
given**: `init` asks whether the project needs it (for any shape but
`docs-only`), and answering no leaves out the `auth` area entirely — no sessions,
guards or sign-in in the seeded docs. `--no-auth` answers it up front; the
default is to include it. Add it later with `msg add-area auth`.

### Ignoring the generated paths

Inside a git repository, `init` also offers to add what it just wrote to
`.gitignore` — a checklist of five groups (`docs`, `skills`, `agents`, `hooks`,
`makefile`), nothing checked by default, so checking nothing ignores nothing.
`--shape skills-only` only ever offers the skills it installed, all or
nothing. `--gitignore docs,skills` (or `--gitignore all`) answers it without a
prompt; `--no-gitignore` skips the step entirely.

Everything msg adds lives inside one marker block appended to the end of the
file — the same mechanism the Makefile and project-instructions block use — so
re-running `init` with different picks rewrites the block rather than piling
lines up, and a block you've edited by hand is left alone completely.
`uninstall` asks about it separately from the rest of the scaffold, since you
may want to keep the ignores, or drop them, independently of everything else.

Full-scaffold uninstall reads harnesses from `project.yml`; if more than one is
installed it offers a checklist with both selected by default. A skills-only
install has no manifest, so uninstall infers harnesses from installed `msg-*`
skills and offers the same checklist when both are present.

`msg update` brings the files msg installed up to the version that is running.
It replaces the `msg-*` skills and agents, and each hook, the sync engine and
the msg sections of `CLAUDE.md`, `AGENTS.md` and the `Makefile` that nobody
edited, and it creates any skill, agent, hook or engine file that is missing.
The `msg-*` skills and agents are msg's own, so `update` replaces one you edited
too. A hook, the sync engine or a msg section you changed is listed as `kept`
with the reason and stays as it is, and so does everything you wrote around a
msg section. A msg section you removed, or a `Makefile` you deleted, is not put
back: run `msg init` for them. It asks nothing. `--dry-run` prints the plan and
writes nothing, and `--root` picks the project, as it does for the other
commands. In a skills-only install it updates only the skills that install has.

## The workflow

Claude invokes skills as `/msg-*`; Codex invokes them as `$msg-*`. For example:

1. `/msg-roadmap-plan-item` (Claude) or `$msg-roadmap-plan-item` (Codex) grills
   an idea into a numbered roadmap item, an exploration, or a ditched record.
2. `/msg-roadmap-task-breakdown` or `$msg-roadmap-task-breakdown` slices a
   committed item into implementable tasks whose acceptance criteria double as
   its tests.
3. `/msg-roadmap-task-review` or `$msg-roadmap-task-review` audits the breakdown
   against its parent item.
4. `make roadmap-sync` recomputes every derived status and table from the docs.

The engine is the only thing that writes tables; humans and skills write prose and
tick checkboxes. That split is what keeps the derived state real.

Rule docs start empty by default. A rule gets written the first time a decision
repeats — not up front. Pass `--seed` to start from an opinionated default
standard instead; those docs are a copy the project then owns outright, with
nothing reconciling them upstream later.

When the defaults are close but not right — a different framework, database or
design baseline — run `/msg-docs-adapt` (Claude) or `$msg-docs-adapt` (Codex).
It interviews you about how this project differs, then rewrites the rule docs
and `project.yml` to match, keeping each doc's headings, rule format and
numbering. It also fills empty stubs from your answers.

## Unattended runs

`msg-autopilot` builds roadmap items with nobody watching. For each item it
records the requirements, plans the item, breaks it into tasks, has a reviewer
agent check the breakdown, then builds the tasks one by one: an implementer
agent writes each one test first, the orchestrator runs the checks itself, a
verifier agent judges the change against the task file, and the orchestrator
commits it. One task at a time, because every agent shares one working tree.
After an item's last task, a clean-up agent removes what the item did not need
— a test that proves no behaviour, a comment that repeats the code, a document
nobody asked for — as one more commit.

It is a skill, run by your main session — never inside a sub-agent — so you can
watch the run and stop it. The four role agents it spawns are installed beside
the skills:

| Agent                    | What it does                                                     | May edit             |
| ------------------------ | ---------------------------------------------------------------- | -------------------- |
| `msg-implementer`        | Builds one task test first; makes no commit                      | Code inside its task |
| `msg-verifier`           | Gives a verdict per acceptance criterion, never a fix            | Nothing              |
| `msg-breakdown-reviewer` | Runs `msg-roadmap-task-review` on one item and applies its fixes | Documents            |
| `msg-cleaner`            | Removes what a finished item did not need; adds nothing          | Code inside its item |

### Writing a brief

A run is described by one prompt file under `docs/prompts/`, numbered and
headed the way `msg-write-prompt` does it. Its sections, from the template the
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
intake says so — run `msg-docs-adapt` before you start the run.

Its first question is "Do you want to focus on MVP?", and yes is the
recommended answer. With yes, the interview sorts the idea into must-haves and
nice-to-haves, and every question recommends the option that keeps the scope
small, and says so. Once the scope is set you are offered the extras once,
ordered by least effort and most value. What you do not pick stays in the brief
under **Nice to haves**, and running the skill on that brief after its run has
ended offers the list again and builds your picks from a new brief. With no,
the full scope is built. The same question opens `msg-brainstorm`,
`msg-grill-me`, `msg-pre-roadmap`, `msg-roadmap-plan-item`,
`msg-roadmap-task-breakdown` and `msg-roadmap-task-review` when you run one by
hand; a skill called by another is told the answer and does not ask again.

### Starting a run

```
/msg-autopilot docs/prompts/12-capture-and-export.md    # Claude Code
$msg-autopilot docs/prompts/12-capture-and-export.md    # Codex
```

Give roadmap item numbers instead (`/msg-autopilot 04 05`) to build items that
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
skill reads the log and `git log` and carries on at the first task without a
commit. It never redoes a committed task. A run stops early only on the third
failure of one task, a missing tool the work needs, or a hook refusing an action
with no obvious honest fix.

### Tiers and models

Every task carries a `**Tier:**` line — `light`, `standard` or `heavy` — that
`msg-roadmap-task-breakdown` writes from a rubric and `msg-roadmap-task-review`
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
- **`fast-forward`** — the run commits what is left with `msg-commit`, then moves
  the target branch to the last item's branch with a fast-forward merge only. If
  the acceptance hook refuses, the run stops with what the hook printed.

Neither ending pushes, opens a pull request, deletes a branch or retires a
breakdown. Checks that need a person stay out of the task files by default and
come as one list in the final report; `manualChecks: task-files` keeps them as
`(manual)` criteria instead.

## Code review

`/msg-code-review` (Claude) or `$msg-code-review` (Codex) reviews a pull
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
`msg-review-agent`, which starts with few tools and so costs less. Where only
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

The checks are the ones under `autopilot` → `checks` in `project.yml`, else the
`typecheck`, `lint` and `test` scripts in `package.json`. When the project has
neither, or a fresh copy needs a command first, such as generating code, say so
when you start the review.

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
must-fix still in dispute. It edits no code. The skill is portable:
`msg init --shape skills-only --skills msg-code-review` installs it alone.

### A stack of pull requests

A stack is a chain of pull requests, each one built on the one below.
`/msg-stack-review <link to the stack, or to any pull request in it>` reviews all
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
those of `/msg-code-review` alone.
`msg init --shape skills-only --skills msg-stack-review` installs it alone.

### Answering a review

`/msg-address-review <pull request, or stack link>` is for the other side: the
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
out and no other. A project set up by an earlier version gets this one from `msg update`.
`msg init --shape skills-only --skills msg-address-review` installs it alone.

## If your project uses a formatter

The engine writes the tables under `docs/` and then checks them for drift. A
formatter rewrapping one is indistinguishable from a stale table, so
`make roadmap-check` fails. Exclude the four planning folders:

```
docs/roadmap/
docs/tasks/
docs/explorations/
docs/ditched/
```

## Installing from this checkout

`npx @lucas-gomide/msg-cli` only works once a version is published to npm.
Until `0.2.0` is (it is tagged `v0.2.0` but was not published when this was
written), `npx` finds nothing, and the unattended-run features — the
`msg-autopilot` skill and the four role agents — come only from a local build.

On the maintainer's machine `msg` is a symlink to this checkout's `dist/cli.js`,
so it runs whatever was last built:

```sh
readlink -f "$(which msg)"   # → …/msg-cli/dist/cli.js
npm run build                # rebuild after pulling or changing anything
msg init -y --root <project> # then init the project
```

Before initialising a project, check the build is current: after `init`,
`msg check --root <project>` lists `agents.msg-implementer`,
`agents.msg-verifier`, `agents.msg-breakdown-reviewer`, `agents.msg-cleaner` and
`agents.msg-review-agent` as `ok`. A stale build
installs no agents and no `msg-autopilot` skill.

Running `init` again is safe: it overwrites only the paths msg owns, leaves the
project's docs, roadmap, tasks and `project.yml` alone, and a second run with
nothing to change says so. A project that already has the agents and the
`msg-autopilot` skill (`financial-tracker` was initialised this way) needs no
second `init`.

## Development

```sh
npm install
npm run typecheck
npm test
npm run build
```

The payload lives in `templates/` and ships byte-identical — it is never bundled
or formatted. `templates/scripts/roadmap-sync.mjs` is hand-written with zero
non-builtin imports, enforced by a test.

## License

MIT
