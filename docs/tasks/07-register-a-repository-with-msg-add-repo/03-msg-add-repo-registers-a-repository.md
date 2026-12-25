# 03 — Register a repository with msg add-repo

**Roadmap:** [07](../../roadmap/07-register-a-repository-with-msg-add-repo/README.md) · **Scope:** back-end · **Depends on:** 01, 02

**Tier:** heavy — it holds the check that keeps an employer's repository out of a private home, and it commits into a git repository of the developer's

## Context

This project is a command-line tool called msg. It keeps the planning documents of a code repository outside that repository, in a home: a git repository of the developer's own that is tied to one git identity. A home holds one folder for each code repository the developer plans. Such a folder is called a project. Homes can be created, but nothing can put a project into one yet. This slice builds the command that does.

The developer goes into a home and runs the command with the path of a code repository. The command creates the project folder in that home and fills it with the starting set of planning documents: a settings file, the folders for the roadmap, the tasks, the ideas still being explored and the rejected ones, each with a page that explains it, a list of requirements, and one rule document for each area of the code. Which areas there are is worked out from the repository itself, by reading which libraries it declares and which customary folders it has. The command prints what it decided and each sign that led there. The rule documents start empty.

The command then remembers where the repository is. It writes the repository's place on this machine into a small file in the home that git never tracks, under the name of the project. From then on the tool can find the project from inside the repository. Last, it commits the new project folder to the home, and only that folder. Other work in progress in the home is left exactly as it was.

It writes nothing into the code repository. After the command the repository looks as it did before.

The name of the project is taken from the name of the repository's folder, made safe for a folder name. On a terminal the developer is shown that name and can change it. The path may point anywhere inside the repository, or inside one of its extra working copies, which git calls worktrees: the command registers the repository they belong to.

The command refuses rather than guesses. The most important refusal is about identity. A home commits with one email address. Before it creates anything, the command asks git which address the repository commits with. When that differs from the home's, or the repository has none, the command stops and prints both. This is never a warning, because registering an employer's repository in a private home is how work plans end up in a private account. It also refuses a repository that is already registered, a path that is not a repository, a repository that is itself a home, and a project name that is already taken.

In this slice every repository is treated as one that already has code. The question whether a repository is new, and what a new one is asked, is the next slice.

## Technical details

- **Back-end** — a new `src/commands/add-repo.ts`, the `add-repo` case in `src/cli.ts` with the option `name`, and `recordProject(home, name, path)` in `src/core/projects.ts`, which writes `.msg-local.json` with that project added and every other entry kept, as JSON indented by two spaces with a final line break. Everything below is checked and settled before anything is written, in the order given here, and a missing `<path>` is refused before anything else is looked at.
- **Back-end** — the home is `findCurrentHome` of the working folder and needs a git name and email in `home.yml`. `<path>` is resolved against the working folder, must exist and be inside a git working tree, and is resolved with `mainRepository`. A repository that holds `home.yml` is refused, and so is one that `readLocal` of any home records. Then `git config user.email` runs in the repository, and a value that differs from the home's email, or is empty, is refused.
- **Back-end** — the name is `--name`; without it the default is the repository's folder name in lowercase with every character other than `a`–`z`, `0`–`9` and `-` turned into `-`, and on a terminal without `-y` it is asked with that default filled in (a new question in `src/prompts.ts`). It must match `^[a-z0-9][a-z0-9-]*$`, and `<home>/<name>` must not exist.
- **Back-end** — `inferProject` of the repository gives the shape and auth. As the last check, a `.msg-local.json` of the home that exists and cannot be parsed is refused, so that writing it loses nothing. Then `scaffold` of `src/core/scaffold.ts` writes into `<home>/<name>` with `areasForShape(shape, auth)`, no seeding and the running version. Then `recordProject` runs.
- **Back-end** — `git add -- <name>` and `git commit --quiet --message "chore: add project <name>" -- <name>` run in the home, with the home's own `.git` named to git as `attachRemote` in `src/commands/set-remote.ts` does, and the author and committer from `home.yml` through the environment as the first commit in `src/commands/init.ts` does. A commit that fails is reported with git's own message and `1`; the folder and the record stay.
- **Back-end** — the output, in order: `repository <path>`; `shape <shape> (inferred)`; `areas <labels, separated by commas>`; one `sign <kind>: <where>` line for each sign, or `signs none`; one `skipped <path> — cannot be read` line for each skipped file; `rule docs empty`; `created project <home>/<name>`; one `created <path>` line for each file, relative to the project folder; `recorded <repository> in .msg-local.json`; `committed chore: add project <name>`; `next: cd <repository> && msg where`.
- **Back-end** — wrong arguments, exit `2`: `error: add-repo needs a path — msg add-repo <path>` and `error: a project name is lowercase letters, digits and dashes, starting with a letter or a digit — pass --name <name>`. Refusals, exit `1`, one line each, where `<home>/<project>` is the home's folder name and the project name:
  `error: not inside a home — cd into one of the homes that msg homes lists`;
  `error: <home>/home.yml holds no git email — add git.email to it and run msg init <home's folder name> again`, and the same for the git name;
  `error: <path> does not exist — pass the path of a git repository`;
  `error: <path> is not in a git working tree — pass the path of a git repository`;
  `error: <repository> is a home, not a code repository — pass the path of the repository to plan`;
  `error: <repository> is already registered as <home>/<project> — run msg where in it to see its folder`;
  `error: <repository> commits as <email, or "no email">, the home <home's name> commits as <email> — register it in a home with that email, or set user.email in the repository`;
  `error: <home>/<name> already exists — pick another name with --name <name>`;
  `error: <home>/.msg-local.json cannot be read — fix it or delete it, then run msg add-repo again`.
- **Back-end** — `src/usage.ts` gains the line for `msg add-repo <path>` and an option block with `--name <name>`; `-y` applies to it as to `init`. Every test points `HOME`, `MSG_HOMES` and `GIT_CONFIG_GLOBAL` at folders and files it creates under the system temporary folder and sets `GIT_CONFIG_NOSYSTEM=1`; homes and repositories are ones the test creates there.

## Acceptance criteria

- [x] `(integration)` in a home, `msg add-repo <path> -y` for a repository that declares a server framework creates `<home>/<name>/` with a `project.yml` that has no `harnesses` key and lists the areas of `api`, the READMEs of the roadmap, tasks, explorations, ditched and prompts folders, `docs/requirements.md`, and one unseeded rule doc for each area, and returns `0`
- [x] `(integration)` it records the repository's path under the project name in the home's `.msg-local.json` and keeps the entries already there; for a `<path>` that is a subfolder, or a linked worktree, the recorded path is the main repository; `msg where` in the repository then prints `<home>/<name>`
- [x] `(integration)` it commits the project folder alone as `chore: add project <name>`, with the name and email of `home.yml` as author and committer; a staged change and an unstaged change elsewhere in the home are left as they were, and `.msg-local.json` is in no commit; when git refuses the commit, it returns `1` with git's own message, and the folder and the record stay
- [x] `(integration)` it writes nothing into the repository: `git status --porcelain` there prints nothing afterwards, and no file in it is new or changed
- [x] `(integration)` when the repository's `user.email` differs from the home's, and when it is not set, it returns `1` with one line that holds both, with `no email` for the one not set, and creates nothing
- [x] `(integration)` it returns `1` with its line and creates nothing: outside a home; in a home whose `home.yml` holds no git name or no git email; for a path that does not exist; for a path that is in no git working tree; for a repository that is a home; for a repository already registered in this home or in another one, naming `<home>/<project>`; for a `<home>/<name>` that exists; for a `.msg-local.json` that cannot be parsed
- [x] `(integration)` `--name` sets the project name, the default for a folder `My_App.js` is `my-app-js`, a name that does not fit and a missing `<path>` each return `2` with their line
- [x] `(integration)` the output holds, in order, the `repository`, `shape … (inferred)` and `areas` lines, one `sign` line for each sign or `signs none`, a `skipped` line for a `package.json` that is not JSON, `rule docs empty`, the `created project` line, the `created` lines, the `recorded` and `committed` lines, and `next: cd <repository> && msg where`
- [x] `(unit)` on a terminal and without `-y` the name is asked with the default filled in; with `--name` or `-y` nothing is asked
- [x] `(read)` the usage text lists `msg add-repo <path>` and `--name <name>`

## References

- [Roadmap item](../../roadmap/07-register-a-repository-with-msg-add-repo/README.md) — the full picture

## Implement with

No project skill covers this; work directly from this file.
