# 02 — msg as a harness

**Verdict:** viable, not yet spiked · **Written:** 2026-12-18

## Context

msg installs skills, role agents, hooks, rule docs and a sync engine into a
project. The model does everything else. `msg-autopilot` is a 405-line skill
that the main agent session follows as prose. That session is the orchestrator:
it orders the steps, runs the checks, escalates tiers, reads the verdicts,
commits, and keeps the run log.

This works, but it has four problems:

- **It is not deterministic.** The same brief can run differently each time.
- **It is hard to update.** Every project holds its own copied files.
- **It does not learn the project's standards.** The rule docs start empty or
  hold msg's defaults.
- **Other programs cannot drive it.** sustell-herdr can only type a prompt into
  a terminal and hope.

This document compares msg with sustell-sdlc on `main` at `ebe2976`, which
merged the code-structure refactor on 2026-12-16. sustell-sdlc made the same
move msg is considering. It began as a bundle of markdown skills
(sustell-skills) and became a TypeScript engine with markdown prompts. The
prompts kept the content; code took over control flow, git, checks and state.
This document also looks at what sustell-herdr does today to start agent work,
and what it has to work around.

The question: what should change so that msg becomes a harness, meaning
something that runs agents rather than a set of instructions an agent follows?

## Where msg stands

### Control flow lives in prose

`templates/skills/msg-autopilot/SKILL.md` holds the whole run, in prose:

- the loop over items;
- task order;
- the three-failure stop;
- tier escalation;
- which checks run and when;
- the clean-up rules;
- the run-log format;
- how to resume.

The skill knows this is fragile. It says: *"Read this file and the brief again
at the start of every roadmap item … your context will have been summarised by
then."* The rules that must hold every time are the ones a model follows least
reliably over hours.

Exploration 01 and herdr's run logs show what follows from that:

- **The orchestrator adds demands of its own.** It told the verifier "every
  sentence of the task file must have a test" and "prove by changing the code".
  Neither came from the templates (01, ranks 3 and 6).
- **It runs each check three times.** The implementer, the orchestrator and the
  verifier each run them (01, rank 5).
- **It reads verdicts from prose.** In herdr brief 27: "note · 48/03 · (from the
  verifier's prose, not a verdict line) …". The verdict format is not checked.
- **It overrides the brief.** In item 49 of brief 27, check 6 said the first
  message holds the block. The block went to a file instead, and the change was
  logged rather than raised.
- **It has no fixed way to take new scope during a run.** Item 51 was added by
  talking to the session mid-run.

### State is markdown that the model writes and reads back

The run log is a list of bullets of the form `kind · item/task · text`,
appended to the brief. Resuming means the model reads the log and `git log`
again and works out where it was.

herdr's logs hold 595 `decision`, 121 `note`, 102 `task`, 92 `person`, 20
`blocker` and 16 `extra` lines. A program could parse them, but the format was
not made for that. Time and token use exist only in the harness's completion
notices. Exploration 01 had to piece cost together from 84 of them.

### Updates are copies

The skills, agents and hooks named `msg-*` are copied into the project, and
`init` replaces them when they drift. The sync engine is vendored on purpose:
"the project owns its copy".

herdr shows how this drifts:

- `project.yml` says `msg_version: 0.1.0`;
- `scripts/roadmap-sync.mjs` is a copy dated Dec 4;
- `CLAUDE.md` has a hand-written "Lean rules" section that overrides the msg
  block, because there is no supported way to change msg's behaviour without
  editing what msg owns.

### Standards are asked for or assumed, never measured

- Rule docs start as empty stubs, or as msg's opinions (`--seed`).
- `msg-docs-adapt` rewrites them from an interview.
- `msg init` detects the project's *shape* from its layout. It never looks at
  how the code is actually written.
- Check commands are never inferred. herdr has no `autopilot` block, so each of
  its briefs lists `make build`, `make test`, `npm run typecheck` and so on by
  hand, under "Where things stand".
- The branch guard hard-codes what counts as code: `*/src/*|*/lib/*|*/app/*|*/test/*`.

### Integration has no surface

The CLI's commands are `init`, `check`, `add-area`, `uninstall` and
`migrate-roadmap`. There is no `run`, no `status`, and no JSON output.

What herdr does today (`apps/shell/src/lib/start-workflow.ts`) and how it gets
around the gaps:

| herdr needs | What it does today | Cost |
| --- | --- | --- |
| Start a run with inputs | Types `claude "<message>"` into an interactive shell | Refuses `` ` $ " \ ! ``, so writes context to `~/.config/herdr-app/sustell-context-<owner>-<repo>-<n>.md`. Two starts on one PR overwrite each other's file (brief 27 blocker) |
| Know which run is which | Lists `terminals()` before and after `tab.new` and compares | Guesswork; `run()` returns null |
| Progress | `agents()` status: `working`/`blocked`/`done`/`idle` | Coarse; nothing about item, task or verdict |
| Is the repo set up? | Checks that each `requires: ["skill:x"]` file exists | Re-implements a doctor |
| Choose the agent | `agent-programs.ts`: claude or copilot, with each one's deny-tool flags | msg skills cannot run under Copilot; `programsForSkill` refuses them |
| Results | None | The user reads the run log |

herdr's planned SDLC panel (its prompt 10) leaves out
"Changes to sustell-sdlc itself, such as a `status --json`". That is the same
gap, met from the other side.

herdr's rules (`docs/architecture-web.md`, rules 17, 18 and 26) allow external
tools only in visible tabs, never through `exec`. So herdr wants a foreground
command it can start in a tab and then watch through files. It does not want a
service.

## What sustell-sdlc does that applies

Seven ideas carry over. Each is listed with its source.

1. **The model writes; the harness acts.** Commits, pushes, pull requests and
   ticket updates are done by code. A prompt step is read-only:
   - the model replies with `<file name="…">` blocks;
   - code checks them and writes them;
   - a rejected reply gets one new turn with the reason;
   - a second rejection stops the run.

   Source: `packages/sdlc/src/workflow/prompt-step.ts`.
2. **There is no orchestrator, and files are the state.** The engine is 44
   lines (`workflow/run.ts`). Each step declares `reads` and `writes`. A step is
   due when an output is missing or an input's SHA-256 differs from its stamp.
   Stamps sit in `.stamps.json` beside the artifacts. Resuming means running the
   command again. A hand-written output with no stamp becomes the baseline and
   is never overwritten. Source: `workflow/due.ts`, `workflow/stamps.ts`.
3. **Inputs and guidance are kept apart.** AGENTS.md and the constitution are
   read but not hashed for due-ness. That lesson came from a live run (ADR 0010
   amendment): *"every applied lesson made in-flight tickets redo an approved
   spec and plan."* For msg, rule docs are guidance, and changing one must not
   undo an approved breakdown.
4. **Gates are configurable, and failures are not.** A static gate (spec, plan,
   review) can be switched off. A step's own `{gate: reason}` always stops.
   ADR 0005: *"YOLO skips approvals, not failures."*
5. **The model proposes, code counts, and a person decides** (ADRs 0018–0023).
   - `init` collects facts by code: scripts, Makefile targets, CI workflows,
     agent instruction files.
   - One strong session explores with a budget of 80 tool calls.
   - Code checks the draft.
   - A person approves each command.
   - The commands are tried on a fresh worktree of the base, confined.

   Git conventions are counted from the last 400 commits and 300 merged pull
   requests. Each is shown as "37 of 50, with three real examples".
   Constitution rules carry `Evidence: path:line; 37 of 39 (probe)`. Under 75%
   agreement a rule becomes a **Split** for a person to settle. Two lessons came
   from this: probes that ship with the library made up rules (ADR 0020), and
   *"finding nothing proves nothing."*
6. **Each retry has its own shape, and the cache is respected.** ADR 0021: a
   retry is a second turn in the same session, not a new session. This cut a
   retry from about 40 credits to about 7.
7. **Prompts ship with the tool; the project owns data only.** Updating the tool
   updates every prompt. Stamps leave out the prompt, so an update does not
   re-run finished work. An old project is brought over by running `init`
   again. ADR 0023: *"No migration code."*

Three things not to copy:

- **The run log is human text, and status is read from it with a regex.**
  `livelog.ts` matches `/^([\w-]+): running/`. There is no `--json` anywhere in
  the CLI. ADR 0008 lists "Nothing on disk says what a run is doing now" as a
  gap.
- **The harness is tied to one runtime,** `@microsoft/copilot-sdk`. msg serves
  Claude Code and Codex today, and herdr also offers Copilot CLI.
- **It is not published.** It is installed as a checkout plus `npm link`. msg is
  already on npm, which is an advantage.

## What msg as a harness looks like

### 1. Split the content from the control

Keep the conversations as skills, because they need a person in the session:
`msg-brainstorm`, `msg-grill-me`, `msg-write-prompt`, the intake of
`msg-autopilot`, `msg-docs-adapt`, and `msg-roadmap-plan-item` when someone is
watching.

Move every unattended loop into code, as `msg run`. The 405-line skill becomes
a short skill that writes the brief and then calls `msg run <brief>`. The
loop's rules become code:

- step order;
- tier escalation;
- the three-failure stop;
- running checks once;
- committing;
- the clean-up's "only removes" check, which is a `git diff --numstat` test,
  not a request to the model.

Each role keeps a prompt file, which the engine loads. The four role agents
become prompts that the engine starts, rather than agent definitions installed
into `.claude/agents/`.

### 2. A runner port, not one SDK

msg cannot pick one runtime the way sustell-sdlc did. One interface with one
adapter per agent program:

```ts
interface Runner {
  name: 'claude' | 'codex' | 'copilot';
  run(session: {
    prompt: string;              // the role prompt plus the task's inputs
    cwd: string;
    model: string;               // from the tier
    access: 'read' | 'edit';     // from the role
    resume?: string;             // same session, for a retry (ADR 0021)
    output?: JsonSchema;         // a verdict, when the role returns one
  }): AsyncIterable<RunnerEvent>; // text, tool call, usage, result
}
```

The first adapters drive each program's headless mode:

- `claude -p --output-format stream-json`;
- `codex exec --json`;
- `copilot -p`.

Each one maps that program's own tool-deny and permission flags. herdr's
`agent-programs.ts` already keeps a table of them. The table moves into msg, so
herdr no longer has to own it.

Running the CLIs rather than their SDKs keeps msg free of model dependencies
and keeps each user's own sign-in. The cost is parsing each program's event
format. A spike should check that every adapter can report usage and resume a
session.

### 3. Steps with declared reads and writes, stamped by hash

The same contract as sustell-sdlc, with msg's units: an item's planning, its
breakdown, its review, each task, and its clean-up.

```ts
interface Step {
  name: string;
  reads: string[];     // inputs: hashed, a change makes the step due
  guides: string[];    // rule docs, AGENTS.md: read, never hashed
  writes: string[];    // a missing output makes the step due
  gate?: boolean;
  due?(ctx): boolean;  // e.g. "the item has an open task"
  run(ctx): Promise<void | { gate: string }>;
}
```

Task progress stays where msg keeps it already: the ticked boxes of the task
files, and one commit per task. The brief is an input of the run. If someone
edits it between items, for example to add item 51, the next pass sees the new
hash and plans the new scope. That gives scope changes during a run a defined
path.

### 4. Run state that is meant to be read

```
.msg/runs/<run-id>/
  run.json        # schemaVersion, brief, target branch, runner, status, pid, current step
  events.jsonl    # one JSON object per line, append only
  sessions/       # one file per agent session: prompt, tool calls, usage
```

- `events.jsonl` replaces the run log as the record. Its kinds are the run
  log's kinds, typed: `decision`, `blocker`, `skipped`, `task`, `note`,
  `extra`, `person`, `cleanup`, `removed`, `kept`, plus `step.start`,
  `step.end`, `session.usage` and `run.end`.
- The `## Run log` section of the brief is **rendered from the events**. People
  still read it in the brief, and nothing parses it.
- Cost and time are recorded per step from the start. A later exploration 01
  becomes one query.
- Verdicts are JSON checked against a schema:
  `{criteria: [{id, pass, evidence}], notes: [], extras: []}`. A reply that
  does not parse gets one more turn. A reject is decided by code: a failed
  criterion, or a broken guardrail. That makes exploration 01's lever 3 a rule
  the model cannot get around.

### 5. A CLI contract for other programs

| Command | What it does | For herdr |
| --- | --- | --- |
| `msg run <brief> [--runner claude\|codex\|copilot] [--gates …\|--yolo] [--json]` | Runs, or resumes, until a gate or the end | The workflow button. Started in a visible tab, as herdr's rules require |
| `msg brief new --inputs <file\|->` | Writes a brief from JSON on stdin or a file | Replaces shell-quoted first messages and shared context files |
| `msg status [<run-id>] --json` | State of one run or all runs | The panel's rows |
| `msg stop <run-id>` | Stops after the current session and records `run.end` | A stop button |
| `msg doctor --json` | Checks setup: version drift, checks found and tried, runners installed | Replaces `requires: ["skill:x"]` |
| `msg runners --json` | Installed runners and what each can do | Replaces `knownAgents()` plus `programsForSkill` |

- Exit codes are fixed: 0 for done or a gate, 1 for a run that stopped on a
  failure, 2 for a usage error. msg already uses these.
- Every JSON shape carries `schemaVersion`.
- Prompt text never goes through argv.
- `run` prints a one-line handle first (`run <id> started`), and with `--json`
  it streams events to stdout. A program that starts it in a terminal can then
  find the run without comparing terminal lists.

### 6. Updates: msg owns the prompts, the project owns overrides and data

- The prompts for the unattended steps are loaded from the installed package at
  run time, not copied. Updating msg updates the run.
- `project.yml` pins `msg_version`. `msg doctor` warns when the installed CLI
  differs, and when `scripts/roadmap-sync.mjs` differs from the copy msg ships.
  That keeps the vendored engine for projects that want no dependency, but makes
  its drift visible.
- **A supported place to override.** `.msg/prompts/<role>.md` is appended to
  that role's prompt, and `.msg/guardrails.md` is passed to every session, so
  each brief no longer copies it. herdr's "Lean rules" would move there, out of
  CLAUDE.md, where they now compete with the msg block.
- Stamps leave out the prompt version, as in sustell-sdlc, so an update never
  undoes approved work. Events record it, so a run can be explained afterwards.

### 7. Learning the repository's standards

Use sustell-sdlc's order: code collects, the model proposes, code checks, a
person decides.

1. **Checks** (`msg init`, then `msg doctor --fresh`). Read `package.json`
   scripts, Makefile targets and CI workflows. Propose `autopilot.checks`, try
   each one in a clean worktree, and write only those that pass and that a
   person accepted. This removes the hand-written "Where things stand" check
   lists from every brief.
2. **Conventions.** Count commit subjects and branch names in `git log`. Show
   "37 of 50, e.g. …" and ask a person to confirm each. `msg-commit` and the
   branch naming read the result rather than a guess.
3. **What counts as code.** Write it into `project.yml` from the source layout,
   rather than hard-coding it in `branch-guard-pre.sh`.
4. **Rules with evidence.** A step that proposes rules for each area doc. Each
   rule carries `Evidence: path:line; N of M`, counted by code from a probe the
   model named. Under 75% agreement the rule becomes a Split for a person.
   `msg-docs-adapt` then becomes the way to settle the Splits, not to invent
   rules. This is the largest piece and needs its own exploration. ADR 0020's
   lesson applies from the start: ship no library-specific probes.

### 8. Autopilot levers become code

Exploration 01's levers, moved from asking the model to enforcing in code:

| Lever (01) | As a harness |
| --- | --- |
| 1–2 Documentation tasks held to their criteria, one round | `Kind: documentation` has a round limit in the step, not a sentence in a prompt |
| 3 Reject only for a failed criterion or a broken guardrail | Decided by code from the verdict JSON |
| 4 The test script only for what a person must see | Steps tagged `(manual)` go to `person` events; others are not written |
| 5 Run checks once and keep reports short | The engine runs checks once and passes the output on; agents reply in a schema |
| 6 The verifier's tier | Code picks it: the task's own tier first, one above after a reject |
| 7 Keep the breakdown review | A step with its own gate |

## A path in stages

Each stage is useful by itself and stops where a later one can start.

1. **The contract, with no new engine.** Write the verdict schema into
   `msg-verifier`. Have `msg-autopilot` also write `.msg/runs/<id>/events.jsonl`
   alongside the run log. Add `msg status --json` and `msg doctor --json`,
   which read those files and `project.yml`. herdr can build its panel on this
   now.
2. **`msg run` with the Claude runner.** Rebuild the autopilot loop as steps
   over stamps. `msg-autopilot` keeps its intake and calls `msg run`. Check it
   against a herdr brief, comparing time and tokens with exploration 01.
3. **`init` learns checks and conventions,** and tries the commands in a clean
   worktree.
4. **Codex and Copilot runners,** so herdr's agent choice also applies to
   autopilot runs.
5. **Rules with evidence,** after an exploration of its own.

## Open questions

- **CLI headless mode or SDKs?** The Claude Agent SDK and the Codex SDK give
  typed events and resume. The CLIs keep msg free of dependencies and use each
  user's own sign-in. A spike on one task should decide.
- **Sandbox.** sustell-sdlc treats Bubblewrap as the real boundary and its regex
  policy as best effort. msg runs on macOS too. It could rely on each runner's
  permission modes plus msg's own hooks, or confine only on Linux.
- **One working tree or a worktree for each item?** Today every agent shares one
  tree, so tasks run in series. Worktrees for each item would let the breakdown's
  waves run in parallel, but sustell-sdlc found that a fresh worktree lacks
  gitignored generated files (ADR 0009).
- **Build on sustell-sdlc's harness package instead?** It is private, tied to
  Copilot, and shaped by tickets and pull requests. msg is public and serves
  several agents. Sharing ideas looks better than sharing code, but this should
  be decided on purpose.
- **Does `plan-item` stay a skill or become a step?** It runs unattended inside
  autopilot and as a conversation outside it. As a step it would be a prompt
  file and a writes list. As a skill it keeps its own questions.

## Limits of this exploration

- Nothing was spiked. The runner interface, the event list and the command
  table are proposals.
- The herdr pain points come from its run logs and code, read on 2026-12-18.
  Nobody was asked about them.
- The sustell-sdlc lessons come from its ADRs and code at `ebe2976`. They were
  measured on Copilot, and some costs (cache hits, retry prices) may differ on
  Claude or Codex.

## Findings

- msg's unattended run is a 405-line prose program executed by the model, and
  the model has to re-read it because its context gets summarised. The run's
  costs and drift in exploration 01 and herdr's logs come from that.
- sustell-sdlc made the same move from skills to an engine. Its core ideas carry
  over to msg:
  - the model writes and the harness acts;
  - each step declares what it reads and writes, stamped by hash;
  - guidance is not hashed;
  - YOLO skips approvals, not failures;
  - code counts and the model proposes.
- herdr has no handle on a run. It types quoted prompts into a shell, hides
  context in shared files, and compares terminal lists to find the run. A
  `msg run` that prints a run id, plus `.msg/runs/<id>/events.jsonl` and
  `msg status --json`, removes all three workarounds.
- The cheapest first step is a contract, not an engine: a verdict schema, an
  event file next to the run log, and `status`/`doctor` with JSON output.
- To handle updates, the run's prompts should load from the package, and
  overrides need a supported place, so that projects stop editing what msg
  owns.
- Learning standards starts with checks and conventions, which code can count
  and try. Rules with evidence are the big gain and need an exploration of their
  own.
