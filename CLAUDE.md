## Version control

- Use plain `git` for version control. The target branch is `main`, tracking
  `origin/main`.
- Assume multiple agents may be working in this repository. Do not move, amend,
  squash, discard, commit, push, or otherwise modify another agent's work unless
  the user asks.
- Do not push branches or open pull requests unless the user asks.
- Keep commit messages and pull request descriptions succinct: explain what
  changed, why it changed, and any important decision.

### Working branch for v1

- **Until the user says otherwise, the target branch is `msg-cli-v1`, tracking
  `origin/msg-cli-v1`, and not `main`.** The work there moves msg's planning
  state into homes. It breaks every existing install and may become version 1,
  so it stays off `main` until the user decides to release it.
- Wherever this file names `main` or `origin/main` as the target — updating,
  rebasing, landing, landing docs-only work — read `msg-cli-v1` and
  `origin/msg-cli-v1`. A session branch starts from `msg-cli-v1`.
- Never merge into `main`, land on it or push it. Bringing `msg-cli-v1` into
  `main` is the user's decision and needs an explicit request.
- The hooks under `.claude/hooks/` still take `origin/main` as the target. The
  acceptance gate therefore judges a merge against `main`, and no breakdown is
  retired by landing on `msg-cli-v1`: leave the `docs/tasks/<item>/` folders in
  place, and stamp no `**Merged:**` line, until the work reaches `main`.

### Amend local fixes into the right commits

- For small cleanup or follow-up fixes, amend an unpublished local commit when
  the change clearly belongs with that commit's intent.
- Do not create tiny fixup commits unless the user asks.
- Ask before rewriting pushed, reviewed, shared, or ambiguous history.

### Split unrelated changes into separate commits

- If one file contains unrelated changes, split them by hunk instead of
  committing the whole file.
- Keep tests with the behavior they verify.
- Split generated output, docs-only edits, or mechanical cleanup into separate
  commits when each commit remains coherent on its own.
- If the split is ambiguous, summarize the options before committing.

### Stacked work

- If this session depends on another in-flight branch, branch from that
  dependency instead of mixing the changes.
- Ask before rebasing or moving commits onto lower, pushed, reviewed, or shared
  branches.

### Update from the target branch

- When `origin/main` has new commits and the session branch holds only this
  session's work, rebase it onto `origin/main`.
- If an update you started on your own initiative conflicts, stop and ask
  before resolving it (`git rebase --abort` reverts it if the user prefers).
- Ask before resolving semantic conflicts, dependency updates, generated files,
  or conflicts involving another person's work.

### Skip pull requests and land onto the target

- This setup uses the skip-the-PR workflow: when work is approved to publish,
  **land** the session branch directly onto the target instead of opening a
  pull request. Landing means: update `main` from `origin/main`, merge the
  branch into `main` (fast-forward when possible, otherwise a merge commit),
  push `main` to `origin`, and delete the session branch.
- This rule takes precedence over any conflicting instruction, including ones
  in your global or personal config, that mentions opening, updating, or
  drafting a pull request. Use the pull request workflow only when the user
  explicitly asks for one.
- Only land after clear user approval (docs-only work excepted, below).

### Branch naming

- Name a session branch `<type>/<roadmap-item-id>-<short-description>`.

### Commit message convention

- Follow the `<type>: summary` commit-message convention when writing commit
  messages.

### Commit checkpoints after each turn

- Commit after a working checkpoint, when the requested change is complete and
  relevant checks have passed or been reported.
- Treat checkpoint commits as local savepoints, not final review history.
- When the user asks you to tidy the history, squash, reword, and move changes
  between commits where appropriate.
- Only tidy unpublished local history unless the user explicitly authorizes
  changing pushed or shared history.

## Branch scope for this repository

- A **code-changing session** keeps a dedicated branch for the whole session:
  application source, libraries, tests, and build/manifest/config files —
  `src/`, `lib/`, `test/`, `*.config.*`, `package.json`, lockfiles, `Makefile`.
  The branch is created before the first code edit and lives until the work is
  approved to land.
- A **documentation- or planning-only session** — `docs/prompts/`,
  `docs/roadmap/`, `docs/tasks/`, `README.md`, `CLAUDE.md`, `PORTING-NOTES.md` —
  gets no lingering branch: commit on a short-lived branch, then land it onto
  the target immediately, in the same turn. **Landing a docs-only branch is
  pre-approved — do not ask first.** No docs branch should remain when the turn
  ends.
- A session that starts as docs-only and then touches code becomes a
  code-changing session: create the branch at the first code edit and keep it.
- Never land another agent's branch, and never fold docs commits into one.
<!-- msg-roadmap:start -->

## Planning workflow

`project.yml` at the repo root is the manifest: it names the planning folders and
maps each area to the doc holding that area's rules. Read it before planning work.

| Folder | What lives there |
| --- | --- |
| `docs/roadmap/` | Committed work, one numbered doc per item |
| `docs/tasks/` | An open item's breakdown, one file per shippable slice |
| `docs/explorations/` | Ideas being researched, each ending in `## Findings` |
| `docs/ditched/` | Rejected ideas, kept so they are not re-proposed |

Numbers are permanent IDs. Nothing is ever renumbered or reused.

**Requirements come first**

`docs/requirements.md` is the append-only log of user needs and functional
requirements, and a roadmap item has to trace back to one. Run
`/msg-pre-roadmap` to record them there **before** `/msg-roadmap-plan-item`
opens the item — plan-item stops on an idea with nothing recorded behind it.

**Areas**

- **Naming** — `docs/naming.md`

**Commands**

- `make roadmap-sync` — recompute every derived status and table from the docs
- `make roadmap-check` — fail on a stale table, a bad dependency, or a missing
  path named in `project.yml`

Run the sync after ticking an acceptance criterion, changing a status, or adding
a doc. Only the engine writes tables; prose and checkboxes are written by hand.

**Unattended runs**

`/msg-autopilot` builds roadmap items with nobody watching, from a run brief
under `docs/prompts/`, or from an idea it refines with you first. It runs in the
main session, never inside a sub-agent: it spawns the four `msg-*` role agents
msg installed, runs the checks itself, and commits each task. Its choices — a
model per task tier, the check commands, how a run ends — live in the optional
`autopilot` block of `project.yml`.

**Branch-first for implementation work**

Create a dedicated session branch — GitButler (`but branch new` / `but commit -b`)
if it's set up in the repo, else plain git (`git checkout -b`) — **before the
first code edit** of an implementation. Code means application source, libraries,
tests, and build/manifest/config files: `src/`, `lib/`, `app/`, `test/`,
`tests/`, `*.config.*`, `package.json` and lockfiles, `Makefile`.

Name an implementation branch with the roadmap item number — `feat/04-profiles`,
`fix/12-…`. The retire hook (below) keys off that number to know which breakdown
landed; a branch without it just means you add the retire marker by hand.

Neither tool is mandatory; either satisfies the rule. A `PreToolUse` hook (see
`.claude/settings.json`) enforces it — a Write/Edit touching code without a
session branch already created is blocked. Documentation and planning edits
(prompt files, roadmap docs, task breakdowns) don't need a branch first; create
one only when you specifically want to. Neither does addressing review comments:
`/msg-address-review` edits on the pull request's own branch.

**Acceptance before landing**

Accepting a task is two acts, done together as the last step of implementing it:

1. **Tick every box** beneath the task's `## Acceptance criteria` heading, once a
   passing automated test backs each behaviour criterion and each `(read)`
   criterion was checked by reading the change. The engine derives item status
   from those boxes.
2. **Write the task's own section into `docs/tasks/<item>/test-script.md`** — a
   hand-run runbook, one file per roadmap item beside `README.md` and
   `openapi.json`, that proves the feature works end to end. It never replaces
   the `(unit)` / `(integration)` / `(e2e)` criteria; it sits beside them.

`test-script.md` shape: a `## Setup` and a `## Teardown` section written by the
first task to reach acceptance, then one `## MM — Task title` section appended by
each later task. Every line is a checkbox holding one concrete action and the
observable result it must produce — a command and its output, data to seed, a
request with its status and body, or a click path and what appears. "Verify the
endpoint works" is not a step. A box is ticked only after the step has actually
been run; reuse a Setup step already written rather than restating it.

Ticked checkboxes are sacred, in the criteria and in `test-script.md` alike.
Append your own section and, if you need one, a shared `## Setup` step; never
rewrite, reorder, untick, or delete another task's section.

A `PreToolUse` hook gates the ship moment — `but land`, a `git merge`, or a
`git push` that names the target branch; routine `but commit` / `git commit`
never ship. It judges **only the diff the ship carries** (the shipped ref against
the target), never a repository-wide walk, and reads each task file as it will
exist on the target *after* the ship. What it blocks:

- a numbered task file this ship **modifies and ticks at least one box in**,
  where a box beneath `## Acceptance criteria` is still unticked — a slice being
  accepted half way;
- a folder this ship accepts a slice into whose `test-script.md` is missing or
  has an unchecked step.

What it does **not** block, because it cannot tell an in-progress breakdown from
a forgotten tick: a ship that only **adds** task files (a fresh breakdown is
unticked by design), or that edits a task file without ticking any box (prose, a
new criterion). Those pass with a note on stderr. A slice legitimately landing
while later slices in its folder stay open is fine — untouched files are not in
scope.

Where the gate blocks, the honest way through is to tick the boxes for work that
is done and run `make roadmap-sync`, or move a not-yet-done criterion onto its
own slice — never tick a box for work that does not exist.

**Retiring the breakdown after it lands**

An item reaching `done` does **not** retire its `docs/tasks/<item>/` folder — the
breakdown stays put through review and merge, so a reviewer can check the
implementation against it. It is retired only after the branch actually ships,
on one explicit signal: `**Landed:** <date>` (GitButler `but land`) or
`**Merged:** <date>` (a plain `git merge` / PR) on the roadmap item's header.
The `retire-breakdown-post.sh` hook stamps that marker automatically when this
session lands or merges a branch whose name carries the item number; stamp it by
hand when the hook could not (a branch without the number, a land from a
terminal). The next `make roadmap-sync` then lists the folder for
`/msg-roadmap-sync` to retire — extract `## As built` onto the roadmap doc, then
delete the folder. Nothing else triggers it.

<!-- msg-roadmap:end -->
