# Goal: Turn msg into a development harness: start a project, then plan, design, build and fix it through resumable workflows, on four standards docs and lean TDD

**Status:** not executed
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
