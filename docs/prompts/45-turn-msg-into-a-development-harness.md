# Goal: Turn msg into a development harness: start a project, then plan, design, build and fix it through resumable workflows, on four standards docs and lean TDD

**Status:** executed on 2026-12-28
**Rating:** —

Run it in a main session, not through `/msg-autopilot`: "Read
`docs/prompts/45-turn-msg-into-a-development-harness.md` and execute it."

## Context

### What this run is

msg is a command-line tool and a Claude Code plugin for planning and building
software with agents. This run turns it into a **harness**: one tool that takes
a person from "I have an idea" to merged, tested code, and that they can stop
and pick up at any step.

You work alone and freely. Nobody answers questions during the run. You choose
the order, the architecture and the way of working, and you close every gap
this prompt leaves open. Tokens are not the constraint: use sub-agents and
multi-agent workflows wherever they make the result better or faster. The user
asked for this in so many words, so that opt-in is given. The result is judged
on whether the harness works when a person uses it, not on how much was
written.

### Where msg stands

- **Brief 41** (`docs/prompts/41-homes-for-msg.md`) moved the planning state
  out of the code repository into **homes**: git repositories of the user's own
  under `~/msg` (or `$MSG_HOMES`), one project folder per code repository. The
  CLI has `init`, `set-remote`, `add-repo`, `homes`, `where`, `context`, `sync`,
  `check` and `status`. The README describes each.
- **Brief 43** (`docs/prompts/43-msg-as-a-claude-code-plugin.md`, executed on
  2026-12-26) packaged 18 skills, 5 agents and the hooks as a plugin under
  `plugin/`, and rewrote them to read and write the project folder in a home.
  Its work is roadmap items 10 to 17, a stack of eight unmerged branches on top
  of `msg-cli-v1`. The top of the stack is
  `docs/17-install-and-move-off-the-old-copy`.
- **That plugin has never run in a real session.** Brief 43 forbade every
  `claude` command, so its run log ends with checks left for a person. It also
  holds verifier notes on real defects, for example in how `/msg:autopilot`
  resumes. Read its `## Run log` (the `person` and `note` lines) and its
  `## Nice to haves` before you plan.
- **Two explorations are your own earlier thinking on this.** Read both in
  full:
  - `docs/explorations/02-msg-as-a-harness.md` compares msg with another harness
    and proposes a code engine: `msg run`, steps with declared reads and
    writes stamped by hash, run state in files, a runner per agent program,
    and standards learned from the repository.
  - `docs/explorations/01-where-an-autopilot-run-spends-its-time.md` measured
    a run: 41% of the agent time changed nothing that was built. Most of it
    went to README tasks and to rejections for a sentence with no test.

### The vision

This is the user's, point by point. It is the must-have. Where a point is
open, "Gaps you close" says so.

**1. Start.** The user creates a home, then either links a repository that
exists or starts a new project.

**2. A new project** starts in one of two ways: **opinionated** or **empty**.

- msg still asks what the project is: an API, a web or app front end, or both;
  whether it has sign-in; and which database.
- The opinionated start carries the user's standard way of working:
  - infrastructure is **SST on AWS**, as in the reference project;
  - the code standards are those of the reference project;
  - the database is offered as a choice: **Neon Postgres**, as in the reference
    project, or **DynamoDB**.
- msg writes the **standards**, not the code. It fills the four standards docs
  in for the choices made. The first roadmap item of the project then builds
  the working repository from those docs, test first, like any other item. msg
  ships no code templates.

**3. Four standards docs, not eight.** Today a project can hold
`architecture-api`, `architecture-web`, `auth`, `design`, `naming`, `stack-api`,
`stack-web` and `requirements`. That is too much to read and to keep true. A
project has four standards docs, and nothing is split by API and web:

- **naming**,
- **architecture**,
- **stack**,
- **design**.

Each covers the whole project. Sign-in, testing, infrastructure and the
database are parts of those four, not documents of their own.

**4. Workflows.**

- **Idea to implementation, end to end.** In order:
  1. an interview to understand the idea;
  2. a UI design, when the idea has a screen;
  3. the user validates the design;
  4. the rules and the work to code are inferred from the validated design;
  5. gaps are validated with the user;
  6. the idea becomes a roadmap item and its tasks;
  7. the tasks are built.
- **Each step also runs alone:** ideation (which produces user needs and
  functional requirements), design generation, roadmap item creation, task
  generation. Every step works the same inside the end-to-end flow and when
  the user runs it by hand.
- **Designs replace wireframes.** msg no longer draws wireframes. A design is a
  Claude artifact. It is always simple: components only, never interactive. The
  project's design doc is its source of rules and information. The artifact is
  linked from the planning documents that depend on it.
- **A task file holds three things:** context, acceptance criteria and
  references. The "Technical details" and "User experience" sections are gone.
- **Fix.** For work the user is validating after a full run. It works on the
  feature branch that is already there and creates no new one. It takes what
  the user reports, checks the problem, proposes a solution when the user gave
  none, and does the work.
- **Hotfix.** It works like a fix, but branches from the main branch into a
  hotfix branch, and ends by merging straight into the main branch or by
  opening a pull request to it. A test is always added or updated to cover the
  scenario, so it cannot come back unseen.
- **Stop and pick up.** Any workflow can be stopped and continued from where it
  stopped.
- **Tasks are history.** Task folders are no longer deleted once their item
  ships. They live in the home, outside the code, so they stay as the record.
- **Project improvement.** A workflow that goes through the project's documents
  and its code, improves the documentation, and removes redundancy,
  contradictions and standards that no longer hold. The user starts it by
  hand. Nothing starts it automatically.

**5. Coding and testing.** Work is test first (TDD) and follows the project's
standards. Tests are as lean as they can be while proving behaviour and the
critical business rules. Not written: tests with no meaning, tests of
documentation or wording, tests that repeat another test, and tests that
provoke an error the application does not actually handle.

### Decisions the user already made

Asked on 2026-12-27, before this prompt was written:

- **Real sessions are allowed, headless only.** You may run
  `claude -p --plugin-dir plugin/` against throwaway repositories and a
  temporary homes folder, to prove what you build. Constraints 4 to 7 hold the
  limits.
- **How far "harness" goes is yours to decide.** The vision above is the
  must-have. Build control flow in code wherever that makes a workflow
  resumable or reliable, and keep it in skill text where a person is in the
  conversation. Exploration 02 is input, not an order. Justify each choice of
  code against text in the report.
- **Standards, then a first item.** As point 2 says: msg writes the standards
  docs, and the workflow builds the scaffold.

### What to read

Read these yourself. The notes below say what to look for, not what to copy.

**The reference project, `~/dev/personal/financial-tracker`** (read only). It
is the source of the opinionated standards.

- A pnpm workspace with `packages/api` and `packages/web`, driven by a
  `Makefile`.
- One `sst.config.ts`: an HTTP API gateway with a JWT authorizer in front of
  one Lambda, a static site for the web app, a Cognito user pool, a cron job,
  secrets, and two stages on two AWS accounts.
- Postgres on Neon through Drizzle, with a pooled URL for the Lambdas and a
  direct URL for migrations. Postgres in Docker for local work.
- The API is NestJS on Fastify with CQRS, in layers: domain, application,
  infrastructure, entry point, config. Four domain errors map to four HTTP
  statuses. The web client is generated from the API's OpenAPI file.
- The web app is React with Vite, TanStack Router and Query, Tailwind, owned
  shadcn components, and one folder per feature.
- Strict TypeScript, Prettier, and oxlint rules that enforce the layers. Files
  are named `kebab-case.<purpose>.ts` from a closed list of suffixes. Tests sit
  beside their source.
- Its `docs/` holds the eight documents the user finds too many, about 2,900
  lines with its runbook. The stack docs list "gotchas" that a scaffold breaks
  without, for example: SST must point at the compiled API, never at
  TypeScript source; never migrate through the Neon pooler; one route per verb,
  or the authorizer answers a preflight with 401.
- **It has no DynamoDB.** That option has no reference: you research it and
  write it, and you say in the standards that it is not yet proven by a
  project.
- **Its testing rule conflicts with point 5.** Its architecture doc says
  everything is tested, with a fixed tier per file role. Point 5 wins.
- Leave out what is that project's own: its bot integration, its design
  system's brand, its domain glossary, its locale, its budget and its AWS
  profile names. Turn into choices what differs by project: the app name, the
  region, the stages.

**A private harness.** Take ideas, never text, names or code. Exploration 02
already lists the ideas that carry over.

**Outside this machine.** Research before you design, and record what you took
and from where. Check that each source still exists and is current:

- Anthropic's documentation for Claude Code: plugins, skills, sub-agents,
  hooks, headless mode, permissions and settings. Check every flag and file
  format against it. Do not write them from memory.
- Anthropic's engineering writing on building agents, on context engineering,
  on harnesses for long-running work, and on writing prompts for current
  models.
- Other agentic development frameworks, for how they shape specs, tasks, state
  and resumption: GitHub Spec Kit, BMAD-METHOD, OpenSpec, Superpowers, Agent
  OS, Kiro's specs. Take ideas that serve the vision. Add nothing because
  another tool has it.

### Gaps you close

Each of these is open. Decide it, with the smallest answer that fully serves
the vision, and log the decision with its reason.

**Starting a project**

1. The commands. Today `msg add-repo <path>` covers both an existing and a new
   repository, with `--new`, `--shape`, `--auth` and `--seed`. Decide how
   "link" and "start new" look, whether msg creates the folder and the git
   repository of a new project, and what `add-repo` becomes. Breaking changes
   are allowed on `msg-cli-v1`.
2. What "empty" gives: which files a project has when the user wants none of
   the opinions.
3. How the answers (API, web, sign-in, database) turn into the content of four
   docs without a document per combination.
4. Where each old topic goes among the four: sign-in, testing, infrastructure,
   the database, deployment steps, the gotchas.
5. How short the four are. A person reads one in a sitting. Rules are numbered
   so they can be cited. They are rules and decisions, not tutorials. A gotcha
   stays only when the scaffold breaks without it.
6. What becomes of the `areas` map in `project.yml`, which today names one rule
   doc per area, and of everything in the CLI and the engine that reads it.
7. How a project that already holds the old documents gets to the four. The
   improvement workflow may be the way.

**Planning**

8. Where user needs and functional requirements live. The user counts
   `requirements` among the documents that are too many, and ideation still
   produces needs and requirements. Keep them traceable from a roadmap item,
   by stable ids.
9. The roadmap item's shape, now that a task has no technical section. What a
   task needs beyond its own three sections is reached through its references.
10. What becomes of the other artifacts the item carries today: the API
    contract and the sequence diagrams. Nothing is generated that no later
    step reads.
11. The skill set. Decide what each of the 18 skills becomes: kept, merged,
    renamed or removed. `wireframes` is removed. Fewer, clearer skills, named
    after the workflows, beat a long list.

**Design**

12. How the design step makes the artifact and where its link is recorded.
    Decide what happens when the artifacts connector is not there, for example
    a static HTML file in the item's folder.
13. How the design doc feeds the design: its tokens, its components, its
    rules. And how an item with no screen skips the step cleanly.
14. How validation works: what the user is shown, how they ask for a change,
    and what "validated" records.
15. How rules and work are inferred from a validated design, and which gaps
    are worth a question. Ask only what the design, the standards and the
    repository cannot answer.

**Building**

16. What replaces `/msg:autopilot`. Use exploration 01's findings: a task is
    sent back only for a failed criterion or a broken guardrail, checks run
    once, and documentation work is held to its criteria.
17. Where TDD and the lean-test rule live and how they are held: in the
    standards, in the agents' instructions, in the review, and in code where
    code can check it, such as a red check.
18. Whether the role agents stay as they are: implementer, verifier, breakdown
    reviewer, cleaner, review agent. "Tasks are history" is about the task
    folders. It does not decide the cleaner agent.
19. What marks an item as shipped, now that nothing is retired. The
    retirement steps, markers and hooks go.

**Fix and hotfix**

20. How a fix works on an existing feature branch. The branch guard today
    refuses a code edit until it has seen this session create a branch, so a
    fix in a new session would be refused.
21. How msg knows the main branch of a project, which a hotfix needs. Brief 43
    kept "a target branch for each project" as a nice-to-have.
22. How a hotfix ends: a direct merge or a pull request, who chooses, and
    when. Both reach other people, so the person confirms.
23. Where a fix and a hotfix are recorded in the home, so the history holds
    them.

**Stopping and resuming**

24. What state a workflow keeps, where, and how the user sees where each one
    stands. `msg status` lists only half-accepted tasks today.
25. How an unattended build resumes after it stopped, including the cases
    brief 43's notes found broken.

**Improvement**

26. What the improvement workflow may change by itself and what it only
    proposes. A contradiction between a document and the code is shown with
    its evidence, and the person decides which one is right. It never changes
    code.

**msg itself**

27. How the README describes the new flow, in the order a person meets it.
28. What happens to this repository's own tests that only pin the wording of a
    skill or of the README. Point 5 applies to msg too.

### How to work

- **Plan first, on disk.** Read, research, then write your plan into this file
  under `## Plan`: the stages, in order, each with what it delivers and how you
  will prove it. Keep a `## Run log` below it and append to it as you go: each
  decision with its reason, each stage finished, each proof run and its
  result, and each thing left for a person. This run takes hours, and your
  context will be summarised. The file is the memory. Read it again at the
  start of each stage.
- **Prove the base first.** Before you build on the plugin, run the checks
  brief 43 left for a person, as far as a headless session allows: the plugin
  validates and loads, the session context arrives, the branch guard refuses
  and lets through, a skill finds the project folder and commits in the home.
  Fix what fails.
- **Each stage ends working.** A stage is done when its own checks pass and
  the workflow it adds has run end to end in at least one real headless
  session, in a throwaway project.
- **Have work checked by a fresh context.** An agent that wrote something is a
  poor judge of it. Give a verifier the task and the change, never your
  conclusion.
- **Build a sample project.** The strongest proof of the whole harness is one
  run through it: create a temporary home, start a new opinionated project,
  take one small idea through ideation, design, item and tasks, and build its
  first task. Do it at least once near the end and report honestly what
  happened. Do not deploy it.
- **Apply point 5 to your own work.** Write a test for behaviour: a command, a
  hook, an engine step, a parser. Write none for the wording of a skill.

## Constraints

1. **Start from the plugin stack.** If `msg-cli-v1` does not yet contain item
   17, branch from `docs/17-install-and-move-off-the-old-copy`. Otherwise
   branch from `msg-cli-v1`. Follow `CLAUDE.md` for version control: one
   branch per stage, stacked, named `<type>/<NN>-<slug>` after a roadmap item
   of this repository (numbers from 18), and commits as `<type>: summary`.
   Write each stage's roadmap item directly, with the criteria you will prove.
   You do not need the old skills or their interviews for it. Keep
   `make roadmap-check` passing.
2. **End with the branches left as they are.** Never merge into `main` or
   `msg-cli-v1`, never push, never open a pull request, never delete a branch,
   never publish to npm. Commit this file with its plan and run log on the
   last branch.
3. **Write only inside this repository and the system temporary folder.**
   Create or change nothing under `~/msg`, `~/.config`, `~/.ssh`,
   `~/.gitconfig` or any `~/.claude*` folder, apart from what a headless
   session records about itself. Do not run `make install-local` or
   `npm link`: to put `msg` on a `PATH`, write a wrapper in a temporary folder.
4. **Real Claude Code sessions are headless and throwaway.** Only
   `claude -p` with `--plugin-dir` pointing at this checkout's `plugin/`, in a
   repository you created in a temporary folder, with `MSG_HOMES` pointing at a
   temporary folder. `claude plugin validate plugin/` is also allowed, since it
   only reads. Never `claude plugin install`, never `claude plugin marketplace
   add`, and never an interactive session.
5. **Never pass a flag that skips permission checks.** Give a headless session
   the narrowest permissions that let it do its one job, and a limit on turns.
   Read the current documentation for the flags first.
6. **A real session never touches a real project.** Not this repository, not
   the reference project, not any other repository on this machine, and no
   real home.
7. **The automated test suite starts no agent and uses no network.** Every
   test points `HOME`, `MSG_HOMES` and `GIT_CONFIG_GLOBAL` at temporary
   locations and sets `GIT_CONFIG_NOSYSTEM`. A test that passes only on this
   machine proves nothing. Real-session proofs are scripts or steps kept
   outside `npm test`.
8. **The other repositories are read only.** Write nothing there, run none of
   their scripts, deploy nothing, and open no `.env` file. Read no other
   repository on this machine.
9. **msg is public.** Nothing that identifies a private project goes into msg:
   no names, ticket formats, internal services or copied text. From the reference project, nothing personal goes
   in either: no account or profile names, no secrets, no domain data.
10. **The network is for reading public documentation, and for a dependency
    you can justify.** No push, fetch or clone to a git remote. Never call
    `gh`, Jira or any tracker. Never call AWS, SST or Neon: nothing is
    deployed, and no cloud resource is created.
11. **An artifact you publish stays private.** You may publish one sample
    design artifact to prove the design step. Never share it or make it
    public.
12. **Do not touch this repository's own installed msg copy:** `.claude/`,
    `scripts/roadmap-sync.mjs`, the msg blocks of the `Makefile` and
    `CLAUDE.md`, `project.yml` and `.github/workflows/ci.yml`. Its hooks still
    guard this repository. The uncommitted files under `.claude/skills/`
    belong to someone else: never stage, restore or edit them.
13. **`plugin/`, `templates/`, `src/`, `test/` and the README are yours to
    change.** Move a file with `git mv`. Never keep a second copy of a skill,
    an agent, a hook or a template.
14. **Prefer no new dependency.** The CLI ships as one bundle. A new runtime
    dependency needs its reason in the run log.
15. **Keep the CLI's contract:** exit `0` for success, `1` for a refusal, `2`
    for wrong arguments; a refusal prints one `error:` line on stderr. Hooks
    are shell scripts that need `bash`, `jq`, `git` and `msg`, and stay silent
    in a repository that is not registered.
16. **The model writes; code acts, where it matters.** Anything that must hold
    every time (an order of steps, a limit on retries, a check that ran, a
    state that was recorded) is better in code than in a sentence a model must
    remember for hours. Anything a person shapes in conversation stays a
    skill.
17. **Ask a person only what a person must decide.** The workflows you build
    look facts up in the repository and the standards, and ask about real
    choices, one question at a time, with a recommended answer.
18. **Never fake a result.** Do not tick a box for work that does not exist,
    do not weaken a test to make it pass, and do not report a real-session
    proof you did not run. A stage that does not work is reported as not
    working, with what you tried.
19. **Not in this run:** switching the plugin on in the user's real settings;
    moving this repository's, the reference project's or any other project's
    documents into a home; eval suites (brief 43 keeps its decisions for a
    later brief, "brief 44"); runners for Codex or Copilot; a tracker
    integration; code templates; a public release.

## Tone

For everything a person reads, in the README, the standards docs, the skills
and the CLI's messages: direct, clear, avoiding jargon, explaining like a
teacher addressing a beginner. Short sentences. One idea each. A document says
what to do and why, and stops.

## Output

**In the repository**, on the stack of branches:

- the CLI with the new way to start: a home, then a linked repository or a new
  project, opinionated or empty, with the questions of point 2;
- the four standards docs as templates, with the variants the answers select,
  DynamoDB included and marked as not yet proven;
- the plugin with the workflows of point 4: end to end, each step alone, fix,
  hotfix and project improvement, all resumable;
- the task template with its three sections, and no wireframes anywhere;
- TDD and the lean-test rule, held where gap 17 puts them;
- whatever engine, state files and commands you decided the harness needs;
- a README that describes the new flow in the order a person meets it, and
  says how an existing project and an existing home move to it;
- this file, with `## Plan` and `## Run log`.

**The final report**, short, as the last message:

- what each stage delivered and its branch;
- every decision taken in the user's place, the 28 gaps first, each with its
  reason;
- for each choice of code against skill text, why;
- what you took from the reference project, from the private harness and from each
  outside source;
- every real-session proof: what ran, what it showed, what failed;
- what the sample project run showed, step by step;
- what still needs a person, as one list;
- what you would build next, in order of value.

Then update `Status` and ask the rating question, as `/msg-write-prompt`
describes.

## Plan

Written on 2026-12-27, after reading the two explorations, brief 43's run log,
the CLI, the engine and the plugin, and after the first research reports came
back. Eight stages. Each is a roadmap item of this repository and a branch,
stacked on the one before. The first branch starts from
`docs/17-install-and-move-off-the-old-copy`, since `msg-cli-v1` does not hold
item 17.

### The shape the run builds

- **Code is the control plane; the session does the work.** `msg` holds every
  workflow's state, order, gates, retries, checks and commits. A skill is short:
  it asks `msg next` what is due, does that one thing, and reports back with
  `msg done`. The model never decides what comes next.
- **One document per roadmap item.** `docs/roadmap/NN-slug/README.md` grows
  through the steps: problem, user needs (`UN1`…), requirements (`FR1`…),
  design, rules, work. Its `state.json`, written only by `msg`, records each
  step. Tasks stay in `docs/tasks/NN-slug/` for good.
- **Steps of a feature:** `idea` → `design` → `validate` → `item` → `tasks` →
  `build`. Each has a gate in code. A step runs the same alone or inside
  `/msg:feature`, because both end in the same `msg done`.
- **The build is a state machine in the CLI:** `msg build NN` prints the one
  action due; `msg build NN --done <action>` records it. Code creates the
  branch, runs the red check and the checks once, reads the verifier's verdict
  as JSON, decides accept or reject, ticks the boxes and makes both commits.
- **Fix and hotfix are tasks too.** A fix is one more task file in the item it
  repairs, built on the branch that is there. A hotfix is a small item of its
  own, built on a `hotfix/` branch from the target branch.

### Stages

| # | Roadmap item | Branch | Delivers | Proved by |
| --- | --- | --- | --- | --- |
| 18 | Prove the plugin in real sessions | `chore/18-prove-the-plugin-in-real-sessions` | `proofs/`: scripts that run throwaway headless sessions; fixes for what they find | The proofs themselves: load, context, guard, sub-agent context, a skill committing in the home |
| 19 | Start a project on four standards docs | `feat/19-start-a-project-on-four-standards` | The four templates with variants and the renderer; `msg link` and `msg new` with the questions, opinionated or empty; `standards`, `project` and `target` in `project.yml`, every reader updated; `add-repo` gone; tests that only pin wording removed | Tests: every combination renders, ids are unique, citations resolve, each command and refusal; a headless session in a project `msg new` made |
| 20 | Keep every workflow's state in code | `feat/20-workflow-state` | The item and task shapes, `msg item new`, `msg next`, `msg done` with gates and home commits, `msg status`, the engine without retirement, a first item seeded by `msg new`, the branch guard keyed on the target branch | Tests of each gate and command; a headless session that reads the state in its context and edits code on a feature branch in a new session |
| 21 | Plan a feature: idea, design, item, tasks | `feat/21-planning-workflows` | Skills `idea`, `design`, `item`, `tasks`, `feature`; the old planning skills and wireframes removed; the design as a static file and an artifact | Headless sessions: each step alone, then `/msg:feature` stopped and picked up; one private artifact |
| 22 | Build tasks through a state machine | `feat/22-build` | `msg build`, the red check, verdicts as JSON, commits by code; agents rewritten; `/msg:build`; autopilot removed | Tests of the machine with fake commands; a headless build of a real task, stopped and resumed |
| 23 | Fix and hotfix | `feat/23-fix-and-hotfix` | `msg fix new`, `msg hotfix new`, `msg ship`; skills `fix`, `hotfix` | Tests; one headless fix and one headless hotfix |
| 24 | Improve a project's documents | `feat/24-improve` | `msg check` lints the standards; skill `improve`, which also brings old documents to the four | Tests; one headless run on a project with a planted contradiction |
| 25 | Describe the flow and prove it on a sample project | `docs/25-readme-and-sample-run` | The README in the order a person meets it; the review skills on the new keys; the sample project run; this file | `proofs/sample.sh` end to end; `npm test`, typecheck, format, build |

Before each stage: read this plan and the run log again. After each stage: the
checks (`npm run typecheck`, `npm run format:check`, `npm run build`,
`npm test`, `make roadmap-check`), a review by a fresh context, the headless
proof, then the commit.

## Run log

Started 2026-12-27 on `docs/17-install-and-move-off-the-old-copy`.

- uncommitted · 15 files under `.claude/skills/` were modified before the run; someone else's, never staged
- source · Claude Code docs, read 2026-12-27 at `code.claude.com/docs/en/` (plugins manifest reference, skills, sub-agents, headless, CLI reference, permissions, permission modes, settings, hooks): `--plugin-dir` loads a plugin in place as `msg@inline`; a plugin skill runs headless when the prompt starts with `/msg:<name>`; `--permission-mode dontAsk` with `--permission-prompts none` denies what no rule allows; `Edit(//abs/**)` scopes edits; `--max-turns` exists though `--help` does not list it; `bin/` of a plugin is on the Bash tool's `PATH`
- proof · 18 base · `claude plugin validate plugin/` passes with one warning, no `version` in `plugin.json`
- proof · 18 base · session in a registered repository: the plugin loads as `msg@inline` with no plugin error, the SessionStart text arrives, an edit under `src/` is refused, and let through after `git checkout -b`
- proof · 18 base · a sub-agent (`msg:verifier`) receives the short form through SubagentStart, without the planning rules
- proof · 18 base · session in a repository that is not registered: no text, no refusal
- proof · 18 base · `/msg:pre-roadmap` headless: found the project folder, wrote `docs/requirements.md` in the home through `--add-dir`, committed there as the home's identity, wrote nothing in the code repository
- proof · 18 base · the SessionEnd hook runs and exits 0; its notice does not reach the output of a headless run, so only a person in a terminal can see it
- decision · gap 1 · `msg link <path>` registers a repository that exists; `msg new <path>` starts a project, creating the folder and the git repository when they are missing, with one empty first commit; `add-repo` is removed (two verbs for two different starts; breaking changes are allowed here)
- decision · gap 2 · an empty start gives `project.yml`, the four standards docs as stubs that say what belongs in each, and the roadmap and tasks indexes; no first item (the user wanted none of the opinions, and four files stay the fixed shape)
- decision · gap 3 · each of the four templates is one file with `<!-- when: … -->` blocks over the flags `api`, `web`, `auth`, `neon`, `dynamodb`, and `{{app}}`, `{{region}}`, `{{stages}}` placeholders; a renderer keeps the blocks whose flags hold (one file per doc, no document per combination)
- decision · gap 4 · sign-in: how identity reaches the code goes in architecture, the services and their settings in stack; testing: the rules in architecture, the tools in stack; infrastructure, the database engine, local running and deployment steps in stack; the repository pattern in architecture; a gotcha sits in stack under the part it breaks
- decision · gap 5 · a standards doc holds numbered rules, one sentence and a reason each, with the prefix of its doc (`N`, `A`, `S`, `D`); numbers are fixed in the template and never reused, so a rule left out by a choice leaves a gap; target at most about 200 lines a doc; a gotcha stays only when a fresh scaffold breaks without it
- decision · gap 6 · `areas` becomes `standards`, four fixed keys; readers still accept `areas` so a project on the old documents keeps working until it is improved; `requirementsFile` is no longer written (a rename says what the block is; no migration code)
- decision · gap 7 · `/msg:improve` brings a project that holds the old documents to the four: it merges them, proposes what to drop, and edits `project.yml`; `msg check` names the skill when it finds `areas`
- decision · gap 8 · user needs and requirements live in the roadmap item's own document, as `UN1`… and `FR1`…, cited from other places as `NN/FR2`; no `requirements.md` (one document fewer, and the ids sit beside what they describe)
- decision · gap 9 · the item document: Problem, User needs, Requirements, Out of scope, Design, Rules, Work, Decisions; a task reaches the technical direction through references into Rules and Work
- decision · gap 10 · the API contract and the sequence diagrams are no longer generated; a route an item adds is named in its Work section (no later step read the generated files; the reference project generates its contract from code)
- decision · gap 11 · skills: `feature`, `idea`, `design`, `item`, `tasks`, `build`, `fix`, `hotfix`, `improve` are the workflows; `code-review`, `stack-review`, `address-review`, `commit`, `write-prompt`, `write-prompt-slides` stay; `brainstorm`, `grill-me` and `pre-roadmap` merge into `idea`; `roadmap-plan-item`, `api-contracts`, `sequence-diagrams` into `item`; `roadmap-task-breakdown`, `roadmap-task-review` into `tasks`; `autopilot` into `build`; `docs-adapt` and `roadmap-sync` into `improve` and `msg sync`; `wireframes` is removed
- decision · gap 12 · the design is `design.html` in the item's folder, one self-contained page with no script; when the session has a tool that publishes artifacts it is also published, private, and the link is recorded in the item and in `state.json`; with no such tool the file is the design
- decision · gap 13 · the design step reads the project's `design.md` for tokens, components and rules and uses nothing else; an item with no screen records `design: none` with a reason, and a project with no web part does so by itself
- decision · gap 14 · the user is shown the link or the file and answers in the conversation; a change is asked for in words and the page is rewritten; `msg done NN validate` records the date, who validated and the hash of the page, so a page changed later is due for validation again
- decision · gap 15 · `/msg:item` infers Rules and Work from the validated design, the standards and the repository, and asks only what none of the three answers, one question at a time with a recommendation; each answer goes under Decisions
- decision · gap 16 · `/msg:build` replaces `/msg:autopilot`: it loops over `msg build NN`; code rejects only for a criterion not met or a blocking finding from a closed list, runs the checks once, and holds a documentation task to its criteria in one round
- decision · gap 17 · TDD and the lean-test rule: stated in the architecture doc, repeated in the implementer and verifier; held in code by the red check, where the task's tests must fail with the other changes set aside and pass with them; a test that proves nothing is a note the clean-up removes, never a rejection
- decision · gap 18 · implementer, verifier, breakdown reviewer and review agent stay, rewritten; the cleaner stays, runs once an item and only when the verifier reported extras, and code refuses a clean-up that adds lines
- decision · gap 19 · an item is shipped when its last commit is reachable from the target branch, which `msg` checks, or when the user runs `msg ship NN`; the `Merged`/`Landed` markers, the retirement steps and the retire hook go
- decision · gap 20 · the branch guard refuses a code edit only while the repository is on the target branch; it keeps no per-session flag, so a fix in a new session on an existing feature branch is let through
- decision · gap 21 · `project.yml` holds `target:`, written by `msg link` and `msg new` from the repository's own default branch
- decision · gap 22 · a hotfix ends with a question to the person: merge into the target branch now, open a pull request, or leave the branch; nothing is merged or pushed without that answer
- decision · gap 23 · a fix is a task file in the tasks folder of the item it repairs, `**Kind:** fix`; a hotfix is a roadmap item, `**Kind:** hotfix`, with one task; both are built by the same machine and stay as history
- decision · gap 24 · each item's `state.json` holds its steps and its build; `msg status` lists every open workflow with its step and what is next, and the session context carries the same lines
- decision · gap 25 · an unattended build resumes by running `/msg:build NN` again: the state names the task, the phase and the attempt, acceptance is recorded and never guessed from git, and the end is recorded only after both commits succeeded
- decision · gap 26 · `/msg:improve` fixes by itself what changes no meaning: a duplicate, a dead link, a rule nothing cites that repeats another; it proposes every removal and every change of meaning; a contradiction with the code is shown with file and line and the person decides; it never edits code
- decision · gap 27 · the README follows the order a person meets things: install, a home, a project, the standards, a feature from idea to build, fix and hotfix, improve, status and resuming, reference
- decision · gap 28 · tests that only pin the wording of a skill, an agent, the README or a template are deleted; tests of a command, a hook, the engine, a parser and the plugin's shape stay
- decision · 18 · `plugin.json` keeps no `version`: a version there pins an installed plugin until someone changes it, and with none the commit is the version, so every commit reaches an install; the warning from `claude plugin validate` stays
- proof · 18 · `proofs/base.sh`, 4 sessions, 11 checks pass; the first run failed one check because the session's rules did not allow `git -C <home> add`, the form the skill uses, so the rules were widened to that form
- stage · 18 · done on `chore/18-prove-the-plugin-in-real-sessions`: `proofs/lib.sh`, `proofs/base.sh`, `proofs/README.md`
- person · 18 · the notice at the end of a session cannot be seen in a headless run; end a session in a terminal, in a project with a half-ticked task, and read it
- person · 18 · whether the session context arrives again after a compaction was not forced; check it in one long session
- decision · plan · stages 19 and 21 of the first plan became one: the renderer has no caller without `msg new`, so the four docs and the two start commands ship together; eight stages, 18 to 25
- source · research ran as 11 readers in parallel; their reports are in the session's temporary folder and are not kept: the CLI and engine, the plugin, the reference project (API and web), the other engine's ideas, Claude Code plugins, hooks and headless docs, Anthropic's engineering posts, six outside frameworks (Spec Kit, BMAD, OpenSpec, Superpowers, Agent OS, Kiro), and SST with Neon and DynamoDB
- source · the reference project · taken: the layers, CQRS and error rules, the closed list of file suffixes, the SST resources and their gotchas, the design doc's structure; not taken: its testing volume, its single-owner sign-in, its name, domain, brand and accounts
- source · the other engine · taken as ideas only: the red check by setting the change aside, a closed list of reasons a review may block, requirement ids checked by code, due steps computed from files, retries that carry every earlier failure, a session that changed nothing is a failure; nothing copied, no name kept
- source · Anthropic's engineering posts and Claude Code docs · taken: the plan lives in code where the path is known; a fresh judge with a closed list of grounds; state in files, JSON for status; a sub-agent reports through a file or a command, not through the session; skills under the size that survives a compaction; plain wording
- source · outside frameworks · taken: steps are entry points; requirement coverage checked by code (BMAD, Spec Kit); the regression proof for a fix (Superpowers); a task names how each criterion is proved (BMAD, OpenSpec); fold set-up and docs into the task that needs them (three of them); rules admitted only when costly to rediscover (BMAD); not taken: a document set per feature, a technical design per feature, personas, living specs, plans that spell out every step. None has a hotfix from the main branch: msg's is its own.
- decision · the stack doc says SST 4: research found SST moved to version 4 in 2026 with the same `sst.config.ts`, and the reference project pins it
- stage · 19 · done on `feat/19-start-a-project-on-four-standards`: `msg link`, `msg new`, the four templates with variants, the renderer, `target`, `standards` and `project` in `project.yml`; `add-repo`, the seven seed docs and the wording tests are gone; version 0.5.0; 751 tests pass
- how · 19 · five agents built it at once on disjoint files (one on the CLI, one per template); then one agent made the four docs agree, seven fresh reviewers read them (a builder per variant, a privacy reader, two on the code), a second agent tried to refute each finding, and two fixers applied the 25 that stood
- decision · 19 · `msg link` also attaches a repository to a project folder that has no path on this machine: nothing could do that before, and a cloned home needs it
- decision · 19 · the first commit of `msg new` is empty and made with git plumbing, so files a person had staged stay staged and no commit hook runs
- decision · 19 · a rule id is `N-3`, `A-12`, `S-4`, `D-7`, with a hyphen, so that a search finds it and it is never mistaken for a word
- decision · 19 · tests of Postgres follow the reference project (Docker Compose on a laptop, Testcontainers in tests) because it is proven there; the price is that a Neon project needs Docker to run its tests
- decision · 19 · the opinionated docs name pnpm scripts at the root as the checks and no Makefile, so msg can run exactly `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, and one test file with `pnpm vitest run <file>`
- decision · 19 · with sign-in, the API takes the user's id from the token the gateway verified, and stores a user's data under it. The reference project has one owner and never reads the id; a general standard cannot assume that.
- proof · 19 · `proofs/start.sh`, 1 session, 13 checks pass: `msg new` writes the four docs with no marker left, `msg check` passes, the session is told its standards docs and target branch and reads rule A-1 by its id; an empty start writes stubs
- person · 19 · nothing in the four docs was run under the real tools: the Tailwind theme and shadow rules, the Cognito domain, the SST function settings and the whole DynamoDB variant come from documentation; the first project built on them is the test
- person · 19 · the stack doc is 206 lines and architecture 203 in their fullest variant, over the target of 200 and under the limit of 230
- person · 19 · when the home cannot be written, `msg new` reports the error but leaves the repository it created
- stage · 20 · done on `feat/20-workflow-state`: `state.json` for each item, `msg item new`, `msg task new`, `msg next`, `msg done` with a gate for each step, `msg guard`, `msg status` and the session context on the open items, the engine with `planning` and without retirement, item 01 seeded by an opinionated `msg new`; 1135 tests pass
- how · 20 · four agents built it (the engine, the commands in two parts, the hooks); four fresh reviewers read the gates, the commands, the engine with the hooks, and the tests, each with a sandbox and mutants; a second agent tried to refute each finding; one fixer applied the 14 that stood; a last agent removed 56 repeated tests and showed with 194 mutants that none of the removed tests was the only one to catch a fault
- code or skill · 20 · the order of the steps, the gate of each step, the numbers, the state and the home commit are code: each must hold every time and none needs judgement. What a step writes stays with the session.
- decision · 20 · a step that is recorded can be recorded again: its gate runs again and the time moves. `msg done` refuses a step that comes after the one that is due.
- decision · 20 · `msg done` and `msg item new` write nothing when git refuses the commit: they put back what they wrote, and wait up to five seconds for a lock another msg command holds (two sessions in one home are ordinary)
- decision · 20 · the commit of a step holds the item's folder, its task folder and every file the sync rewrote in that run, and nothing else a person changed or staged in the home
- decision · 20 · in a project with no web app, recording the idea also records `design: none` with that reason, so no session is asked for a design nobody can draw
- decision · 20 · the design gate reads the page as HTML reads it and refuses a script, an `on…=` attribute, a frame, a meta refresh and a file from another address; a page over 300 KB is refused unread. It does not follow an address hidden in CSS or written with character codes: the page is written by the session, not by a stranger, and the gate is there to keep the design static, not to stop an attack.
- decision · 20 · the estimate leaves the item header and the roadmap table, which shows the kind; a task table shows kind and tier. An old header with `Estimate`, `Landed` or `Merged` is read past.
- decision · 20 · `msg guard` lets through whatever it cannot judge (a folder in no repository, a project registered twice), so a registration problem never blocks every edit; each working tree of a repository is judged by its own branch
- decision · 20 · a title becomes a folder name in the letters a to z: an accent is dropped and the letter kept (`sessão` gives `sessao`); a title with `|` is refused, since it would break a table row
- decision · 20 · item 01 of an opinionated project is written by code through its Work section, from the answers `msg new` got, and waits at the step `tasks`; it cites rules of the four docs by id, and a test holds that every cited id exists for each of the 14 combinations
- decision · 20 · the test suite builds the CLI once before it runs, since the hook tests run the built file and a stale build made them prove nothing; temporary folders are resolved, so the suite passes where the temporary folder is behind a link, as on macOS
- proof · 20 · `proofs/state.sh`, 4 sessions, 14 checks pass: a session is told item 01 and its step and names both; a session opens item 02, is refused by `msg done` on the empty document, fills it in, records the step, and msg commits in the home as the home's identity with nothing left over; a code edit on the target branch is refused and writes nothing; a new session edits code on a branch it did not create
- person · 20 · not fixed, each small: two `msg item new` started at the same moment can pick one number (both then refuse and leave nothing); a section that holds only an HTML comment counts as written; a fenced example in a section can be read as a real line; a title in a script other than Latin is refused; this repository's own old engine copy does not know the status `planning`
- person · 20 · until stage 21 lands, `msg next` names skills that do not exist yet, and the planning rules printed in the session context still describe the old flow
- stage · 21 · done on `feat/21-planning-workflows`: the skills `feature`, `idea`, `design`, `item`, `tasks` (62 to 118 lines each) and the rewritten agent `breakdown-reviewer`; ten skills removed (brainstorm, grill-me, pre-roadmap, roadmap-plan-item, api-contracts, sequence-diagrams, wireframes, roadmap-task-breakdown, roadmap-task-review, roadmap-sync); the planning rules a session is told rewritten in 32 lines; 1138 tests pass
- how · 21 · one agent wrote the skills after driving every command they name by hand, one made the removals and the sweep; two fresh reviewers (one walked each skill to the letter in two sandbox projects, one checked the sweep); one fixer tried to refute each of the 19 findings and fixed the 17 that stood
- code or skill · 21 · a skill holds the conversation and the writing only. Three faults the review found in skill text were fixed in code instead, because a sentence could not make them hold across a stop: recording the tasks again drops the old review, so the review is due again; the design step stores the page's hash, so a page changed before anyone validated it is noticed; and recording a design also commits the project's design doc, since the skill may add a component there and commits nothing itself
- decision · 21 · `/msg:feature` adds nothing to a step: it runs `msg next`, starts the skill it names, and stops when the same step is still due afterwards (the step's skill is waiting for the person) or when the session has no skill for the step
- decision · 21 · the idea a person gives is written under `## Problem` the moment the item is opened, so a session that stops before the interview ends loses nothing; running a skill twice with the same idea finds the open item and opens no second one
- decision · 21 · with nobody to answer, a skill takes the answer it would have recommended and writes it under `## Decisions` as a ruling with its reason and its cost if wrong; a design is then recorded as validated `by nobody, unattended`, and the skill says so
- decision · 21 · a line the reviewer agent could not fix in a task (a fault in the item or the design) is copied under `## Decisions` before the review is recorded, so it is kept and not only said
- decision · 21 · the design skill names no publishing tool: it says "a tool that publishes an HTML page as a private artifact", and without one the file is the design
- proof · 21 · `proofs/plan.sh`, 6 sessions, 24 checks pass on the first run: `/msg:idea`, `/msg:design`, `/msg:item` and `/msg:tasks` each alone in a session of its own took an item from nothing to the build, with a static page that passed the gate, rules cited by id, and the reviewer agent started by the tasks skill; `/msg:feature` was cut off at 15 turns with the item step due, and a new session took it to the build without recording any earlier step again; every commit in the home was msg's, and no session wrote in the code repository
- proof · 21 · `proofs/base.sh` again after its changes, 3 sessions, 8 checks pass
- person · 21 · the design was never published as an artifact in these sessions: they run without connectors, so the file was the design. The sample run at the end tries the published form.
- person · 21 · no person has answered a question in these skills: every session ran unattended, so the interview itself (one question at a time, a recommended answer) is unproven with a human
- person · 21 · each session's first try at reading several files with one shell command was denied by the proof's narrow rules, and it then read them one by one; in a normal session that is one permission prompt
- stage · 22 · done on `feat/22-build`: `msg build` (one action at a time, the red check, the checks, the verdict, three attempts, the ticks, both commits, one clean-up), the skill `build` of 82 lines, the agents `implementer`, `verifier` and `cleaner` on prompts that code writes, the `build` block in `project.yml`; `autopilot` is gone; 1233 tests pass
- how · 22 · one agent built the machine, one the skill, the agents and the prompts; fresh reviewers drove the machine by hand in sandboxes; two fixers, one for the code and one for the text, applied what stood; 266 mutants of the new code left four alive, all in the wording of a message
- code or skill · 22 · the loop itself is code, and the skill only does what `msg build` prints and reports back. A model is asked for two things alone: to write the change and to judge it. Whether a verdict rejects, how often a task is tried, what is ticked and what is committed are never a model's choice.
- decision · 22 · the order test first is not watched; its result is proved. Code sets the change aside, keeps the tests, and expects them to fail. A task whose criteria are all `(read)`, a documentation task and a project with no `build.test` have no red check, and the report says so.
- decision · 22 · a verdict may reject for a criterion that is not met, a bug, a security problem, data loss, or a broken rule that the task or the item cites by its id. Everything else is an extra, which one clean-up at the end may remove and which rejects nothing.
- decision · 22 · a retry goes to the verifier of the tier above, and the third attempt to an implementer one tier up; after three failures the build stops for a person, who runs `msg build NN --retry`
- decision · 22 · when the branch of a build is gone, msg takes it from the remote when that one holds every accepted commit, starts it again from the target when the target holds them, and refuses otherwise: work that was accepted is never built on a branch that lacks it
- decision · 22 · one `msg build` works at a time in a repository, held by a lock in git's own folder; a lock left by a process that is gone is replaced
- decision · 22 · the verifier sends its verdict as JSON in single quotes, not through a heredoc. The first real run showed why: a rule such as `Bash(msg *)` does not cover a heredoc that holds braces, so a session that asks nobody could never send one. Six and then four short sessions tried the forms before the change.
- proof · 22 · `proofs/build.sh`, first run: 8 checks pass and 9 fail. The verdict was denied by the permission rules, the task was never judged, and the skill stopped and said so, as it should.
- proof · 22 · `proofs/build.sh`, second run after the change, 2 sessions, 17 checks pass: the first session built and got accepted task 01 and was cut off at task 02; a new session finished it without building task 01 again; each task was seen to fail without its change, judged, and committed on its own; `main` did not move
- proof · 22 · `proofs/state.sh` again, 4 sessions, 14 checks pass
- person · 22 · known limits: a verdict does not name the attempt it judges; a test or a check that never ends is not stopped; a stop between the commit of a clean-up and the record of it makes the clean-up due once more
- person · 22 · no real session has shown a rejected task yet: both tasks were accepted at the first attempt. Rejection, the retry and the stop after three are proved by the tests with a fake agent only.
- stage · 23 · done on `feat/23-fix-and-hotfix`: `msg fix new` and `ready`, `msg hotfix new` and `ready`, `msg ship`, the skills `fix` and `hotfix`, and the rule that an item waits for the ones it depends on; 1284 tests pass
- how · 23 · one agent wrote the commands and one the skills; two fresh reviewers drove both in sandboxes and reported 29 findings, two of them blocking; one fixer tried to refute each, found all of them true and settled them; 44 mutants of the new code, all killed but one that changes no behaviour
- code or skill · 23 · code holds what must be true each time: a fix goes on the item's own branch, a hotfix starts from the target branch, neither is accepted without a test that fails before the repair, and msg never pushes. The skill holds what needs judgement or a person: seeing the problem happen, finding its cause, proposing the repair, and asking how a hotfix ships. The pull request stays with the skill, because the tool that opens one differs from one team to the next.
- decision · 23 · gap 19 made exact: an item is shipped when the target branch, here or on `origin` as last fetched, holds each commit of its build, found by its hash or by the `Task:` line of its message. A rebase and most squash merges keep that line. For one that does not, `msg ship NN --anyway` records it.
- decision · 23 · a hotfix has two steps, the problem and the build, and no interview, design or review: it is urgent, and its one task is checked by code
- decision · 23 · a problem that cannot be made to happen gets no fix and no hotfix: the skill says what it tried and stops, since a repair of what nobody saw is a guess
- decision · 23 · with nobody to answer, a hotfix is built and its branch is left as it is; only the answer to the last question merges or pushes
- decision · 23 · an item that depends on another is built only once that one has shipped, because its branch starts from the target branch. The sample project showed the gap: msg offered to build item 02 while item 01, which makes the repository, was still on its own branch.
- proof · 23 · `proofs/fix.sh`, 2 sessions, 24 checks pass on the first run: `/msg:fix` repaired a planted bug as task 02 of the item, on the item's branch; the branch was merged, and msg saw by itself that the item had shipped; `/msg:hotfix` repaired a second bug from `main`, left `main` alone with nobody to answer, and `msg ship --merge` brought it in; both tests were seen to fail without the repair
- person · 23 · the question at the end of a hotfix, and the pull request it can open, were not run with a person or a remote
- person · 23 · known limits: `msg ship` fetches nothing, the skills do; when a check fails after `msg ship --merge`, the item is already recorded as shipped, and the skill says how to take the merge back; a fix that is given up is dropped by deleting its file; the clean-up of an item runs once, so what a later fix leaves over is only reported
- stage · 24 · done on `feat/24-improve`: `msg check` reads the rules and their citations, `msg improve start` and `done`, the skill `improve`; the skill `docs-adapt` is gone; 1315 tests pass
- how · 24 · built at the same time as stage 23, in a second working copy, by one agent for the code and one for the skill; fresh reviewers and one fixer after them; 25 mutants, all killed in the end; then moved on top of stage 23, where I joined five files by hand
- code or skill · 24 · code checks what can be counted: an id used twice, a cited id no doc defines, a doc over its size, a finding still open. Whether two rules say the same thing is judgement, so the skill decides that, and asks before any meaning changes.
- decision · 24 · the findings are written in `docs/improve.md` before any is settled, so a stopped run goes on where it was; the next run replaces the file, and git keeps the old one
- decision · 24 · with nobody to answer, the skill settles only what changes no meaning; the rest stays open, and nothing is committed until a person closes the run
- decision · 24 · a rule that repeats another keeps its number and becomes "See N-1.", since a plan may cite it
- decision · 24 · `docs-adapt` is deleted: its interview wrote the old rule docs. A new project adapts the four docs by editing them. The price: no skill interviews a person to fill four empty docs.
- proof · 24 · `proofs/improve.sh`, first run, 2 sessions: 17 checks pass and 1 fails. The check was wrong, not the session: it looked for one of the two numbers to be gone, and the skill keeps both. The check now asks that one rule points at the other.
- proof · 24 · `proofs/improve.sh`, second run, 2 sessions, 18 checks pass: with nobody to answer, a session settled the rule said twice and the dead link, and left the contradiction and the rule the code breaks open for a person; another moved a project from six old rule docs to the four, gave each rule an id, kept each rule, and msg committed it
- person · 24 · the questions of `/msg:improve` were never asked to a real person: one session had nobody, and the other was told to take what it recommends
- stage · 25 · done on `docs/25-readme-and-sample-run`: the README in the order a person meets msg, `proofs/sample.sh`, and the repairs the sample and the last review led to; 1324 tests pass
- how · 25 · the README was written against the real command line, then three fresh readers followed it in sandboxes: one from the install to the improve run, one moving an old project and an old repository to this version, one on the reference. They reported some forty corrections and nearly all went in. Two were wrong sentences (which folders count as code, and that a clean-up always runs); one was a trap (plans copied from an old repository were not committed in the home before the README said to delete them)
- decision · 25 · the sample is an API and a web app with no sign-in and no database: the smallest project that goes through every step, with a screen to design. The variants with sign-in, Neon and DynamoDB were rendered and read, never built.
- sample · 1, start · `msg init`, then `msg new --start opinionated --parts both --no-auth --database none`: the home, four standards docs of 144 to 196 lines, and item 01, "Build the working repository", at the step `tasks`. 2 checks pass.
- sample · 2, plan item 01 · `/msg:tasks 01`, 39 turns, about 2 minutes, $0.75: 8 tasks. The reviewer agent changed one dependency and added one criterion. It also said that no task built `stage:dev`, which the stack doc names: a gap in msg's template, repaired in this stage.
- sample · 3, the idea · `/msg:feature` with one sentence, "show the version of the API that is running and since when", 50 turns, about 3 minutes, $0.91: requirements, a design page, rules, work and 3 tasks, reviewed. It took each decision a person would have been asked, wrote each as a ruling, and named the five that matter in its last message. 4 of 5 checks passed. The one that failed looked for a home with nothing uncommitted while the build of item 01 was writing its own state there: a fault of running two steps at once, not of msg.
- sample · 3b, the design · the session wrote `design.html`, had no tool to publish it, and said so. I created it as a private artifact from the main session (https://claude.ai/artifact/CLUQTXdFBQt2iAzNKJfS3W), and `msg done 02 design --artifact` recorded the link in the item. Nobody but its owner can open it. No person has validated it: the item says `by nobody, unattended`.
- sample · 4, build item 01 · `/msg:build 01`, about 39 minutes in 4 sessions, $11.63: 8 tasks accepted and one clean-up, 58 files, no deploy. The verifier rejected task 06 once, for leftover trial files that broke rule A-28, and accepted its second attempt: the first rejection seen in a real session. Sessions 2 and 3 stopped at task 08, because a deny rule of my own script also matched the verdict, which named the script it had read. msg kept its place; I corrected the rule, and session 4 finished.
- sample · 5, the clean-up · it removed trial files the implementers had left behind in tasks 01 and 02, which the verifiers had named as extras
- sample · 6, the dependency · msg refused to build item 02 while item 01 was not on `main`. The script merged item 01, and msg saw by itself that it had shipped.
- sample · 7, build item 02 · `/msg:build 02`, about 8 minutes, $1.96: 3 tasks accepted, each at the first attempt, then the session was cut off at its limit of turns with the clean-up due. A new session finished it in 5 turns, $0.14.
- sample · 8, the result · in a fresh clone, with no model: `pnpm install --frozen-lockfile`, typecheck, lint, format, tests and build pass; `GET /health` answers `{"status":"ok"}`, `GET /version` answers the commit and the time of the build, an unknown address answers 404 with the error body the architecture doc asks for
- sample · what it showed · four faults of msg, all repaired: item 02 was offered before the item it depends on had shipped (stage 23); the proof that a test failed quoted a heading, not the reason; item 01 left `stage:dev` out; and the reviewer let the six criteria of a build script be `(read)`, so no test of them was seen to fail. For the last one the same review was run again with the new words: it turned four of them into criteria a test proves.
- sample · not done · no deploy, no browser opened on the page, no person asked, no sign-in, no database
- proof · 25 · the first five proofs again, with the code of stages 19 to 24 in place: `base.sh` 8 checks, `start.sh` 13, `state.sh` 14, `plan.sh` 24, `build.sh` 17, all pass
- person · 25 · a red check proves less when a task brings a new package or a new file: the test then fails because the import is missing, before it reaches what it asserts. The verifier still judges the assertion.
- review · 25 · a fresh agent reviewed the three pieces I had written myself and found one blocking fault and three to fix. Blocking: after a merge on the remote and a `git fetch`, msg saw that an item had shipped and started the next one from a local `main` that did not hold it. To fix: eslint's count, a passing test or a heading could be quoted as the reason a run failed; an item could wait with no word on the way out; the build skill still picked an item that waits. All are repaired, each fault in code with a test that failed first.
- person · 25 · known limits of the dependency rule: two items that depend on each other wait for ever, and only the message says how to get out; an item built by hand that has a `state.json` can never be recorded as shipped; an item recorded as shipped on another machine counts here before its code was fetched
- person · open · the CLI ignores an option that a command does not take, in place of refusing it; a rule id with its dash missing, such as `**S3**`, passes `msg check`; a fenced example in an item can be read as a real section
- proof · 25 · after the last repairs, `build.sh` 17 checks and `fix.sh` 24, both pass on the final code. `improve.sh` last ran on stage 24, and the sample was not run again from the start: nothing after them changed what they cover, except the words of the reviewer, which had a run of their own.
- end · 2026-12-28 · nothing merged, pushed, deployed or installed; no branch deleted; one private artifact created; the uncommitted files under `.claude/skills/` left as they were
