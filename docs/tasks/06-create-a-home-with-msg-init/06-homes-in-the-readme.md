# 06 — Describe homes in the README

**Roadmap:** [06](../../roadmap/06-create-a-home-with-msg-init/README.md) · **Scope:** back-end · **Depends on:** 05

**Tier:** light — a document, written from commands that exist

**Kind:** documentation — README.md

## Context

This project is a command-line tool called msg. Its main page tells a new reader what the tool is and which commands it has. After the last round of changes the page says, correctly, that the tool writes nothing into a code repository, and it lists one command. Since then three commands were added. One creates a home, which is a git repository of the developer's own for their planning documents, kept outside every code repository and tied to one git identity. One attaches a remote copy to a home. One lists the homes on the machine. The page does not mention any of them, and it does not say what a home is.

This slice adds that. A reader of the page should come away knowing what a home is and why it exists: so that a personal planning tool stays out of a history that a team shares, and so that a plan is committed and pushed under the right identity on a machine that has two. They should find the three commands where the page lists commands. They should learn where homes live on the machine and how to choose another place. They should see what the command that creates a home asks for, what it sets, and which options answer its questions in advance. They should know that a guard runs before every push from a home, and what it stops: a wrong email address in the settings or in a commit, a push that does not go through the home's SSH shortcut, and files that must never leave the machine. And they should know that the same command sets up a home that was copied from its remote onto another machine.

The page is for people who want to use the tool. It does not need to repeat every error message or every rule of the guard word for word. It needs to be true, and short enough to be read.

It is its own slice because it can only be written once the three commands exist and behave as they will.

## Technical details

- **Back-end** — `README.md`, "Commands": the code block gains `msg init <name> [--git-name <name>] [--git-email <email>] [--ssh-host <alias|none>] [--remote <address>] [-y]`, `msg set-remote <address>` and `msg homes`, each with a sentence or two below.
- **Back-end** — `README.md` gains a section "Homes" after "Commands": what a home is, that homes live in `$MSG_HOMES` or `~/msg`, what `init` asks and sets, the files it writes (`home.yml`, `.gitignore`), what the pre-push check refuses, and that `msg init <name>` on a cloned home applies the git settings and the check again.
- **Back-end** — the paragraph near the top that says this version installs nothing into a repository stays. One sentence in it changes, because `init` exists again: `0.2.0` is the last version whose `init` writes into a repository. No other section changes, and no test reads the README.

## Acceptance criteria

- [ ] `(read)` the "Commands" section of `README.md` lists `msg init <name>` with its five options, `msg set-remote <address>` and `msg homes`
- [ ] `(read)` `README.md` has a "Homes" section that says what a home is and that homes live in `$MSG_HOMES`, or `~/msg` when it is not set
- [ ] `(read)` the section names `home.yml` and `.gitignore`, what `init` asks, and what it sets in the home's git settings, the rewrite rule for an SSH alias included
- [ ] `(read)` the section says what the pre-push check refuses, and that running `msg init <name>` on a cloned home sets it up again
- [ ] `(read)` the paragraph near the top says that `0.2.0` is the last version whose `init` writes into a repository

## References

- [Roadmap item](../../roadmap/06-create-a-home-with-msg-init/README.md) — the full picture

## Implement with

No project skill covers this; work directly from this file.
