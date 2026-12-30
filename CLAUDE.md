## Version control

- Use plain `git` for version control. The target branch is `main`, tracking
  `origin/main`.
- Assume multiple agents may be working in this repository. Do not move, amend,
  squash, discard, commit, push, or otherwise modify another agent's work unless
  the user asks.
- Do not push branches or open pull requests unless the user asks.
- Keep commit messages and pull request descriptions succinct: explain what
  changed, why it changed, and any important decision.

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
- A **documentation-only session** — `README.md`, `CLAUDE.md`, `PORTING-NOTES.md` —
  gets no lingering branch: commit on a short-lived branch, then land it onto
  the target immediately, in the same turn. **Landing a docs-only branch is
  pre-approved — do not ask first.** No docs branch should remain when the turn
  ends.
- A session that starts as docs-only and then touches code becomes a
  code-changing session: create the branch at the first code edit and keep it.
- Never land another agent's branch, and never fold docs commits into one.

## Planning

- msg-cli is planned with msg, like any other project. Its roadmap, tasks, prompts and
  standards docs are in a home, outside this repository. A new session is told the
  folder, and `msg status` lists what is open. Write no planning document here.
- Plan and build with the stable `msg` and the `/msg:*` skills. They are the last
  release, so an edit in this checkout does not change them.
- Try a change with `msg-dev`, or in a development session (`msg-dev-session`). Both use
  practice homes. See "Development" in `README.md`.
