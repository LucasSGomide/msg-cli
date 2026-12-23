# 03 — Describe msg update in the README

**Roadmap:** [03](../../roadmap/03-update-the-msg-sections-in-shared-files/README.md) · **Scope:** back-end · **Depends on:** 02

**Tier:** light — a document, with its content decided

**Kind:** documentation — README.md

## Context

The update command now does its whole job. A developer runs it in a project, and the files and sections that this tool installed come up to the version that is running. What the developer changed stays. Nothing tells people about it yet, apart from the help text of the command itself.

The main page of this project, its README, is where people learn which commands there are. It lists each of them with its options and explains what they do. This slice adds the update command to that list, with a short explanation. A reader should learn what the command replaces, what it leaves alone, and how to look first without changing anything. They should also learn what happens in a project that took only a few skills.

The page also has a paragraph that is no longer needed. It explains how someone with an older project can get two new scripts by deleting the old ones by hand and running the installer again. That was the only way until now. One sentence that names the update command says the same thing better.

Near the top, the page promises that nothing a person writes is ever overwritten, and says that running the installer again only fills in what is missing. That is still true. But a reader who wants newer versions of the tool's files needs to know where to look, so the page points to the update command there.

It is its own slice because the page can only describe the command correctly once all of it exists.

## Technical details

- **Back-end** — the command block under "Commands" in `README.md` gains `msg update [--dry-run] [--root .]`, before `msg uninstall`.
- **Back-end** — a short text in the same part says what the command replaces (skills, agents, and each hook, engine and msg section that nobody edited), what it keeps and reports, that it asks nothing, what `--dry-run` and `--root` do, and that a skills-only install gets only the skills it has.
- **Back-end** — the paragraph that begins "The branch guard hook lets it edit without a new branch" keeps its first sentence. The steps to delete `branch-guard-pre.sh` and `branch-guard-post.sh` by hand become one sentence that names `msg update`. The sentence on `msg init --shape skills-only --skills msg-address-review` stays.
- **Back-end** — the part that says re-running `init` fills only the gaps points to `msg update` for newer versions of msg's own files. Its statement that nothing is ever overwritten stays, as a statement about `init`.

## Acceptance criteria

- [ ] `(read)` `README.md` lists `msg update` with `--dry-run` and `--root` in the command block
- [ ] `(read)` `README.md` says what `msg update` replaces, what it keeps, what its two options do, and what it does in a skills-only install
- [ ] `(read)` `README.md` names `msg update` in place of the steps to delete the branch guard hooks by hand
- [ ] `(read)` `README.md` points from the part on re-running `init` to `msg update`

## References

- [Roadmap item](../../roadmap/03-update-the-msg-sections-in-shared-files/README.md) — the full picture

## Implement with

No project skill covers this; work directly from this file.
