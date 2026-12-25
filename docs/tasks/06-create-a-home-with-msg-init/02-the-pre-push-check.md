# 02 — The pre-push check

**Roadmap:** [06](../../roadmap/06-create-a-home-with-msg-init/README.md) · **Scope:** back-end · **Depends on:** —

**Tier:** heavy — it is the guard that keeps a work identity out of a personal history, written in shell, and it has to be right on every path

## Context

This project is a command-line tool called msg. It is building homes: git repositories of the developer's own that hold their planning documents, one home for each identity they work under. A developer who uses one machine for private work and for an employer has two git identities, each with its own email address and its own account for pushing. A home belongs to one of them, and its settings file records which: the email address to commit with and, optionally, a named shortcut from the settings of SSH that selects the account to push with.

Recording the identity is not enough. Commits are often made by an assistant, from whatever terminal happens to be open, and a commit with the wrong address stays in a history for good once it is pushed. So each home gets a guard that git itself runs just before every push. This slice writes that guard.

The guard is a short shell script. It uses nothing but git and what a shell has built in, so it also works on a machine where this tool is not installed. When a push starts, git hands it the name of the remote copy and a list of what is about to be sent. The script reads the home's settings file and compares. It stops the push when the email address in the home's git settings is not the home's, when one of the commits to be sent was made or committed with another address, when the push would not go through the home's shortcut, or when one of the commits adds or changes a file that must never leave the machine: the file with the local paths of repositories, and files that hold secrets. It also stops when the settings file is missing or names no address, because then it cannot tell what is right. For each reason it prints one line that says what is wrong and what the home expects. A push that only removes a branch from the remote copy sends no commit, so it is let through unchecked.

It is its own slice because the script can be written and tried on its own, against small repositories in a temporary folder with a settings file written by hand. The command that installs it into a home comes later.

## Technical details

- **Back-end** — the script's text is one exported constant in a new `src/core/prePushHook.ts`, so the single bundle carries it. Nothing is added under `templates/`. It is a POSIX `sh` script that uses shell builtins and git only.
- **Back-end** — git passes the remote's name as the first argument and one line for each pushed ref on standard input: local ref, local commit, remote ref, remote commit. When every line's local commit is all zeros the script exits `0` before any check. A line whose local commit is all zeros is otherwise skipped.
- **Back-end** — it reads `email` and `sshHost` from the `git:` block of `home.yml` at the top of the working tree and strips quotes. With no file or no email it prints `msg: push refused — home.yml is missing or holds no git email` and exits `1` without the other checks.
- **Back-end** — when `git config user.email` differs it prints `msg: push refused — git user.email is <value or "not set">, this home commits as <email>`.
- **Back-end** — the commits a ref line adds are `<remote commit>..<local commit>`, or for a new remote ref the commits of `<local commit>` that no ref of that remote has yet. A remote commit this repository does not hold, as in a forced push without a fetch, makes that range an error in git; the line is then walked like a new remote ref, so the commits are never let through unread. For the first of them whose author or committer email differs it prints `msg: push refused — commit <short hash> has the email <address>, this home commits as <email>`, with ` (and <n> more)` when there are more.
- **Back-end** — for the first of them that adds or changes a file named `.msg-local.json`, `.env` or starting with `.env.`, in any folder, it prints `msg: push refused — commit <short hash> adds or changes <path>, which must never be pushed`, with the same ` (and <n> more)`. A commit that only deletes such a file is not a reason.
- **Back-end** — with an `sshHost`, when `git ls-remote --get-url <remote>` does not start with `git@<sshHost>:`, it prints `msg: push refused — the push goes to <address>, this home pushes through git@<sshHost>:`. Every line goes to standard error; the script exits `1` when it printed a reason and `0` otherwise.
- **Back-end** — every test points `HOME`, `MSG_HOMES` and `GIT_CONFIG_GLOBAL` at folders and files it creates under the system temporary folder and sets `GIT_CONFIG_NOSYSTEM=1`; none reads the real SSH config or git identity, and none contacts a network. A test installs the constant as `.git/hooks/pre-push` in a repository under the temporary folder and pushes to a bare repository there; for the alias cases it may run the installed script directly with the arguments and standard input git gives it, since `git ls-remote --get-url` opens no connection.

## Acceptance criteria

- [x] `(integration)` a push from a repository whose settings and commits match `home.yml`, its values quoted or not, is let through and reaches the bare repository
- [x] `(integration)` with no `home.yml`, and with one that holds no email, the push is refused with `msg: push refused — home.yml is missing or holds no git email` and no other line
- [x] `(integration)` when `git config user.email` differs from the home's email, the push is refused with the line that names both, and `not set` stands for a missing value
- [x] `(integration)` a pushed commit with another author email, and one with another committer email, is refused with the line that names its short hash and the address; with two such commits the line ends in ` (and 1 more)`
- [x] `(integration)` only the commits a push adds are checked: one with another email that the remote already has does not stop a later push, to the same branch or to a new one, and a forced push over a remote commit this repository does not hold is still checked
- [x] `(integration)` a pushed commit that adds `.msg-local.json`, `.env` or `docs/.env.work`, the first commit of the repository included, or that changes one, is refused with the line that names the commit and the path; a commit that only deletes one is let through
- [x] `(integration)` with an `sshHost`, an address that does not start with `git@<sshHost>:` is refused with the line that names the address, and one that does is let through
- [x] `(integration)` a push that only deletes a remote branch is let through, even from a repository with the wrong `user.email` or no `home.yml`; a deletion pushed together with a branch is skipped and the branch is still checked
- [x] `(integration)` a push with two different reasons prints one line for each
- [x] `(read)` the script calls no program other than git; everything else is a shell builtin

## References

- [Roadmap item](../../roadmap/06-create-a-home-with-msg-init/README.md) — the full picture

## Implement with

No project skill covers this; work directly from this file.
