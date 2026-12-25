# 02 — List what is half done in every project with --all

**Roadmap:** [09](../../roadmap/09-list-what-is-half-done-with-msg-status/README.md) · **Scope:** back-end · **Depends on:** 01

**Tier:** standard — a second mode of an existing command, over folders the tool already lists

## Context

This project is a command-line tool called msg. It supports planning software work in documents, and it keeps those documents in homes. A home is a git repository of the developer's own, outside every code repository. It holds one folder for each code repository the developer plans, and such a folder is called a project. A developer can have more than one home, for example one for work and one for personal projects, because each home commits with its own identity. All homes sit side by side in one folder on the machine.

The tool has a command that lists what is half done in the project the developer is working in: each task file whose acceptance checkboxes are partly ticked, with the count, and each script of hand-run steps that still has an open step, with the number open.

This slice adds a second mode to that command, which looks at everything at once. A developer who works across several repositories asks one question at the end of the day: did I leave anything half accepted, anywhere? With this mode the command goes through every home on the machine, and in each home through every project, and prints for each one what the first mode would print. Each project gets a heading made of the name of its home's folder and its own name, so two projects with the same name in different homes can be told apart. A project with nothing half done still gets its heading, with a line that says so, so the developer can see that it was looked at.

This mode does not start from a code repository. It walks the folders of the homes directly. A home also keeps a note, private to the machine, of where each project's code repository is, and this mode does not read it. So a project whose code repository was moved or deleted is listed like any other, which matters because its half-accepted tasks are still half accepted.

Because it needs no current project, this mode has no way to refuse. When there is no project in any home it says so in one line and names the command that registers a repository. It always ends successfully.

This is its own slice because it adds a way of choosing projects and a way of printing them, and reuses unchanged how one project is read.

## Technical details

- **Back-end** — `src/commands/status.ts` gains the `--all` mode: it goes through `listHomes()` of `src/core/homes.ts`, and in each home through the direct child folders that hold `project.yml`, sorted by name, as `describeProjects` in `src/commands/homes.ts` finds them. It reads no `.msg-local.json` and calls no git.
- **Back-end** — for each project it prints the heading `<home's folder name>/<project name>`, then the lines of task 01's function for that project's folder, each indented by two spaces, or `  nothing half done` when there are none. A project whose docs the engine cannot read prints the indented `cannot read the docs — …` line and the next project still follows.
- **Back-end** — with no project in any home it prints `no project in <homes folder> — register a repository with msg add-repo <path>`, with `homesDir()` as the folder.
- **Back-end** — it returns `0` always and writes nothing on standard error. `--root` is not read with `--all`, so no working folder or lookup can fail.
- **Back-end** — `src/cli.ts` gains the boolean option `all`, read by the `status` case only; `src/usage.ts` changes the line to `msg status [--all] [--root <dir>]` and says what `--all` covers.
- **Back-end** — tests go in `test/integration/status.test.ts`. Every test points `HOME`, `MSG_HOMES` and `GIT_CONFIG_GLOBAL` at folders and files it creates under the system temporary folder and sets `GIT_CONFIG_NOSYSTEM=1`. Homes, projects and repositories are ones the test creates there.

## Acceptance criteria

- [ ] `(integration)` with two homes that hold three projects between them, `msg status --all` prints one `<home's folder name>/<project name>` heading for each project, homes in the order `msg homes` lists them and projects by name, and returns `0`
- [ ] `(integration)` under a project's heading it prints the lines `msg status` prints for that project, each indented by two spaces
- [ ] `(integration)` a project with nothing half done prints its heading followed by `  nothing half done`
- [ ] `(integration)` a project whose registered repository folder was deleted is listed with its heading and its lines
- [ ] `(integration)` run from a folder that is in no home and no git repository, also with a `--root` that does not exist, it prints the same output as from inside a home, nothing on standard error, and returns `0`
- [ ] `(integration)` with no project in any home it prints `no project in <homes folder> — register a repository with msg add-repo <path>` and returns `0`
- [ ] `(integration)` when one project's roadmap cannot be read, its heading is followed by the `cannot read the docs — ` line, the projects after it are still listed, and it returns `0`
- [ ] `(read)` the usage text lists `msg status [--all] [--root <dir>]` and says that `--all` covers every project of every home

## References

- [Roadmap item](../../roadmap/09-list-what-is-half-done-with-msg-status/README.md) — the full picture

## Implement with

No project skill covers this; work directly from this file.
