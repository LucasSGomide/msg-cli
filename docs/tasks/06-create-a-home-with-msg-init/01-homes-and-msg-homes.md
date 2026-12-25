# 01 — Find homes and list them with msg homes

**Roadmap:** [06](../../roadmap/06-create-a-home-with-msg-init/README.md) · **Scope:** back-end · **Depends on:** —

**Tier:** standard — new code along the lines of what exists, with the rules for finding a home decided in this file

## Context

This project is a command-line tool called msg. It supports a way of planning software work in documents. The tool is moving those documents out of the code repositories they describe and into places of the developer's own, called homes. A home is a git repository that holds one folder for each code repository the developer plans. All homes sit side by side in one folder on the machine. By default that is a folder named after the tool in the user's home directory, and the developer can name another one in an environment variable. A folder counts as a home when it has a small settings file at its top, which records the home's name and the git identity it commits with: a name, an email address and, optionally, a named shortcut from the settings of SSH, the program git connects with.

Nothing in the tool knows about homes yet. This slice adds the basic knowledge that every later command needs: where the homes folder is, which of its folders are homes, which home a given folder belongs to, and how the settings file is written and read. It also adds the first command that uses it, which lists every home on the machine.

A developer runs that command to see what they have. For each home it shows the name, the folder, the email address it commits with, the SSH shortcut or the word for none, and the address of its remote copy or a note that it is local only. Below that it lists the projects in the home. A project is a folder inside the home with its own settings file. Where the matching code repository is on this machine is recorded in a file that git does not track, because the path differs from machine to machine. The command shows that path, says when the path no longer exists, and says when this machine has no path recorded for a project. When there is no home at all, it says so and names the command that creates one.

It is its own slice because it can be built and checked with homes written by hand, before the command that creates them exists.

## Technical details

- **Back-end** — a new `src/core/homes.ts`. `homesDir()` returns `$MSG_HOMES` when it is set and not empty, else `msg` under `os.homedir()`. `listHomes()` returns the direct children of that folder that hold `home.yml`, sorted by name; a homes folder that does not exist gives none. `findCurrentHome(start)` walks up from `start` and returns the nearest folder that holds `home.yml`, or nothing.
- **Back-end** — `readHome(dir)` reads `home.yml` with `parseSimpleYaml` from `templates/scripts/roadmap-sync.mjs`, as `src/commands/check.ts` reads `project.yml`, and gives the name, the git name, the git email and the SSH alias, each possibly missing. `renderHome` writes `msg_version`, `name`, a blank line, then `git:` with `name`, `email` and, only with an alias, `sshHost`, indented by two spaces.
- **Back-end** — a new `src/core/git.ts` runs git with `spawnSync` and an argument list, never through a shell, in a folder it is given, and returns the exit code and the output.
- **Back-end** — a new `src/commands/homes.ts`, and the `homes` case in `src/cli.ts`. For each home it prints the name on its own line, then, indented, `folder`, `email`, `alias` (`none` without one), `remote` (the `origin` address as git stores it, or `local only`; `git config --get remote.origin.url` gives that, while `git remote get-url` gives it after a rewrite rule) and `projects`. It always returns `0`. A `home.yml` with no name prints the folder's name, and one with no email prints `not set` for it.
- **Back-end** — a project is a direct child folder of the home that holds `project.yml`. Its line is the project's name and the path recorded for it in the home's `.msg-local.json`, followed by `missing` when that path does not exist, or `not registered on this machine` when none is recorded. The file's shape is `{ "projects": { "<project name>": { "path": "<absolute repository path>" } } }`; one that is absent or cannot be parsed records nothing. A home with no project prints `projects  none`.
- **Back-end** — with no home the command prints `no home in <homes folder> — create one with msg init <name>`.
- **Back-end** — `src/usage.ts` gains the line for `msg homes`.
- **Back-end** — every test points `HOME`, `MSG_HOMES` and `GIT_CONFIG_GLOBAL` at folders and files it creates under the system temporary folder and sets `GIT_CONFIG_NOSYSTEM=1`; none reads the real SSH config or git identity, and none contacts a network. Homes in these tests are written by hand.

## Acceptance criteria

- [x] `(unit)` `homesDir()` is `$MSG_HOMES` when that is set, and `msg` under the home directory when it is not set or empty
- [x] `(unit)` `listHomes()` gives only the direct children that hold `home.yml`, sorted by name, and nothing when the homes folder does not exist
- [x] `(unit)` `findCurrentHome` from a folder deep inside a home gives that home, and nothing from a folder outside every home
- [x] `(unit)` what `renderHome` writes, `readHome` reads back: name, git name, email and alias; without an alias the file has no `sshHost` line
- [x] `(integration)` `msg homes` with two homes prints, for each, its name, folder, email, alias or `none`, and remote or `local only`, and returns `0`; the remote is the stored address even when a rewrite rule covers it; a `home.yml` with no name or no email prints the folder's name and `not set`
- [x] `(integration)` a project's line shows its recorded path, adds `missing` when the path is gone, and says `not registered on this machine` when none is recorded, or when `.msg-local.json` is absent or cannot be parsed; a home with no project prints `projects  none`
- [x] `(integration)` with no home, `msg homes` prints `no home in <homes folder> — create one with msg init <name>` and returns `0`
- [x] `(read)` the usage text lists `msg homes`

## References

- [Roadmap item](../../roadmap/06-create-a-home-with-msg-init/README.md) — the full picture

## Implement with

No project skill covers this; work directly from this file.
