# Goal: Associate each home with a GitHub account, so that every `gh` and `git` call msg or its skills make for a project uses the account of that project's home

**Status:** not executed
**Rating:** —

## Context

A home has one git identity, so that personal plans and work plans never mix. It
stores the git name, the email and an SSH alias. It does not store a `gh` account,
and nothing checks which GitHub account a **code** repository is reached with.

**What happened.** One machine had two accounts signed in to `gh` on github.com, and
one home for each. `gh` has one active account per host, and it was the work one. A
repository linked to the personal home had an HTTPS `origin`, with
`gh auth git-credential` as git's credential helper. So `git fetch origin`, run by
`/msg:fix`, signed in as the work account and got "Repository not found". `gh pr`
commands would fail there in the same way. msg had not warned about it. Pointing
`origin` at the home's SSH alias fixed that one repository by hand.

**How it works today (0.5.0).**

- `home.yml` holds `git.name`, `git.email` and `git.sshHost`: see `HomeSettings`,
  `readHome` and `renderHome` in `src/core/homes.ts`.
- `src/commands/init.ts` applies them to the repository of the **home** only:
  `user.name`, `user.email`, `url.git@<alias>:.insteadOf` and the pre-push hook.
  `src/commands/set-remote.ts` is for the home too.
- For a **code repository**, `checkEmail` in `src/core/registration.ts` compares
  `user.email`. Nothing looks at `origin`. `msg new` sets `user.name` and
  `user.email`, and nothing for the account.
- `gh` is called by `gh()` in `plugin/skills/code-review/review.mjs`, which the
  code-review, stack-review and address-review skills use. It is named in
  `plugin/skills/hotfix/SKILL.md`, as `gh pr create`.
- `git fetch` and `git push` run on the code repository in the fix and hotfix skills,
  and in `readPull` and `pushFixes` of `review.mjs`.
- `msg homes` prints the email, the alias and the remote. The session context comes
  from `src/commands/context.ts`.

**Tried by hand, with gh 2.97.0.**

- `GH_TOKEN=$(gh auth token --hostname github.com --user <account>) gh ...` runs one
  call as that account, and leaves the active account alone.
- With the same `GH_TOKEN`, `git` over HTTPS uses that account too, through gh's
  credential helper.
- Without it, both use the active account, whatever the home.

**What it should do.**

- `home.yml` can hold a gh account and its host, github.com by default.
- `msg init` asks for the account and offers the ones `gh auth status` lists. A flag
  gives it without a question. A home that exists can get one without being created
  again.
- Every `gh` call for a project uses the account of its home. So does every fetch and
  push that goes over HTTPS.
- `msg link` and `msg new` check that `origin` of the code repository is reached with
  the home's account. When it is not, they say so and print the exact command that
  fixes it, such as `git remote set-url origin git@<sshHost>:<owner>/<repo>.git`.
- A repository that is already linked gets the same check, in `msg check` or at the
  start of a session.
- `msg homes` and the session context show the account.
- When the account is not signed in to `gh`, the error names it and gives the command
  that signs it in: `gh auth login --hostname <host>`.

## Constraints

1. Never run `gh auth switch`. It changes the account for every other session and
   terminal on the machine.
2. Never print, log or store a token. Read it for each call, and pass it only in the
   environment of that call. Check that `redact` in `review.mjs` covers it.
3. The account is optional. A home without one works as it does today, and so does a
   machine without `gh`.
4. `msg link` promises to write nothing in the code repository. Keep that promise, or
   ask the owner before changing it.
5. The review scripts install alone, with no packages, and must keep working in a
   repository that belongs to no home.
6. Tests use a stub of `gh` and temporary folders. No test reaches the network, or
   touches the real `~/msg`, `~/.ssh`, `~/.config` or `~/.gitconfig`.
7. Put no real account name, email or project name in the repository.
8. Ask the owner two things before writing code: the name and place of the new keys in
   `home.yml`, and whether a wrong account at `msg link` is a warning or a refusal.
