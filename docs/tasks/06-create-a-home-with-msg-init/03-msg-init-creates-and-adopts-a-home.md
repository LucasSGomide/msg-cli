# 03 — msg init creates and adopts a home

**Roadmap:** [06](../../roadmap/06-create-a-home-with-msg-init/README.md) · **Scope:** back-end · **Depends on:** 01, 02

**Tier:** heavy — it is the command the next items build on, it sets a git identity, and it must write nothing when it refuses

## Context

This project is a command-line tool called msg. It is building homes: git repositories of the developer's own that hold their planning documents, outside every code repository. Each home belongs to one git identity, a name and an email address, and has a small settings file at its top that records it. Earlier slices taught the tool where homes live and how to read that file, and wrote the guard that git runs before a push from a home. This slice adds the command that creates a home.

The developer runs it with the name they want the home to have. The command asks which name and email address the home commits with, and offers what git already reports in the folder it was started from. Away from a terminal, or when told to accept defaults, it asks nothing and takes those values. Then it sets the home up in one go. It creates the folder inside the homes folder and makes it a git repository whose branch is called main. It writes the settings file, and a second file that tells git never to track three kinds of file: the one that records where repositories are on this machine, and two kinds that hold secrets. It stores the name and address in the home's own git settings, so they apply to this home and to nothing else on the machine. It installs the guard. It makes the first commit, which holds the two files. Last, it prints what it did, line by line, and the command to run next.

The same command also sets up a home that already exists. A developer who copies their home from its remote onto a second machine gets the settings file but none of the local set-up, because git settings and guards are never copied. Run on such a folder, the command takes the identity from the settings file, applies the git settings and the guard again, and changes no file.

It refuses in a few cases, each with one line that says what to do: a name of the wrong form, a folder that already holds something else, and no name or address to commit with. When it refuses, nothing has been written.

It is its own slice because a home with a plain identity is complete and useful by itself. The SSH shortcut and the remote copy are added in the slices after it.

## Technical details

- **Back-end** — a new `src/commands/init.ts`, and in `src/cli.ts` the `init` case and the options `git-name`, `git-email` and `yes` (`-y`). The name is the first positional and must match `^[a-z][a-z0-9-]*$`. The home is `<homes folder>/<name>`; the homes folder is created when missing, and a missing or empty home folder is created into.
- **Back-end** — on a terminal and without `-y`, a missing name is asked, and the git name and email not given by a flag are asked with their defaults: what `git config user.name` and `git config user.email` report in the working folder. Off a terminal or with `-y` the defaults are taken. The questions are new functions in `src/prompts.ts`, built like the ones there and called only when `isInteractive()` is true.
- **Back-end** — the steps for a new home, in order: `git init --initial-branch=main`; `git config user.name` and `user.email` in the home's own settings; the constant of `src/core/prePushHook.ts` written to `.git/hooks/pre-push` with mode `755`; `home.yml` through `renderHome` and a `.gitignore` of the three lines `.msg-local.json`, `.env` and `.env.*`; both files added and committed as `chore: create home <name>`. A commit that fails is reported with git's own message and exit code `1`.
- **Back-end** — a folder that holds `home.yml` is adopted: name and email come from that file, nothing is asked, the flags `--git-name` and `--git-email` are not read, no file in the working tree is written and no commit is made. `git init --initial-branch=main` runs first when the folder is not a repository; then the git settings and the hook are applied as above. The output starts with `adopted <home>`.
- **Back-end** — the output is one line for each thing created or set, in the order above, and the last line is `next: cd <home> && msg add-repo <path>`, with the home's absolute path and `<path>` as written. When `git config core.hooksPath` reports a value in the home, git does not run `.git/hooks/pre-push`; the output then also holds `warning: core.hooksPath is <value>, so git will not run the pre-push check in this home`.
- **Back-end** — wrong arguments, through `UsageError`, exit `2`: `error: a home name is lowercase letters, digits and dashes, starting with a letter`; `error: init needs a home name — msg init <name>`; `error: no git name — pass --git-name <name>`; `error: no git email — pass --git-email <email>`. A git name or email that holds a line break or ` #`, from a flag, a question or git, is a wrong argument too, because `home.yml` could not give it back; its `error:` line names the flag and what the value may not hold.
- **Back-end** — refusals, exit `1`, one line on standard error: `error: <folder> is not empty and holds no home.yml — pick another name, or empty the folder`; `error: <folder>/home.yml holds no git email — add git.email to it and run msg init <name> again`, and the same line with `git name` and `git.name` for a `home.yml` with no git name. Every check runs before the first write.
- **Back-end** — `src/usage.ts` gains the line for `msg init <name>` and an option block with `--git-name`, `--git-email` and `-y, --yes`. `test/unit/cli.test.ts` and `test/integration/bin.test.ts` assert today that `init` is an unknown command. Those `init` cases go; the ones for the other removed commands stay. Every test points `HOME`, `MSG_HOMES` and `GIT_CONFIG_GLOBAL` at folders and files it creates under the system temporary folder and sets `GIT_CONFIG_NOSYSTEM=1`; none reads the real SSH config or git identity, and none contacts a network.

## Acceptance criteria

- [ ] `(integration)` `msg init work --git-name <n> --git-email <e> -y` creates `<homes folder>/work`, whether the homes folder is missing or `work` is there and empty, as a repository on the branch `main` with one commit, `chore: create home work`, authored with that name and email and holding exactly `home.yml` and `.gitignore`
- [ ] `(integration)` the new home's own git settings hold that `user.name` and `user.email`, its `home.yml` holds the name and the identity, its `.gitignore` holds the three lines, and `.git/hooks/pre-push` is executable and holds the text of the pre-push check
- [ ] `(integration)` with no identity flag and no terminal, the name and email are the ones git reports in the working folder
- [ ] `(integration)` the output has a line for each thing created or set and ends with `next: cd <home> && msg add-repo <path>`; with a `core.hooksPath` in git's global settings it also holds the `warning:` line
- [ ] `(integration)` run on a folder that holds `home.yml`, a clone or not a repository yet, `init` sets the git settings and the hook from that file whatever `--git-name` and `--git-email` say, replaces an older hook, prints `adopted <home>`, changes no file in the working tree and makes no commit
- [ ] `(integration)` a name such as `Work`, `1a` or `a_b`, a missing name off a terminal, a git name or email that holds a line break or ` #`, and no git name or email given and none to default from each return `2` with their `error:` line and create no folder
- [ ] `(integration)` a folder that is not empty and holds no `home.yml`, and one whose `home.yml` holds no git name or no git email, each return `1` with their `error:` line, and nothing in them changes
- [ ] `(integration)` when the first commit fails, `init` prints git's own message and returns `1`
- [ ] `(unit)` on a terminal and without `-y`, the name, the git name and the git email that no flag gave are each asked, with the default git reports; adopting a home asks nothing
- [ ] `(read)` the usage text lists `msg init <name>` with `--git-name`, `--git-email` and `-y, --yes`

## References

- [Roadmap item](../../roadmap/06-create-a-home-with-msg-init/README.md) — the full picture

## Implement with

No project skill covers this; work directly from this file.
