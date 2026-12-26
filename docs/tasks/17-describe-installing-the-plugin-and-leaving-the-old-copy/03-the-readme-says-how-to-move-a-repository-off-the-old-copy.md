# 03 — The README says how to move a repository off the old copy

**Roadmap:** [17](../../roadmap/17-describe-installing-the-plugin-and-leaving-the-old-copy/README.md) · **Scope:** back-end · **Depends on:** 02

**Tier:** standard — steps a person follows by hand, where a wrong path deletes the wrong file

**Kind:** documentation — README.md

## Context

msg is a command-line tool for planning software work in documents. It used to install itself into each code repository: it copied instructions for the AI coding assistant, helper agents and small scripts into the repository's assistant folder, added a script that recomputes the planning tables, wrote blocks of text into the repository's build file, instruction file and ignore file, and kept the planning documents beside the code. Every repository carried its own copy.

That way of working is gone. The instructions, agents and scripts are now a plugin that the assistant loads for the whole machine, and the planning documents live in a home, a git repository of the developer's own, with one folder for each code repository. The command that wrote the old copy was removed, so nothing can update a copy that is still in a repository. It keeps working for a while, then drifts: its skills have old names, its hooks guard things that no longer exist, and its tables are computed by a script nobody maintains.

Two repositories of the developer are in that state. This slice gives the README the steps that move one, written to be followed by hand, in order. A home is created or chosen. The repository is registered in it, which makes its project folder. The planning documents are copied into that folder, together with the two parts of the old manifest that hold a project's own choices: the rule doc of each area, and the settings of unattended runs. msg then checks the copied documents, and the result is committed in the home. Only then is the old copy removed from the repository, and the part lists everything it consists of, file by file, so that a reader deletes those and nothing of their own.

One shortcut is named. In a repository where the old copy was never committed, there is nothing to undo in the history: deleting the files and restoring the ones the old copy edited is all.

The slice also adds one small test. This item adds five parts to the README in three steps, and the order they stand in is part of what was asked for. The test holds the five headings in that order, so a later edit that moves one fails a check. It tests the shape of the document and no sentence of it.

## Technical details

- **Back-end** — `README.md` gains `## Moving a repository off the old copy`, directly before `## Development`, as numbered steps to run by hand.
- **Back-end** — the steps, in order: create a home with `msg init <name>`, or pick one; `msg add-repo <path>` from the home; copy the repository's `docs/` into the project folder, and the `areas` and `autopilot` blocks of the old `project.yml` into the project folder's `project.yml`, where the `areas` block takes the place of the one `msg add-repo` wrote; `msg sync --check` in the project, with `msg sync` to rewrite a table it reports as stale; commit in the home.
- **Back-end** — the last step removes from the repository: `.claude/skills/msg-*`, `.claude/agents/msg-*`, the four files under `.claude/hooks/` (`branch-guard-pre.sh`, `branch-guard-post.sh`, `acceptance-criteria-gate.sh`, `retire-breakdown-post.sh`) and their entries in `.claude/settings.json`, `scripts/roadmap-sync.mjs`, the msg blocks of the `Makefile`, `CLAUDE.md` and `.gitignore`, the `msg-*` folders under `.agents/skills/`, `project.yml` and the moved docs. The msg blocks stand between the marker lines `# --- msg-roadmap:start` and `# --- msg-roadmap:end`, or `<!-- msg-roadmap:start -->` and `<!-- msg-roadmap:end -->` in `CLAUDE.md`; the rest of each file stays.
- **Back-end** — it ends by saying that where the old copy was never committed, deleting the files and restoring the edited ones is all.
- **Back-end** — `test/unit/docs.test.ts` gains one test: the README holds `## Install`, `## Let sessions write in the homes`, `## What a session gets`, `## The skills and agents` and `## Moving a repository off the old copy`, in this order. It joins the block "the README and msg-autopilot", which already reads the README and holds a test of the same kind; that block's name widens to `the README`. No test reads a sentence of the new parts.

## Acceptance criteria

- [ ] `(read)` `## Moving a repository off the old copy` stands before `## Development` and gives the steps in order: a home, `msg add-repo <path>`, copying `docs/` and the `areas` and `autopilot` blocks, `msg sync --check`, the commit in the home
- [ ] `(read)` its last step lists every path and block the technical details name for removal, the four hook files by name, and says how to recognise the msg blocks
- [ ] `(read)` it says what is enough where the old copy was never committed
- [ ] `(unit)` the README holds the five headings of this item, in the order the item gives

## References

- [Roadmap item](../../roadmap/17-describe-installing-the-plugin-and-leaving-the-old-copy/README.md) — the full picture
- `docs/naming.md` — the one rule doc; it holds no rule yet

## Implement with

No project skill covers this; work directly from this file.
