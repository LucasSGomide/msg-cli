# 01 — msg context prints the project's paths and commands

**Roadmap:** [12](../../roadmap/12-tell-a-session-which-project-it-is-in/README.md) · **Scope:** back-end · **Depends on:** —

**Tier:** standard — a new command over lookups the tool already has, every case decided in the Technical details

## Context

This project is a command-line tool called msg. It supports planning software work in documents, and it keeps those documents in a home: a git repository of the developer's own, outside every code repository, with one folder for each code repository the developer plans. Such a folder is called a project. The work itself is done by an AI coding assistant in a session started inside the code repository.

That split is the difficulty this slice answers. The assistant works in one repository and has to read and write planning documents in another, somewhere else on the disk. Nothing in the code repository says where. An assistant that has to guess will look at the top of the code repository, find nothing, and either stop or create the documents in the wrong place.

This slice builds a command, `msg context`, that says where everything is. Run in a registered repository, it prints a short text in Markdown, the format the assistant reads best. First the name of the project and three full paths: the project folder, the home that holds it, and the code repository. Then the full path of each thing the assistant may need: the project's manifest, which is the file that names the planning folders; the folders for roadmap items, task breakdowns, ideas being explored and ideas rejected; the log of requirements; the folder of prompts; and each rule document with the area it covers. Last, the four commands that work on a project and what each does.

The command also works from inside the project folder in the home, where a developer may run it by hand. There the code repository is not the folder the command is run from, so it is taken from the home's own record of where the repository is on this machine.

A flag, `--short`, is accepted from the start. In this slice it changes nothing, because the long form's extra part, the planning rules, is added by the next slice. The slice after that gives the text to the assistant automatically. This one is the base they build on, and it is useful alone: a developer can run it to see what msg knows about the repository they are in.

## Technical details

- **Back-end** — a new `src/commands/context.ts` exports `context(root, options)`, which finds the project with `withProject` of `src/core/projects.ts`, as `src/commands/where.ts` does, and returns `{ code, out, err }`. `src/cli.ts` gains the `context` case and the boolean option `short`.
- **Back-end** — the output is Markdown, in this order: a heading with the project's name; three lines with the absolute paths of the project folder, the home and the code repository; a part that lists where things are; a part that lists the commands.
- **Back-end** — the code repository is the main repository of the working folder (`mainRepository`) when the command runs from a repository or a worktree of it. When it runs from inside the project folder, it is the path recorded for the project in the home's `.msg-local.json` (`readLocal`); with none recorded the line says the repository is not recorded on this machine.
- **Back-end** — where things are, as absolute paths, read through the engine's `loadConfig(<project folder>)` as `src/commands/sync.ts` does: `project.yml`, the folders under `structure` (roadmap, tasks, explorations, ditched), the requirements file, `docs/prompts/`, and one line for each entry under `areas` with the area's name and its rule doc. `loadConfig` gives the four folders as absolute paths, and the requirements file and the areas as entries of `manifestPaths` (`block`, `key`, `value`), whose `value` is relative to the project folder.
- **Back-end** — the commands, one line each with what it does: `msg sync`, `msg sync --check`, `msg status`, `msg where`.
- **Back-end** — `--root <dir>` stands in for the working folder. A refusal of finding the project is `withProject`'s result: one `error:` line on stderr, exit code `1`, nothing on stdout.
- **Back-end** — `src/usage.ts` gains the line for `msg context [--short] [--root <dir>]`. `README.md` gains the command under "Commands".
- **Back-end** — tests go in a new `test/integration/context.test.ts`. Every test points `HOME`, `MSG_HOMES` and `GIT_CONFIG_GLOBAL` at folders it creates under the system temporary folder and sets `GIT_CONFIG_NOSYSTEM=1`; homes, projects and repositories are ones the test creates there.

## Acceptance criteria

- [ ] `(integration)` in a registered repository, `msg context` prints the project's name, then the absolute paths of the project folder, the home and the code repository, and returns `0`
- [ ] `(integration)` it lists, as absolute paths inside the project folder, `project.yml`, the roadmap, tasks, explorations and ditched folders, the requirements file and `docs/prompts/`, and one line for each area of the project with its rule doc
- [ ] `(integration)` a project whose `project.yml` names another roadmap folder under `structure` is printed with that folder
- [ ] `(integration)` it lists `msg sync`, `msg sync --check`, `msg status` and `msg where`, after the paths
- [ ] `(integration)` run in a linked worktree of the repository, and run elsewhere with `--root <a folder of the repository>`, it prints the same text as from the repository, the code repository being the main repository
- [ ] `(integration)` run inside the project folder of the home, it prints the recorded path of the repository as the code repository, and says the repository is not recorded on this machine when `.msg-local.json` holds no path for the project
- [ ] `(integration)` in a git repository that no home has registered it returns `1` with the `error:` line of finding the current project and prints nothing on standard output
- [ ] `(read)` the usage text and the README's "Commands" list `msg context [--short] [--root <dir>]` and say what it prints

## References

- [Roadmap item](../../roadmap/12-tell-a-session-which-project-it-is-in/README.md) — the full picture

## Implement with

No project skill covers this; work directly from this file.
