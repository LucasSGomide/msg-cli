# 01 — Find the current project and print it with msg where

**Roadmap:** [07](../../roadmap/07-register-a-repository-with-msg-add-repo/README.md) · **Scope:** back-end · **Depends on:** —

**Tier:** heavy — every later command finds its project through this code, so it sets the pattern they copy

## Context

This project is a command-line tool called msg. It keeps the planning documents of a code repository outside that repository, in a home. A home is a git repository of the developer's own, and it holds one folder for each code repository the developer plans. Such a folder is called a project. It is recognised by a settings file at its top.

Because the plan no longer sits next to the code, every command that works on a plan first has to answer one question: which project is meant? This slice builds the answer, and one small command that prints it.

There are two places a developer, or an assistant working for them, can be standing. The first is inside a home. Then the project is the folder directly below the top of the home that the working folder lies in. The second is inside a code repository. Then the tool looks the repository up. Each home keeps a small file, never tracked by git, that records for each of its projects where the repository is on this machine. The tool reads that file in every home and finds the project that records this repository. A repository can have several working copies checked out side by side, which git calls worktrees. All of them lead to the one repository they belong to, so all of them lead to the same project.

The command prints the folder of the project that was found, as one line with a full path, so that a script or an assistant can go there. It can also be told to start from another folder than the one it is run in.

The lookup can fail in several ways, and each one gets its own line that says what to do next: the folder is in no repository at all, the repository was never registered, two homes both claim it, the developer is in a home but in no project, or the recorded project folder is gone. A recorded place that no longer exists on the machine is ignored.

Nothing in this slice writes a file. The file that records the repositories is written by the command that registers a repository, which is a later slice; the tests here write it themselves.

It is its own slice because the commands of the next items, which recompute the roadmap tables, check a project's settings and list half-finished tasks, all start with this lookup.

## Technical details

- **Back-end** — a new `src/core/projects.ts`. `readLocal(home)` moves there from `src/commands/homes.ts`, which then imports it: it reads `<home>/.msg-local.json`, shaped `{ "projects": { "<project name>": { "path": "<absolute repository path>" } } }`, and a file that is absent or cannot be parsed records nothing. `msg homes` prints what it printed before.
- **Back-end** — `mainRepository(dir)` in the same file asks git in `dir` whether it is inside a working tree and for the common git folder (`git rev-parse --path-format=absolute --git-common-dir`), through `git()` of `src/core/git.ts`. The repository is the parent folder of that folder; when that folder is not named `.git`, it is what `git rev-parse --show-toplevel` gives. Symbolic links are resolved with `realpathSync`. A folder that is not inside a working tree gives nothing.
- **Back-end** — `findCurrentProject(start)` returns the home, the project name and the project's folder, or throws a `Refusal` of `src/core/git.ts`. When `findCurrentHome(start)` gives a home, the name is the first folder below the home's root on the path to `start`, and `<home>/<name>/project.yml` must exist. Otherwise `start` is resolved with `mainRepository`, and each home of `listHomes()` is searched for entries of `readLocal` whose path, with symbolic links resolved, is that repository; a recorded path that no longer exists matches nothing. Exactly one entry gives `<home>/<name>`, which must hold `project.yml`.
- **Back-end** — a new `src/commands/where.ts` and the `where` case in `src/cli.ts`, which already has the `root` option. The start is `--root` when given, resolved against the working folder, else the working folder. It prints the absolute path of the project's folder on one line and returns `0`; a `Refusal` is one line on standard error and `1`.
- **Back-end** — the refusals, where `<home>/<project>` is the home's folder name and the project name, and `<home>` alone is the home's absolute path:
  `error: <folder> is not inside a project of the home <home> — cd into one of its project folders, or register a repository with msg add-repo <path>`;
  `error: <folder> is not in a git repository — cd into a registered repository, or into a project folder of a home`;
  `error: <repository> is not registered in a home — cd into a home and run msg add-repo <repository>`;
  `error: <repository> is registered in two homes, as <home>/<project> and <home>/<project> — remove it from the .msg-local.json of one`, listing every entry when there are more;
  `error: <home>/<name> holds no project.yml — restore the folder, or remove <name> from <home>/.msg-local.json`;
  `error: <dir> does not exist — pass --root an existing folder`.
- **Back-end** — `src/usage.ts` gains the line for `msg where [--root <dir>]`.
- **Back-end** — every test points `HOME`, `MSG_HOMES` and `GIT_CONFIG_GLOBAL` at folders and files it creates under the system temporary folder and sets `GIT_CONFIG_NOSYSTEM=1`. The homes, repositories and worktrees of a test are ones it creates there, and it writes `.msg-local.json` itself.

## Acceptance criteria

- [ ] `(integration)` in a project folder of a home, and in a subfolder of it, `msg where` prints `<home>/<name>` as one line and returns `0`
- [ ] `(integration)` at the root of a home, and in a folder of a home that holds no `project.yml`, it returns `1` with the line that says the folder is not inside a project of the home
- [ ] `(integration)` in a repository that a home's `.msg-local.json` records, in a subfolder of it, and when the repository is reached through a symbolic link, it prints the folder of that project
- [ ] `(integration)` in a linked worktree of a recorded repository it prints the same folder as in the repository
- [ ] `(integration)` in a subfolder of a recorded repository whose common git folder is not named `.git`, such as one made with `git init --separate-git-dir`, it prints the folder of that project
- [ ] `(integration)` outside every git repository it returns `1` with the line that says so; in a repository no home records it returns `1` with the line that names `msg add-repo <repository>`
- [ ] `(integration)` a repository that two homes record returns `1` with one line that names both as `<home>/<project>`
- [ ] `(integration)` a recorded path that no longer exists matches nothing, and a recorded project whose folder holds no `project.yml` returns `1` with the line that names the folder
- [ ] `(integration)` `msg where --root <dir>` answers for `<dir>` and not for the working folder, and a `<dir>` that does not exist returns `1` with its line
- [ ] `(read)` the usage text lists `msg where [--root <dir>]`

## References

- [Roadmap item](../../roadmap/07-register-a-repository-with-msg-add-repo/README.md) — the full picture

## Implement with

No project skill covers this; work directly from this file.
