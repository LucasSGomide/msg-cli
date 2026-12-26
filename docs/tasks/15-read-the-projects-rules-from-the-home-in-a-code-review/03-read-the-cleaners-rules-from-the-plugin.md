# 03 — Read the cleaner's rules from the plugin

**Roadmap:** [15](../../roadmap/15-read-the-projects-rules-from-the-home-in-a-code-review/README.md) · **Scope:** back-end · **Depends on:** 02

**Tier:** standard — a small change, but it decides where a file of the plugin is found from a script inside it

## Context

msg ships a code review for the AI coding assistant Claude Code, and it also ships a clean-up agent. The clean-up agent runs at the end of an unattended build and removes what the work did not need: a test that proves nothing, a comment that repeats the code, a document nobody asked for. Its file says what counts as not needed.

The review looks for the same things in a change a person wrote. So that the two agree, the script that prepares a review adds the clean-up agent's file to the rules the reviewing agents read. A reviewer then calls something removable only when the clean-up agent would have removed it.

The script looks for that file in the code repository under review, in the two folders where msg used to install its agents, one for Claude Code and one for another assistant called Codex. msg no longer installs anything into a code repository. Its agents are part of a plugin, a folder Claude Code loads from where it is installed on the machine, and the review script is part of the same plugin. In a repository set up the new way the script finds no such file, and the review silently loses that rule.

This slice makes the script read the file from the plugin it belongs to. The script knows its own location, and the agent's file sits at a fixed place from there, so no setting and no search is needed. The file is copied into the temporary folder of the run with the other rules, under a name that says it comes from the plugin. The two old places are no longer read: a file left there by an old installation describes an older clean-up agent, and two copies of a rule that disagree are worse than one.

It is its own slice because it stands apart from the project folder: the file comes from the plugin whether or not the repository is registered.

## Technical details

- **Back-end** — in `gatherRules` of `plugin/skills/code-review/review.mjs`, the loop over `.claude/agents/msg-cleaner.md` and `.codex/agents/msg-cleaner.toml` is removed.
- **Back-end** — the script copies `agents/cleaner.md` of the plugin to `rules/plugin/agents/cleaner.md` in the run folder and adds it to the rules with the label `what msg calls not needed`. The plugin's folder is two folders above the script's own folder, found with `fileURLToPath(import.meta.url)` as the briefs are.
- **Back-end** — when that file does not exist, nothing is added and nothing fails.
- **Back-end** — the file is added with or without a project folder.
- **Back-end** — `plugin/skills/code-review/reviewer-brief.md` says "the project's `msg:cleaner` agent" and "the project's file wins". The file is now msg's own: the sentence says msg's `msg:cleaner` agent, and that its file wins.

## Acceptance criteria

- [x] `(integration)` after `prepare`, the run folder holds `rules/plugin/agents/cleaner.md` with the text of `plugin/agents/cleaner.md`, and `context.md` lists it with the label `what msg calls not needed`
- [x] `(integration)` a `.claude/agents/msg-cleaner.md` in the repository under review is not listed among the rules
- [x] `(integration)` `prepare` run from a copy of the `code-review` folder alone, with no plugin around it, succeeds and lists no such rule
- [x] `(read)` the loop over the `.claude` and `.codex` agent files is gone, and `review.mjs` names `msg-cleaner` nowhere
- [x] `(read)` `reviewer-brief.md` no longer calls the `msg:cleaner` agent's file the project's

## References

- [Roadmap item](../../roadmap/15-read-the-projects-rules-from-the-home-in-a-code-review/README.md) — the full picture
- `docs/naming.md` — the one rule doc; it holds no rule yet

## Implement with

No project skill covers this; work directly from this file.
