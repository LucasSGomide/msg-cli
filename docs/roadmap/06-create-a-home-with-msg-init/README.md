# 06 — Create a home with msg init

**Depends on:** 05 · **Status:** done · **Estimate:** 8 · **Merged:** 2026-12-26

## Context

This project is a command-line tool called msg. It supports a way of planning software work in documents: a roadmap, a breakdown of each roadmap item into tasks, and rule documents. Until recently the tool wrote those documents into the code repository they describe. That leaks a personal planning tool into a history that a whole team shares, so the tool is moving the plan somewhere else. The previous item removed the commands that wrote into a code repository. This item builds the place the plan moves to.

That place is called a home. A home is a git repository of the developer's own, kept outside every code repository. Later items put one folder into it for each code repository the developer plans. All homes live side by side in one folder on the machine, which is a folder named after the tool in the user's home directory unless the developer names another one in an environment variable. A home is recognised by a small settings file at its top. A developer can have more than one, and the usual reason is that they have more than one identity.

Identity is what this item is really about. Many developers use one machine for private work and for an employer. Git signs every commit with a name and an email address, and pushes through an account. A plan written for the employer must be committed with the work address and pushed with the work account, and a private plan with the private ones. Getting this wrong is easy and hard to undo: a commit with the wrong address stays in a history forever once it is pushed. The developer in question also lets assistants commit for them, from any terminal, and an assistant does not stop to ask which identity is meant.

So the command that creates a home asks once which identity the home has, and then makes the home enforce it. It asks for the name and email address to commit with, and offers what git already reports as the default. It asks which account to push with. On a machine with two accounts for the same hosting service, the usual way to tell them apart is a named shortcut in the settings of SSH, the program git uses to connect. The command lists those shortcuts and lets the developer pick one, or none. It also asks for the address of a remote copy, which is optional.

Then it sets the home up. It creates the folder and makes it a git repository. It writes the settings file with the chosen identity, and a second file that tells git never to track a few files that are private to one machine or hold secrets. It stores the name and address in the home's own git settings, so that they apply there and nowhere else. When a shortcut was picked, it adds a rule that makes git rewrite an ordinary address of the hosting service into one that goes through the shortcut. It makes the first commit.

It also installs a guard that git runs before every push from the home. The guard is a short shell script that needs nothing but git, so it works on a machine without this tool. It reads the settings file and stops the push when something does not match: the configured address is not the home's, a commit about to be pushed was made with another address, the push would not go through the home's shortcut, or a commit contains one of the private files. It prints one line for each reason.

A home that was copied from its remote onto a second machine has the settings file and none of the local set-up. Running the same command on it applies the git settings and the guard again and changes no file.

Two smaller commands complete the item. One attaches a remote copy to an existing home, or replaces it, and shows the address a push will really use after the rewrite rule. It only accepts addresses of the kind that go through SSH, and it never connects to anything. The other lists every home on the machine with its identity, its shortcut and its remote, and the projects in it.

The help text and the main page of the project describe the three commands.

## Technical Details

### Back-end

The project has no rule doc for the back-end. `docs/naming.md` is the only rule doc and holds no rule yet, so the work follows the code under `src/` and the conventions in `CLAUDE.md`. The brief's guardrails hold throughout: every test points `HOME`, `MSG_HOMES` and `GIT_CONFIG_GLOBAL` at temporary locations and sets `GIT_CONFIG_NOSYSTEM=1`, a remote in a test is a bare repository in the temporary folder, nothing under `templates/` changes, and no dependency is added.

**Homes.** A new `src/core/homes.ts` holds what every later item reuses. `homesDir()` returns `$MSG_HOMES` when it is set and not empty, else `msg` under `os.homedir()`. `listHomes()` returns the direct children of that folder that hold `home.yml`, sorted by name; a homes folder that does not exist gives none. `findCurrentHome(start)` walks up from `start` and returns the nearest folder that holds `home.yml`, or nothing. `readHome(dir)` reads `home.yml` with the engine's `parseSimpleYaml` from `templates/scripts/roadmap-sync.mjs`, as `src/commands/check.ts` reads `project.yml`, and gives the name, the git name, the git email and the SSH alias, each possibly missing. `renderHome` writes the file: `msg_version`, `name`, a blank line, then `git:` with `name`, `email` and, only when an alias was picked, `sshHost`, indented by two spaces.

**Git and SSH.** A new `src/core/git.ts` runs git with `spawnSync` and an argument list, never through a shell, in a folder it is given, and returns the exit code and the output. A new `src/core/sshConfig.ts` reads `.ssh/config` under `os.homedir()`. A missing file gives no entry. Keywords are read without regard to case. It lists the `Host` lines that hold one name with none of `*`, `?` and `!`, in file order, and gives the first `HostName` of such an entry's block. A block ends at the next `Host` or `Match` line. `Include` lines are not followed.

**`msg init <name>`** lives in `src/commands/init.ts`, and `src/cli.ts` gains the case and the options `git-name`, `git-email`, `ssh-host`, `remote` and `yes` (`-y`). The steps, in order:

1. The name comes from the first positional. Without one it is asked on a terminal, and is a wrong argument otherwise. It must match `^[a-z][a-z0-9-]*$`.
2. The home is `<homes folder>/<name>`. The homes folder is created when missing. A folder that exists, is not empty and holds no `home.yml` is refused.
3. A folder that holds `home.yml` is adopted: the name, email and alias come from that file, nothing is asked, `--git-name`, `--git-email` and `--ssh-host` are not read, and no file is written. A `home.yml` with no git name or no git email is refused. Steps 6, 7 and 9 then run, with `git init --initial-branch=main` first when the folder is not a git repository.
4. Otherwise the four values are settled. On a terminal and without `-y`, each one not given by a flag is asked, with its default: the git name and email that `git config user.name` and `git config user.email` report in the working folder, the alias as a list of the entries of the SSH config plus `none` with `none` first, and the remote as a text that may stay empty for local only. Off a terminal or with `-y` the defaults are taken, and a missing name or email is a wrong argument that names the flag. A git name or email that holds a line break or ` #` is a wrong argument, because `home.yml` could not give it back.
5. An alias other than `none` must be an entry of the SSH config with a `HostName`; otherwise the command refuses before it writes anything. So does a `--remote` address that `set-remote` would refuse.
6. `git init --initial-branch=main` runs in the home when it is not a repository yet. `git config user.name` and `git config user.email` are set in the home's own settings. With an alias, `url.git@<alias>:.insteadOf` is set to `git@<HostName>:`, replacing an older value.
7. The pre-push check is written to `.git/hooks/pre-push` with mode `755`, replacing what is there.
8. `home.yml` and `.gitignore` are written. `.gitignore` holds the three lines `.msg-local.json`, `.env` and `.env.*`. Both files are added and committed as `chore: create home <name>`. A commit that fails is reported with git's own message and exit code `1`.
9. With a remote, the steps of `set-remote` run.
10. The output is one line for each thing created or set, in the order above, and the last line is `next: cd <home> && msg add-repo <path>`, where `<home>` is the home's absolute path and `<path>` stays as written. An adopted home prints `adopted <home>` first and the same lines for what was set. When `git config core.hooksPath` reports a value in the home, git does not run `.git/hooks/pre-push`, so the output also holds `warning: core.hooksPath is <value>, so git will not run the pre-push check in this home`.

**The pre-push check.** Its text is one constant in a new `src/core/prePushHook.ts`, so the single bundle carries it and nothing is added under `templates/`. It is a POSIX `sh` script that uses shell builtins and git only: no node, no msg, no other program. Git passes it the remote's name as the first argument and one line for each pushed ref on standard input: local ref, local commit, remote ref, remote commit. It reads `git.email` and `git.sshHost` from the `git:` block of `home.yml` at the top of the working tree, strips quotes, and then:

- with no `home.yml` or no email, prints `msg: push refused — home.yml is missing or holds no git email` and exits `1` without the other checks;
- when `git config user.email` differs from the email, prints `msg: push refused — git user.email is <value or "not set">, this home commits as <email>`;
- for each ref line whose local commit is not all zeros, it walks the commits that the push adds: `<remote commit>..<local commit>`, or for a new remote ref the commits of `<local commit>` that no ref of that remote has yet. A line whose local commit is all zeros is a deletion and is skipped;
- when one of those commits has an author or committer email that differs, prints `msg: push refused — commit <short hash> has the email <address>, this home commits as <email>`, for the first such commit, followed by ` (and <n> more)` when there are more;
- when one of those commits adds or changes a file named `.msg-local.json`, `.env` or starting with `.env.`, in any folder, prints `msg: push refused — commit <short hash> adds or changes <path>, which must never be pushed`, for the first such commit, with the same ` (and <n> more)`. A commit that only deletes such a file is not a reason;
- with an `sshHost`, when `git ls-remote --get-url <remote>` does not start with `git@<sshHost>:`, prints `msg: push refused — the push goes to <address>, this home pushes through git@<sshHost>:`.

Every line goes to standard error. The script exits `1` when it printed a reason and `0` otherwise. A push whose every ref line is a deletion exits `0` before any check, the one on `home.yml` included.

**`msg set-remote <address>`** lives in `src/commands/set-remote.ts`. The home is `findCurrentHome` of the working folder. The address must match `git@<host>:<path>` or `ssh://git@<host>/<path>`; a trailing `.git` is allowed and not required. With an alias in `home.yml`, `<host>` must be the alias or its `HostName` in the SSH config. It runs `git remote add origin <address>`, or `git remote set-url origin <address>` when `origin` exists, with the address as typed. It prints `origin was <old address>` when it replaced one, then `origin is <address>`, then `pushes go to <what git ls-remote --get-url origin prints>`. `git ls-remote --get-url` opens no connection. In a home with an alias, when that last address does not start with `git@<alias>:`, it adds the line `the pre-push check will refuse this address — use git@<alias>:<path>`: this is the `ssh://` form, which the rewrite rule does not cover.

**`msg homes`** lives in `src/commands/homes.ts`. For each home of `listHomes()` it prints the name on a line of its own, then, indented, `folder`, `email`, `alias` (`none` without one), `remote` (the `origin` address as git stores it, or `local only`) and `projects`. A project is a direct child folder of the home that holds `project.yml`. Its line is the project's name and the repository path recorded for it in the home's `.msg-local.json`, followed by `missing` when that path does not exist, or `not registered on this machine` when the file records none. `.msg-local.json` is written by a later item; its shape is fixed here as `{ "projects": { "<project name>": { "path": "<absolute repository path>" } } }`, and a file that is absent or cannot be parsed counts as recording nothing. A home with no project prints `projects  none`. A `home.yml` with no name prints the folder's name, and one with no email prints `not set`. With no home at all the command prints `no home in <homes folder> — create one with msg init <name>`. It always returns `0`.

**Exit codes and refusals.** `2` is for a command line that is wrong in itself: an unknown command or flag, a missing argument with no default, a name or address of the wrong form. These go through `UsageError`, which `src/cli.ts` already turns into one `error:` line and `2`. `1` is for a command that understood its arguments and refuses because of what it found on the machine. Each refusal is one line on standard error that starts with `error:` and says what to do next:

- `error: <folder> is not empty and holds no home.yml — pick another name, or empty the folder`
- `error: <folder>/home.yml holds no git email — add git.email to it and run msg init <name> again`, and the same line for a missing git name
- `error: no Host <alias> in ~/.ssh/config — add it and run msg init <name> again` and `error: Host <alias> in ~/.ssh/config has no HostName — add one and run msg init <name> again`, from `set-remote` in a home whose alias this machine's SSH config does not resolve
- `error: no Host <alias> in ~/.ssh/config — add it, or pass --ssh-host none`
- `error: Host <alias> in ~/.ssh/config has no HostName — add one, or pass --ssh-host none`
- `error: not inside a home — cd into one of the homes that msg homes lists`
- `error: <host> is neither the SSH alias <alias> nor its HostName <HostName> — use git@<alias>:<path>`

The wrong-argument lines are `error: a home name is lowercase letters, digits and dashes, starting with a letter`, `error: init needs a home name — msg init <name>`, `error: no git name — pass --git-name <name>`, `error: no git email — pass --git-email <email>`, `error: use the SSH address, git@host:owner/repo` and `error: set-remote needs an address — msg set-remote git@host:owner/repo`.

**Prompts.** `src/prompts.ts` gains the questions for the home name, the git name, the git email, the SSH alias and the remote, built on `@clack/prompts` like the ones there. Each is called only when `isInteractive()` is true and `-y` was not given.

**Usage text and README.** `src/usage.ts` gains the lines for `init`, `set-remote` and `homes` and an option block for `init`. `README.md` gains the three commands in "Commands" and a section "Homes" that says what a home is, where homes live, what `init` asks and sets, what the pre-push check refuses, and how a cloned home is set up with the same command. The paragraph that says this version installs nothing stays, with one sentence changed: `0.2.0` is the last version whose `init` writes into a repository.

### Front-end

None. The item has no screen.

### Technical References

- None. The brief asked for no research.

## As built

- The pre-push check compares the address git passes as its second argument as well as `git ls-remote --get-url`, so a `pushurl` set by hand is seen. The plan had only the second.
- It has one refusal the plan did not list, `git cannot read the commits to be sent`, and no test covers it.
- A `core.hooksPath` in the home makes git skip the check. `init` prints a `warning:` line and changes no setting.
- After a first commit that failed, `home.yml` is on disk, so a second `msg init` adopts the folder and never makes that commit.
- `set-remote` in a home whose alias this machine does not resolve refuses whatever the address. Changing `sshHost` in `home.yml` leaves the old alias's rewrite rule in place.
- An `ssh://` address with a port is refused, an extra positional argument is ignored, and an empty answer shows `undefined` in the prompt before the error.
- The README's "Homes" part gives the steps of `init` in the reverse of the order the code runs them, and "asks for what it is missing" holds on a terminal only.

## Blockers

- None.
