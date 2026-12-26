# 07 — Register a repository with msg add-repo

**Depends on:** 06 · **Status:** done · **Estimate:** 5 · **Merged:** 2026-12-26

## Context

This project is a command-line tool called msg. It supports a way of planning software work in documents: a roadmap, a breakdown of each roadmap item into tasks, a list of requirements, and rule documents that say how the code is to be written. The tool used to write those documents into the code repository they describe, which leaked a personal planning tool into a history that a whole team shares. The plan is therefore moving into homes. A home is a git repository of the developer's own, kept outside every code repository and tied to one git identity. The previous item built the command that creates a home. A home is still empty after that. This item puts projects into it.

A project is one folder inside a home that holds the planning documents of one code repository. The developer goes into a home and runs a command with the path of a repository. The command creates the project folder, fills it with the starting set of planning documents, and remembers which repository on this machine the folder belongs to. It writes nothing into the repository itself. That is the whole point of the move: after this command the repository looks exactly as it did before.

The command asks very little. The home is the one the developer is standing in. The name of the project is offered from the name of the repository's folder. Then it asks one question: is this a new repository or an existing one? For an existing repository it works the rest out by itself. It looks at the libraries the repository declares and at a few well-known folders, and decides from them whether the repository holds a server, a web front end, both or neither, and whether people sign in to it. That decides which rule documents the project gets. It prints what it decided and each sign that led there, so the developer can see why. The rule documents of an existing repository start empty, because rules for code that already exists have to come from that code and not from a template. For a new repository there is nothing to look at, so the command asks: what kind of project it is, whether it has sign-in, and whether to start the rule documents from the defaults that ship with the tool.

The path may point at a linked working copy of a repository, the kind git creates so that two branches can be checked out at once. The command registers the repository that the working copy belongs to, so that every working copy of one repository shares one project.

The record of which folder on the machine belongs to which project is kept in a small file in the home that git never tracks. A path on one machine means nothing on another, so the file stays local. The project folder itself is committed to the home, alone: if the developer has other work in progress in the home, the command leaves it as it is.

One check is strict on purpose. A home has one identity, and the developer has more than one. Before it creates anything, the command compares the email address the repository commits with to the one the home commits with. When they differ, or when the repository has none, it refuses and prints both. It never just warns. Registering an employer's repository in a private home is precisely how work plans end up pushed to a private account, and a warning scrolls past.

A second, small command completes the item. Run from anywhere inside a registered repository, or inside a project folder of a home, it prints the folder of the project that belongs there. The developer and their assistants use it to find the plan from the code. The way it finds the project is shared by every command the later items build: the ones that recompute the roadmap tables, check the project's settings, and list tasks that were left half done.

The help text and the main page of the project describe both commands.

## Technical Details

### Back-end

The project has no rule doc for the back-end. `docs/naming.md` is the only rule doc and holds no rule yet, so the work follows the code under `src/` and the conventions in `CLAUDE.md`. The brief's guardrails hold throughout: every test points `HOME`, `MSG_HOMES` and `GIT_CONFIG_GLOBAL` at temporary locations and sets `GIT_CONFIG_NOSYSTEM=1`, a repository in a test is one the test creates in the temporary folder, nothing under `templates/` changes, and no dependency is added.

**Projects.** A new `src/core/projects.ts` holds what the later items reuse.

- `readLocal(home)` reads the home's `.msg-local.json`, whose shape item 06 fixed as `{ "projects": { "<project name>": { "path": "<absolute repository path>" } } }`. A file that is absent or cannot be parsed records nothing. It moves here from `src/commands/homes.ts`, which then imports it; `msg homes` prints what it printed before.
- `recordProject(home, name, path)` writes the file with that project added and every other entry kept, as JSON indented by two spaces with a final line break.
- `mainRepository(dir)` asks git in `dir` whether it is inside a working tree and for the common git folder (`git rev-parse --path-format=absolute --git-common-dir`). The repository is the parent folder of that folder, which for a linked worktree is the repository the worktree belongs to. When the common git folder is not named `.git`, the repository is what `git rev-parse --show-toplevel` gives. Symbolic links are resolved with `realpathSync`. A folder that is not inside a working tree gives nothing.
- `findCurrentProject(start)` returns the home, the project name and the project's folder, or throws a `Refusal` (the class in `src/core/git.ts` that the commands of item 06 turn into exit code `1`).
  - When `findCurrentHome(start)` gives a home, the project name is the first folder below the home's root on the path to `start`, and `<home>/<name>/project.yml` must exist. At the home's root, or in a folder with no `project.yml`, it refuses.
  - Otherwise `start` is resolved with `mainRepository`. Then each home of `listHomes()` is searched for entries of `readLocal` whose path, with symbolic links resolved, is that repository. A recorded path that no longer exists matches nothing. Exactly one entry gives `<home>/<name>`, which must hold `project.yml`.

**`msg where [--root <dir>]`** lives in `src/commands/where.ts`, and `src/cli.ts` gains the case. The start is `--root` when given, resolved against the working folder, else the working folder. It prints the absolute path of the current project's folder on one line and returns `0`.

**Inferring a project.** `src/core/shapes.ts` gains `inferProject(root)`, which returns the shape, whether auth is included, the signs and the files it skipped. It replaces `detectShape`, whose six paths become its path signs. The lists sit together in that file as constants: the server frameworks, the front-end frameworks, the sign-in libraries with the two scopes `@clerk/` and `@auth0/`, and the path signs.

- It reads `package.json` at the root and in each direct child folder of `apps/`, `packages/` and `libs/`, in that order, the children sorted by name, and looks at the keys of `dependencies` and `devDependencies`.
- A server framework or one of the paths `apps/api`, `packages/api`, `src/main.ts` means api. A front-end framework or one of the paths `apps/web`, `packages/web`, `index.html` means web. Both give `both`, one gives `api` or `web`, neither gives `docs-only`.
- Auth is included when the shape has it (`supportsAuth`) and a sign-in library is found.
- Each match is one sign: its kind (`api`, `web` or `auth`) and where it was found, `<dependency> in <path of the package.json>` or `the path <path>`, paths relative to the root. Auth signs are kept only when the shape has auth.
- A `package.json` that cannot be read or parsed is skipped, and its relative path is returned.

**`msg add-repo <path>`** lives in `src/commands/add-repo.ts`, and `src/cli.ts` gains the case and the options `name`, `new`, `existing`, `shape`, `auth`, `no-auth`, `seed` and `no-seed`; `yes` is there already. Everything is checked and settled before anything is written. The steps, in order:

1. The command line is checked. No `<path>`, `--new` with `--existing`, `--auth` with `--no-auth`, `--seed` with `--no-seed`, and a `--shape` that is not `api`, `web`, `both` or `docs-only` are wrong arguments.
2. The home is `findCurrentHome` of the working folder. It needs a git name and a git email in `home.yml`, as adopting a home does.
3. `<path>` is resolved against the working folder. It must exist and be inside a git working tree, and is resolved with `mainRepository`.
4. A repository that holds `home.yml` is a home and is refused. A repository that `readLocal` of any home already records is refused, naming that home's folder name and the project.
5. `git config user.email` is run in the repository. When the value differs from the home's email, or is empty, the command refuses and prints both.
6. The project name is `--name`. Without it the default is the repository's folder name in lowercase with every character other than `a`–`z`, `0`–`9` and `-` turned into `-`; on a terminal and without `-y` the name is asked with that default filled in. A name must match `^[a-z0-9][a-z0-9-]*$`, or it is a wrong argument that names `--name`. `<home>/<name>` must not exist.
7. New or existing is `--new` or `--existing`. Without either, the default is existing when `git rev-parse --verify HEAD` succeeds in the repository, else new; on a terminal and without `-y` it is asked with that default selected.
8. For an existing repository, `inferProject` decides the shape and auth, and the rule docs are not seeded. `--shape`, `--auth`, `--no-auth`, `--seed` and `--no-seed` are then a wrong argument, because they describe a new project.
9. For a new repository, the shape is `--shape`, else asked with the shape `inferProject` found selected, else that shape. Where the shape has auth, auth is `--auth` or `--no-auth`, else asked, else included; `--auth` or `--no-auth` with a shape that has none is a wrong argument. Seeding is `--seed` or `--no-seed`, else asked, else not seeded. The questions are `askShape`, `askAuth` and `askSeed`, already in `src/prompts.ts`.
10. A `.msg-local.json` that exists and cannot be parsed is refused, so that writing it loses nothing.
11. `scaffold` from `src/core/scaffold.ts` writes the project into `<home>/<name>` with the areas of the shape (`areasForShape`), the seed answer and the running version. It already writes `project.yml` with no `harnesses` key, the READMEs of the roadmap, tasks, explorations, ditched and prompts folders, the requirements file and one rule doc per area.
12. `recordProject` records the repository's path under the project name.
13. `git add -- <name>` and then `git commit --quiet --message "chore: add project <name>" -- <name>` run in the home, with the home's own `.git` named to git as `set-remote` does, and with the author and committer taken from `home.yml` through the environment as the first commit of `init` does. A commit that names a path leaves everything else that is staged or changed in the home as it is. A commit that fails is reported with git's own message and exit code `1`; the folder and the record stay.
14. The output, in order: `repository <path>`; `shape <shape>`, followed by ` (inferred)` for an existing repository; `areas <labels, separated by commas>`; for an existing repository one `sign <kind>: <where>` line for each sign, or `signs none`, and one `skipped <path> — cannot be read` line for each skipped file; `rule docs empty` or `rule docs seeded with the defaults`; `created project <home>/<name>`; one `created <path>` line for each file, relative to the project folder; `recorded <repository> in .msg-local.json`; `committed chore: add project <name>`; and last `next: cd <repository> && msg where`.

Nothing in these steps writes below the repository at `<path>`.

**Exit codes and refusals.** As in item 06: `2` is for a command line that is wrong in itself and goes through `UsageError`; `1` is for a refusal because of what was found on the machine, one line on standard error that starts with `error:` and says what to do next.

The wrong-argument lines are:

- `error: add-repo needs a path — msg add-repo <path>`
- `error: --new and --existing contradict each other`, and the same line for `--auth` with `--no-auth` and for `--seed` with `--no-seed`
- `error: unknown shape '<value>'. Known: api, web, both, docs-only`
- `error: a project name is lowercase letters, digits and dashes, starting with a letter or a digit — pass --name <name>`
- `error: --shape, --auth and --seed describe a new project — pass --new, or leave them out`
- `error: --auth and --no-auth mean nothing for the shape <shape>`

The refusals of `add-repo` are:

- `error: not inside a home — cd into one of the homes that msg homes lists`, the line `set-remote` already prints
- `error: <home>/home.yml holds no git email — add git.email to it and run msg init <home's folder name> again`, and the same line for the git name, as `init` prints them
- `error: <path> does not exist — pass the path of a git repository`
- `error: <path> is not in a git working tree — pass the path of a git repository`
- `error: <repository> is a home, not a code repository — pass the path of the repository to plan`
- `error: <repository> is already registered as <home>/<project> — run msg where in it to see its folder`
- `error: <repository> commits as <email, or "no email">, the home <home's name> commits as <email> — register it in a home with that email, or set user.email in the repository`
- `error: <home>/<name> already exists — pick another name with --name <name>`
- `error: <home>/.msg-local.json cannot be read — fix it or delete it, then run msg add-repo again`

The refusals of finding the current project, which `where` prints and the later commands share, are:

- `error: <folder> is not inside a project of the home <home> — cd into one of its project folders, or register a repository with msg add-repo <path>`
- `error: <folder> is not in a git repository — cd into a registered repository, or into a project folder of a home`
- `error: <repository> is not registered in a home — cd into a home and run msg add-repo <repository>`
- `error: <repository> is registered in two homes, as <home>/<project> and <home>/<project> — remove it from the .msg-local.json of one`, which lists every entry when there are more than two
- `error: <home>/<name> holds no project.yml — restore the folder, or remove <name> from <home>/.msg-local.json`
- `error: <dir> does not exist — pass --root an existing folder`

In these lines `<home>/<project>` is the home's folder name and the project name, and `<home>` on its own is the home's absolute path.

**Usage text and README.** `src/usage.ts` gains the lines for `msg add-repo <path>` and `msg where [--root <dir>]` and an option block for `add-repo`. `README.md` gains the two commands in "Commands" and a section "Projects" that says what a project is, what `add-repo` asks and infers, what it creates, where the repository's path is recorded, what it refuses, and how `where` finds a project.

### Front-end

None. The item has no screen.

### Technical References

- None. The brief asked for no research.

## As built

- A repository recorded more than once always reads "registered in two homes", also with three records or two in one home.
- A linked worktree of a repository made with `--separate-git-dir`, and a symbolic link from outside a home into it, are probably not resolved. Neither was run.
- `inferProject` would throw when `apps`, `packages` or `libs` is a file and not a folder.
- The checks run in the order of the task file, so a badly formed `--name` outside a home gives the "not inside a home" refusal, exit `1`, and not exit `2`.
- When the commit of the project folder fails, the folder and the record stay and the lines up to `recorded …` are still printed.
- The README does not say that the shape, sign-in and seed options are also refused for a repository taken as existing without `--existing`, nor that a name must start with a letter or a digit.

## Blockers

- None. `git rev-parse --path-format=absolute`, which `mainRepository` relies on, needs git 2.31; this machine has 2.53.0 (`git --version`).
