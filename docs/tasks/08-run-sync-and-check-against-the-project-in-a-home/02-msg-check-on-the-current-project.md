# 02 — Run msg check on the current project

**Roadmap:** [08](../../roadmap/08-run-sync-and-check-against-the-project-in-a-home/README.md) · **Scope:** back-end · **Depends on:** 01

**Tier:** standard — an existing command is pointed at a folder that is found another way

## Context

This project is a command-line tool called msg. It supports planning software work in documents, and it keeps those documents in a home: a git repository of the developer's own, outside every code repository, with one folder for each code repository the developer plans. Such a folder is called a project. At the top of every project is a settings file. It names the folders the plan is kept in, the rule documents of the project, the file that lists the requirements, and the settings that unattended runs use.

The tool has a command that checks this settings file. It reads the file and reports, line by line, each folder and document the file names and whether it really exists, which version of the tool wrote the file, and which settings an unattended run would use. When something the file names is missing, or the settings cannot be read, the command ends with a failure. Developers run it after moving or renaming a document, and assistants run it before they start work.

The command was written when the settings file lived in the code repository. It looks for the file in the folder it is run in, or in a folder it is given. That no longer finds anything: a code repository holds no planning files now, and the developer is usually standing in the code, not in the home.

This slice points the command at the right place. It uses the lookup that the tool's other commands use. Run from inside a registered code repository, or from one of its extra working copies, it finds the project that a home records for that repository. Run from inside a project folder of a home, it takes that project. The folder it can be given no longer has to be the one that holds the settings file. It stands in for the place the developer is standing in, exactly as it does for the other commands.

The report itself does not change. Every line it printed before, it prints now, for the project that was found.

One line goes away. The command used to say that the folder it was run in holds no settings file, and suggested where to run it. The lookup now fails earlier in that situation, with a line of its own that says what to do: register the repository, or go into a project folder. A second message for the same situation would only be dead code.

It is its own slice because the command that recomputes the tables is complete without it, and because it changes the meaning of an option that people already use.

## Technical details

- **Back-end** — in `src/cli.ts`, the `check` case no longer passes `--root` or the working folder to `check`. It finds the project with the shared function in `src/core/projects.ts` that `sync` and `where` use, and passes the project's folder. A refusal of that function is one line on standard error and exit code `1`.
- **Back-end** — `check(folder)` in `src/commands/check.ts` stays the function that reports on the `project.yml` of a folder. Its branch for a folder with no `project.yml`, with the line `error: no project.yml in <root> — run msg check from a folder that holds one, or pass --root <dir>`, is removed with the test of that line. Every other line of the report stays as it is.
- **Back-end** — the test in `test/integration/bin.test.ts` that runs `msg check --root <folder>` on a scaffolded folder outside a home is rewritten to a project inside a home. What it asserts about the scaffolded files and the second scaffold stays. The `linkedRun` helper of that file sets no `GIT_CONFIG_NOSYSTEM` today, so it gains it. Tests that call `check(folder)` directly stay.
- **Back-end** — `src/usage.ts`: the line for `msg check [--root <dir>]` says that it reports on the `project.yml` of the project the working folder belongs to, and that `--root` stands in for the working folder.
- **Back-end** — every test points `HOME`, `MSG_HOMES` and `GIT_CONFIG_GLOBAL` at folders and files it creates under the system temporary folder and sets `GIT_CONFIG_NOSYSTEM=1`. Homes, projects and repositories are ones the test creates there.

## Acceptance criteria

- [ ] `(integration)` in a registered repository, `msg check` prints the report of its project's `project.yml`, with a line for each path under `structure` and `areas` marked `ok` and the last line `project.yml is consistent`, and returns `0`
- [ ] `(integration)` run inside the project folder of a home, and run elsewhere with `--root <a folder of the repository>`, it reports on that project
- [ ] `(integration)` when a rule doc that the project's `project.yml` names is deleted, it marks that path `MISSING` and returns `1`
- [ ] `(integration)` in a folder that holds a `project.yml` but is in no home and in no registered repository, it returns `1` with the line of finding the current project, and prints no report
- [ ] `(read)` `src/commands/check.ts` no longer holds the `no project.yml in` line, and no test asserts it
- [ ] `(read)` the usage text says that `msg check` reports on the project the working folder belongs to

## References

- [Roadmap item](../../roadmap/08-run-sync-and-check-against-the-project-in-a-home/README.md) — the full picture

## Implement with

No project skill covers this; work directly from this file.
