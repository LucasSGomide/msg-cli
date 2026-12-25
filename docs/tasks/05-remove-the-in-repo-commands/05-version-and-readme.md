# 05 — Version 0.3.0 and a README for what is left

**Roadmap:** [05](../../roadmap/05-remove-the-in-repo-commands/README.md) · **Scope:** back-end · **Depends on:** 04

**Tier:** standard — the README is long, and each of its parts needs a decision: goes, stays, or loses a sentence

## Context

This project is a command-line tool called msg. For as long as it has existed, its main page has introduced it as an installer: a tool that writes a way of planning work into another project. The page lists what gets installed, explains each command and its options, shows how to keep the installed files out of git, and tells the maintainer how to install from a local build. The one-line description that the package registry shows, and the search words beside it, make the same promise.

The slices before this one removed the installer and the four commands that looked after an installation. What is left is a small tool that checks a project's settings file, prints its help and prints its version. The main page and the package description still describe the old tool. A reader who follows them would type commands that no longer exist.

This slice makes the words match the tool. The package gets a new version number, which also marks the point where the installer disappeared: a reader who still needs it can be told which version was the last to have it. The description and the search words stop promising an installer. On the main page, the parts that describe installing go. A short paragraph near the top says plainly what this version is: it writes nothing into a repository, the template files in the package are the source that a later version will deliver in another way, and the previous version is the last one with the installer.

Much of the page is not about commands at all. It explains the planning workflow, how an unattended run works, and how the review instructions behave. Those parts describe the template files, which still exist and have not changed, so they stay. Only a sentence in them that tells the reader to run a removed command is cut or reworded.

It is its own slice because it can only be written once the tool has its final shape for this item, and because it changes no behaviour apart from the version the tool prints.

## Technical details

- **Back-end** — `package.json`: `version` becomes `0.3.0`, `description` becomes `The msg planning workflow from the command line — check a project's planning docs.`, and the keyword `scaffold` goes. `package-lock.json` carries `0.3.0` in both places it names this package's version. The `files` list and the dependencies stay.
- **Back-end** — `README.md`, "Commands": the code block lists the same three as the usage text, `msg check [--root <dir>]`, `-h, --help` and `-v, --version`, and the text below it describes `check`. Everything there about `init`, `update`, `uninstall` and `add-area` goes.
- **Back-end** — `README.md` loses the sections "What it installs", "Ignoring the generated paths", "If your project uses a formatter" and "Installing from this checkout".
- **Back-end** — the opening of `README.md` stops promising an installer: its first sentence ("Scaffold an AI-assisted planning and development workflow into any project") is reworded and the `npx … init` code block goes.
- **Back-end** — `README.md` gains one short paragraph near the top: this version installs nothing into a repository; the skills, agents, hooks and engine under `templates/` are the source a later version delivers another way; `0.2.0` is the last version with `init`.
- **Back-end** — the sections on the workflow, unattended runs and code review stay. A sentence in them that tells the reader to run `init`, `update`, `uninstall`, `add-area` or `migrate-roadmap` is cut or reworded; no other sentence changes. "Development" loses a mention of `record-versions` if it has one.
- **Back-end** — a case in `test/unit/docs.test.ts` that asserts README text this slice removes is deleted; a case on text that stays keeps passing. No new test reads the README.
- **Back-end** — no file under `templates/`, `.claude/` or `scripts/` changes, and neither does the `Makefile` or `CLAUDE.md`.

## Acceptance criteria

- [ ] `(integration)` the built CLI prints `0.3.0` for `--version`
- [ ] `(read)` `package.json` has version `0.3.0`, the description above and no `scaffold` keyword, and `package-lock.json` names `0.3.0` for this package
- [ ] `(read)` the "Commands" section of `README.md` lists `msg check [--root <dir>]`, help and version, and no removed command
- [ ] `(read)` `README.md` says near the top that this version installs nothing into a repository, that the files under `templates/` are the source a later version delivers another way, and that `0.2.0` is the last version with `init`; its opening promises no scaffold
- [ ] `(read)` `README.md` has no section "What it installs", "Ignoring the generated paths", "If your project uses a formatter" or "Installing from this checkout", and nowhere tells the reader to run a removed command

## References

- [Roadmap item](../../roadmap/05-remove-the-in-repo-commands/README.md) — the full picture

## Implement with

No project skill covers this; work directly from this file.
