# 01 — msg status --quiet prints only what is half done

**Roadmap:** [13](../../roadmap/13-keep-the-branch-guard-and-replace-the-two-gates/README.md) · **Scope:** back-end · **Depends on:** —

**Tier:** standard — one option on an existing command, with one rule for each way the project can be missing

## Context

This project is a command-line tool called msg. It supports planning software work in documents. Those documents live in a home, a git repository of the developer's own, with one folder, called a project, for each code repository. A task file in a project lists acceptance criteria as checkboxes, and a hand-run test script beside it lists steps as checkboxes too.

msg already has a command, `msg status`, that lists what is half done in the project of the repository it is run in: each task file with some boxes ticked and some not, with its count, and each test script with open steps. When nothing is half done it prints one line that says so. When the folder belongs to no project it refuses with an error line.

That is right for a person at a terminal and wrong for a script. A later slice adds a small script that runs when a session of the AI coding assistant ends and shows the developer what was left half accepted. It replaces a check that used to block a merge. The script must show something only when there is something to show, and it runs in every session on the machine, also in folders that have nothing to do with msg. So it needs a form of the command that prints the half-done lines and nothing else, and that never fails.

This slice adds that form: `msg status --quiet`. With lines to print, it prints exactly the lines the plain command prints. With none, it prints nothing, not even the line that says nothing is half done. In a folder msg does not know, whatever the reason, it prints nothing either, on either output, and it still ends successfully. The plain command is unchanged.

The command also has a form that lists every project of every home, `--all`. Nothing needs a quiet version of that, so asking for both together is treated as a mistake in the arguments.

## Technical details

- **Back-end** — `src/cli.ts` gains the boolean option `quiet` and passes it to `status` of `src/commands/status.ts`.
- **Back-end** — with `--quiet`, `status` returns the lines `halfDone` gives and nothing else, exit code `0`. With no lines it returns no output.
- **Back-end** — with `--quiet`, any refusal of `withProject` in `src/core/projects.ts` (among them a folder that does not exist, one in no git repository, a repository not registered or registered in two homes, and a home outside its project folders) gives no output on stdout, none on stderr, and exit code `0`.
- **Back-end** — `--quiet` together with `--all` is a `UsageError`, exit code `2`. Without `--quiet` the command behaves as today.
- **Back-end** — tests go in `test/integration/status.test.ts`, which already builds a home and a registered repository in a temporary folder.
- **Back-end** — `src/usage.ts` and the README's "Commands" part show `msg status [--quiet] [--all] [--root <dir>]` and say that `--quiet` prints only the lines of what is half done, nothing otherwise, and always exits `0`.

## Acceptance criteria

- [ ] `(integration)` in a registered repository with one task accepted half way, `msg status --quiet` prints exactly the lines `msg status` prints there and exits `0`
- [ ] `(integration)` in a registered repository with nothing half done, `msg status --quiet` prints nothing on stdout and stderr and exits `0`
- [ ] `(integration)` in a git repository no home has registered, in one registered in two homes, in a folder that is in no git repository, and with a `--root` that does not exist, `msg status --quiet` prints nothing on stdout and stderr and exits `0`
- [ ] `(integration)` `msg status --quiet --all` exits `2` with one `error:` line on stderr
- [ ] `(read)` the usage text and the README's "Commands" part name `--quiet` and say what it prints

## References

- [Roadmap item](../../roadmap/13-keep-the-branch-guard-and-replace-the-two-gates/README.md) — the full picture

## Implement with

No project skill covers this; work directly from this file.
