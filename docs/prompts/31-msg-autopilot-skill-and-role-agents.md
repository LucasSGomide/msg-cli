# Goal: Ship the unattended roadmap run as a product feature — a `msg-autopilot` skill that orchestrates, three role agents that implement, verify and review, and a model tier on every task

**Status:** executed on 2026-12-05
**Rating:** —

## Context

Today msg scaffolds the planning half of the workflow: skills that record
requirements, plan a roadmap item, break it into tasks and review the
breakdown, plus the hooks and the sync engine that keep the record honest.
Building the tasks is left to whoever sits at the keyboard.

Over three runs in another project, the building half was driven by hand-written
prompts of about four hundred lines each. One session acted as orchestrator:
it planned each roadmap item, had a fresh sub-agent review the breakdown, had a
fresh sub-agent implement each task, checked the result itself, committed, and
moved on, with nobody watching. It worked, and most of every prompt was the
same twenty rules written out again. This change moves those rules into the
product, so that a run needs a short brief instead of a long prompt.

**The design to build**

The user asked whether this should be a skill or an orchestrating agent. Build
both, each for the job it fits:

- **The orchestrator is a skill, `msg-autopilot`, run by the main session.** A
  sub-agent cannot do this job: in Claude Code a sub-agent cannot spawn other
  sub-agents, the user cannot watch or steer it, and it cannot ask the one
  question a run has. A skill is also the one thing both harnesses share.
- **The workers are role agents with a fixed brief, a tool limit and a default
  model:** `msg-implementer`, `msg-verifier` and `msg-breakdown-reviewer`. A
  role written once is the same on every task, where a brief retyped by the
  orchestrator drifts.
- **What a command can decide is not left to a prompt.** The project's check
  commands, the model for each tier and the way a run ends are data in
  `project.yml`. The hooks stay the hard stops.
- **Everything a run decides goes to disk.** A run takes hours and the
  session's context is summarised along the way, so the run's state lives in a
  run log, not in the conversation.

**The loop the skill runs, as it was tested**

For each roadmap item in the brief, in order:

1. Read the rule docs and whatever design reference the brief names.
2. Record the requirements with `msg-pre-roadmap`, then write the item with
   `msg-roadmap-plan-item`, both unattended.
3. Change any rule doc the item would break, before the code that breaks it.
4. Create the item's branch and commit the planning as one commit.
5. Break the item down with `msg-roadmap-task-breakdown`, unattended.
6. Spawn `msg-breakdown-reviewer`. Run the sync, commit the breakdown.
7. For each task, in dependency order: spawn `msg-implementer` at the task's
   tier, run the project's checks yourself, spawn `msg-verifier`, and commit
   the task.
8. Run the sync and the check, and move to the next item.

Then end the run as the brief says, and report.

**What the tested runs taught, which the skill and the agents must carry**

- A sub-agent knows only what its brief says. Guardrails are passed to it word
  for word, never summarised.
- All agents share one working tree, so one implementer runs at a time.
- The orchestrator creates the item's branch before the first implementer
  starts. The branch guard blocks every code edit until it has seen the
  session create one, a sub-agent's edit included, and it recognises
  `git checkout -b <name>` with nothing between `checkout` and `-b`.
- The implementer makes no commit and changes no git state. The orchestrator
  commits, after it has run the checks itself and read the results.
- The reviewer of a breakdown is not given the orchestrator's reasoning for
  the slices. The verifier of a task is not given the implementer's report. An
  agent handed a conclusion tends to hand it back confirmed.
- A test-script step states a result that stays true as later tasks land:
  "exits 0 and every test passes", never a count of tests.
- When the same task still fails after two fixes, the run stops. Later items
  build on it.
- The interview skills must not wait. Every answer the orchestrator gives in
  the user's place is recorded and reported.
- A blocker is settled from a terminal or published documentation where that
  is possible. Otherwise the orchestrator takes the fallback the blocker
  names, or the simplest option, and records it.
- The user of the tested runs chose to keep checks that need a person out of
  the task files, and to get them as one list in the final report.

Read before changing anything: `src/core/harness.ts`, `src/core/scaffold.ts`,
`src/core/plan.ts`, `src/core/manifest.ts`, `src/core/gitignore.ts`,
`src/core/templates.ts`, `src/commands/init.ts`, `src/commands/uninstall.ts`,
`src/commands/check.ts`, `templates/scripts/roadmap-sync.mjs`,
`templates/project/claude-block.md`, every `templates/skills/msg-roadmap-*`
skill, `templates/skills/msg-pre-roadmap/SKILL.md`,
`templates/skills/msg-commit/SKILL.md`,
`templates/skills/msg-write-prompt/SKILL.md`, and prompts 26 and 28 in this
folder, which introduced the waves and the harness boundary this change
builds on.

## Constraints

1. **One entry point.** Add the skill `msg-autopilot` under
   `templates/skills/`. It is invoked three ways: with the path of a brief,
   which runs it; with roadmap item numbers that are already planned, which
   skips steps 2 to 4 of the loop for them; and with nothing, which starts the
   intake of constraint 3. The skill says in its first lines that it runs in
   the main session and never inside a sub-agent.

2. **The skill stays short enough to survive a long run.** It holds the loop,
   the stop rules and pointers. The role briefs live in the agents, and the
   brief template lives in a file beside `SKILL.md`. The skill tells the
   orchestrator to read `SKILL.md` and the brief again at the start of every
   item, because its context will have been summarised by then.

3. **The brief is a prompt file.** A run is described by one file under
   `docs/prompts/`, numbered and headed as `msg-write-prompt` does it, so the
   Status and Rating rules there apply. Its sections, in a template the skill
   ships: the goal; the scope, as an ordered list of features with the
   behaviour already decided for each; "Where things stand", facts with the
   date they were checked; "Guardrails", the project's own limits, which are
   passed to every sub-agent word for word; "Fixed answers", what the
   interview skills are to be answered with; "Ending"; and "Not in this run".
   With no brief, the skill asks its questions once, at the start, writes the
   brief, gets one approval, and asks nothing more until the run's last line.
   A guardrail is prose. The skill gives three examples of the kind and does
   not ship them as defaults: a command-line tool that may only read, a
   program that must not be started because a person has to watch it, and
   folders outside the repository that must not be written.

4. **Role agents come from one source.** Add `templates/agents/` with one file
   per role: `msg-implementer.md`, `msg-verifier.md` and
   `msg-breakdown-reviewer.md`. Extend the harness adapter with where a role
   lands in that harness. For Claude Code that is a sub-agent definition under
   `.claude/agents/`. Settle the rest from the current official documentation
   of each harness, not from this prompt: the frontmatter fields a definition
   takes, how a tool limit and a model are named, whether the caller can
   override the model when it spawns, and what Codex offers in place of a
   project sub-agent. Where a harness has no project sub-agents, the same role
   text is installed as a reference file inside the `msg-autopilot` skill
   folder, and the skill passes it as the brief of an agent it creates on the
   fly, or runs the role itself where the harness cannot spawn at all. Add no
   `if (harness === …)` outside the adapter.

5. **msg owns the role agents as it owns the skills.** Anything named `msg-*`
   in a harness's agent folder tracks the installed CLI: `init` replaces a
   drifted one and reports it `updated (ours)`, `uninstall` removes it, and an
   agent under another name is the user's and is never touched. `msg check`,
   the `.gitignore` step and the uninstall plan all learn the new paths. The
   skill and the agents need the roadmap, so `msg-autopilot` is not a portable
   skill: the `skills-only` shape does not offer it and installs no agent.

6. **What each role may do.**
   - `msg-implementer` reads its task file and everything the file's
     references link, writes the test for each acceptance criterion before
     the code, runs the project's checks, ticks a box only when a passing test
     backs it, writes its section of the item's `test-script.md`, and reports
     what it ran with the results. It makes no commit, changes no git state,
     and edits nothing outside its task's scope.
   - `msg-verifier` gets the task file and the diff and nothing else. It may
     read and run commands; it may not edit. For each criterion it finds the
     test that backs it and says whether that test would fail without the
     change. It also reports a ticked box with no test behind it, a change
     outside the task, and a broken rule from the rule docs. It answers with a
     verdict per criterion and never with a fix.
   - `msg-breakdown-reviewer` runs `msg-roadmap-task-review` on one item,
     applies its fixes to the task files itself and reports them. It edits
     documents only.

7. **Every task carries a tier, and a tier maps to a model.** The three tiers
   are `light`, `standard` and `heavy`. `msg-roadmap-task-breakdown` writes a
   `**Tier:**` line in each task's header with one line of why, from a rubric
   the skill states: `light` is mechanical work with no decision left in it,
   such as a data file, a rename or a document; `heavy` is work that crosses
   areas, sets a pattern others will copy, touches security or concurrency, or
   still has an open blocker; everything else is `standard`.
   `msg-roadmap-task-review` checks the tier as it checks the test level. A
   task file with no tier is `standard`, so an existing breakdown keeps
   working. The sync engine and `roadmap-check` accept the new header line and
   derive nothing from it; prove that with a golden fixture.

8. **`project.yml` holds the choices, and stays hand-editable.** Add one
   optional top-level block, `autopilot`, with: the model for each tier, per
   harness; the commands that must pass before a task is committed; how a run
   ends; and where checks that need a person go. A project with no block gets
   the defaults, and nothing rewrites or reformats a manifest to add it.
   `msg check` reports a block it cannot read. Keep the default model for each
   tier in one place in the source. For Claude Code use the aliases the
   harness accepts for its small, middle and large model, so a default does
   not go stale with a model's version. Where a harness cannot choose a model
   for a sub-agent, the tier is still recorded and the skill says it had no
   effect.

9. **How the orchestrator uses the tiers.** The orchestrator runs on the
   session's own model. It spawns the implementer on the model of the task's
   tier. The verifier runs one tier above the implementer and never below
   `standard`. The breakdown reviewer runs `heavy`. When a task fails its
   checks or its verification, a new implementer gets the failing output at
   the same tier; a second failure moves one tier up; a third stops the run.
   The run log records the tier each attempt used.

10. **The interview skills gain an unattended mode.** Add a short "When run
    unattended" section to `msg-pre-roadmap`, `msg-roadmap-plan-item`,
    `msg-roadmap-task-breakdown` and `msg-commit`. It applies only when the
    caller says in so many words that the run is unattended; a skill never
    infers it. Unattended, a skill answers each of its own questions from the
    brief, then from the repository, then with the simplest option; writes
    each answer to the run log as a decision taken in the user's place; and
    does not wait. The breakdown's slice list and the commit plan count as
    approved and are written to the run log. Attended behaviour does not
    change by one word. Reword the line in `msg-roadmap-plan-item` that says
    its research agent is "not a file under `templates/agents/`", and the line
    after it that says not to add it there, so that both stay true now that
    the folder exists: that agent stays inline, and the folder holds the three
    roles only.

11. **Three checks before a commit, cheapest first.** The implementer's own
    run of the checks. Then the orchestrator's run of the commands from
    `project.yml`, together with: `roadmap-check` passes, every box of the
    task is ticked, no step of the test script is open, and the diff holds
    nothing that belongs to another task. Then the verifier. The orchestrator
    commits only after all three, one commit per task, and runs the sync
    after any box is ticked.

12. **The run log.** The skill appends a `## Run log` section to the brief and
    writes to it as it goes: each decision taken in the user's place, each
    blocker and how it was settled, one line per task with its tier, its
    attempts and its commit, and each check that needs a person. Invoked again
    on a brief whose log is unfinished, the skill reads the log and the git
    history and carries on at the first task without a commit. It never redoes
    a committed task.

13. **Checks that need a person.** The default for a run is that they go to
    the run log and the final report and into no task file: every box an
    autopilot run writes is one a terminal can prove. The other setting keeps
    today's `(manual)` boxes. Attended use of the breakdown skill keeps
    `(manual)` as it is.

14. **How a run ends.** The default leaves the stack of branches unmerged and
    pushes nothing. The other setting commits what is left with `msg-commit`,
    then moves the target branch forward to the last branch with a
    fast-forward merge only, and stops with what the acceptance hook printed
    if the hook refuses. No setting pushes, opens a pull request, deletes a
    branch or retires a breakdown. The last line of a run is the Status update
    and the rating question that `msg-write-prompt` describes.

15. **When a run stops early.** Only for these: the third failure of one
    task; a tool the work cannot go on without; a hook that refuses an action
    where the honest fix is not obvious. The skill never works around a hook,
    never ticks a box for work that does not exist, and never unticks,
    rewrites or deletes a ticked box.

16. **One task at a time.** The waves that the breakdown plans stay a plan.
    The skill runs tasks one after another in dependency order and says why:
    the agents share one working tree.

17. **Write the skill and the agents as the existing skills are written.**
    Short sentences and plain words. Each rule keeps one line of why.
    Harness-specific names go through the adapter's text rendering, as the
    skill references do today, and no template names a tool that only one
    harness has.

18. **Nothing from the project where this was tested.** Its name, its
    repositories, its issue tracker and its tools appear nowhere in this
    repository. If the user gives you the path of that project, read its three
    run prompts as a worked example and copy no detail of it.

19. **Tests.** Unit tests for the adapter's agent paths and rendering, for
    reading the `autopilot` block with and without it, and for the tier
    defaults. Integration tests that `init` installs the skill and the agents
    for each harness and for both, that a second `init` reports them kept or
    updated correctly, that `uninstall` removes exactly them, and that a
    user's own agent survives both. The packed package contains
    `templates/agents/`. The skills test and the docs test know the new skill.
    Run the whole suite, the type check and the build before each commit.

20. **Documentation.** Add the agents and the skill to the README's table of
    what is installed, and a section "Unattended runs" that explains in order:
    writing a brief, starting a run, what the run log holds, how to resume,
    the tiers and how to change a model, and the two endings. Add a short
    paragraph to `templates/project/claude-block.md`, so an installed project
    says the skill exists and that it runs in the main session.

21. **This repository's own rules.** Work on one branch,
    `feat/31-msg-autopilot`, created before the first code edit. Commit in
    this order, each commit green on its own: the adapter and the scaffolding
    of agents with their tests; the tier in the breakdown and review skills
    with the engine fixture; the `autopilot` block in the manifest and in
    `msg check`; the unattended mode of the four skills; the `msg-autopilot`
    skill with its brief template; the documentation. Do not land the branch;
    the user approves that. Leave `docs/prompts/30-…` and any other
    uncommitted work that is not yours alone.

22. **The intake starts from a bare idea.** The user's goal is to share an
    idea, refine it in conversation, and then let the run go on alone. So
    the intake of constraint 3 is not a form: it runs `msg-brainstorm` on
    the idea, then `msg-grill-me` to settle what kind of application it is
    (web, desktop, front end, back end, API, command line…), its stack, and
    each feature's behaviour in enough detail that the unattended interview
    skills can answer from the brief alone. Then it writes the brief and
    gets the one approval. The intake writes only the brief. It does not
    run `msg-docs-adapt` or add areas: where the rule docs are stubs or
    name a different stack, it says so once, records it under "Where
    things stand", and recommends running `msg-docs-adapt` before the run.
    When the repository holds no application code yet, the first scope
    entry is a foundation item: the framework scaffold, the test runner,
    and the check commands. Until the task that creates a check command is
    committed, that command is skipped and the skip is logged.

Not in this change: running a wave's tasks in parallel in separate worktrees;
shipping the orchestrator a second time as a main-session agent for runs with
no person present at the start; a `msg run` command in the CLI; limits on cost
or time; rewriting the task files of existing projects to add a tier.

## Output

One branch, `feat/31-msg-autopilot`, with the six commits of constraint 21 and
every test passing.

Then a report in chat:

- what each harness's documentation said about project sub-agents, tool
  limits and model choice, with the page you read, and what you built for a
  harness that lacks one of them;
- the files added and changed, by commit;
- the defaults you chose: the model for each tier in each harness, the check
  commands, the ending, and where checks that need a person go;
- the full text of the `msg-autopilot` skill's loop, so the user can compare
  it with the runs it came from;
- anything you could not settle, and what you did in its place.
