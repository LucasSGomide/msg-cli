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
- `git fetch` and `git push` run on the code repository in `readPull` and `pushFixes` of
  `review.mjs`. In the fix and hotfix skills Claude types them itself, from the text of
  the skill: `git fetch`, `git pull --ff-only`, `git push` and `gh pr create`.
- `redact` in `review.mjs` hides only the secrets of the script's own environment.
  `run()` calls it without the environment of the call, so a token passed for one call
  is **not** hidden in an error.
- `msg homes` prints the email, the alias and the remote. The session context comes
  from `src/commands/context.ts`.

**Tried by hand, with gh 2.97.0.**

- `GH_TOKEN=$(gh auth token --hostname github.com --user <account>) gh ...` runs one
  call as that account, and leaves the active account alone.
- With the same `GH_TOKEN`, `git` over HTTPS uses that account too, through gh's
  credential helper.
- Without it, both use the active account, whatever the home.
- A `GH_TOKEN` that is already set wins over the active account. `gh auth token --user
  <account>` still returns the stored token of that account.
- With `GH_TOKEN` set, `gh auth status` can list one account twice: once for the
  variable and once for the stored token.
- `gh help environment`: `GH_TOKEN` is for github.com and ghe.com only. A GitHub
  Enterprise Server host takes `GH_ENTERPRISE_TOKEN`.

**What it should do.**

- `home.yml` can hold a gh account and its host, github.com by default.
- `msg init` asks for the account and offers the ones `gh auth status` lists, each one
  once. A flag gives it without a question. A home that exists can get one without being
  created again.
- Every `gh` call for a project uses the account of its home. So does every fetch, pull
  and push that goes over HTTPS.
- The home's account wins over a `GH_TOKEN` that is already set. In a home without an
  account, that variable is left alone.
- The token goes in the variable the host takes: `GH_TOKEN` for github.com and ghe.com,
  `GH_ENTERPRISE_TOKEN` for any other host.
- One new `msg` command runs a `git` or `gh` command as the account of the project's
  home. The skills name it where they name `git fetch`, `git pull`, `git push` and `gh`
  today, so Claude never handles a token.
- `msg link` and `msg new` look at the address git really uses for `origin` of the code
  repository, after its rewrite rules (`git ls-remote --get-url origin`, which needs no
  network):
  - SSH through the home's alias is right, and nothing is said.
  - HTTPS is a **warning**, never a refusal. msg's own calls use the home's account, but
    `git` typed in a terminal uses the active one.
  - SSH through anything else is reached with another key. They say so.
  - For the last two they print the exact command that fixes it, such as
    `git remote set-url origin git@<sshHost>:<owner>/<repo>.git`. A home without an alias
    has no such command: they name the account the home expects instead.
- A repository that is already linked gets the same check, in `msg check` or at the
  start of a session.
- `msg homes` and the session context show the account.
- When the account is not signed in to `gh`, the error names it and gives the command
  that signs it in: `gh auth login --hostname <host>`.

## Constraints

1. Never run `gh auth switch`. It changes the account for every other session and
   terminal on the machine.
2. Never print, log or store a token. Read it for each call, and pass it only in the
   environment of that call. Make `redact` in `review.mjs` hide the secrets of that
   environment too, with a test where a call fails and its error holds the token.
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
   `home.yml`, and whether an SSH `origin` that does not use the home's alias is a
   warning or a refusal at `msg link`.
