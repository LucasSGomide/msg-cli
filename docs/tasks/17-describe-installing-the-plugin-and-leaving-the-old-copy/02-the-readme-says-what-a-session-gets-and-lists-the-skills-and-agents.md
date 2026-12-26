# 02 — The README says what a session gets and lists the skills and agents

**Roadmap:** [17](../../roadmap/17-describe-installing-the-plugin-and-leaving-the-old-copy/README.md) · **Scope:** back-end · **Depends on:** 01

**Tier:** standard — a short overview and two tables copied from the plugin's own files

**Kind:** documentation — README.md

## Context

msg is a command-line tool for planning software work in documents, and it reaches the AI coding assistant Claude Code through a plugin. A plugin is on for every session of the user, in every repository, not only in the ones msg knows. Someone who installs it wants to know two things before trusting it with all of their work: what it does to a session, and what it does in a repository that has nothing to do with msg.

The README already answers the first question in pieces. One part describes the context a session is handed at its start, the paths and rules of the project it is in. One describes the guard that refuses an edit of code until a branch exists. One describes the notice at the end of a session that lists what was left half done. Each was written when its piece was built, and a reader has to find all three to see the whole.

This slice adds a short part that stands in front of those three and says, in a few lines, what a session gets, with a link to each. It also answers the second question, which is written nowhere: in a repository that is not registered with msg, the plugin does nothing. Its scripts ask msg which project the session is in, get no answer and end quietly. The only trace is that the plugin's skills and agents appear in the lists Claude Code shows.

The slice also adds the list of those skills and agents. Their names changed when they became a plugin. A skill that was called with a dash after msg is now called with a colon, and the agents follow the same pattern. The README uses the new names in its examples, but has no one place that lists them all, and a reader coming from the old installation has no way to see what became of each. The part gives one table for the eighteen skills and one for the five agents, each with a line on what it does, taken from the description the file itself carries so the two cannot drift apart at the moment of writing. It says once that the old names belong to the old copy.

## Technical details

- **Back-end** — `README.md` gains `## What a session gets`, directly before `## The session context`. It names the context at the start of a session and of a sub-agent, the branch guard and the notice at the end of a session, each with a link to the part that describes it.
- **Back-end** — it says the plugin is on for every session of the user, and stays silent in a repository that is not registered, apart from its skills and agents being listed.
- **Back-end** — `README.md` gains `## The skills and agents`, directly after `## The workflow`: one table of the eighteen skills under `plugin/skills/`, each as `/msg:<name>` with one line taken from the `description` of its `SKILL.md`, shortened where it is long.
- **Back-end** — the same part has one table of the five agents under `plugin/agents/`, each as `msg:<name>` with one line. The table of agents under "Unattended runs" stays as it is, and so do the headings of that part: tests in `test/unit/docs.test.ts` read them.
- **Back-end** — in "Unattended runs", the sentence above that table, "The four role agents it spawns are installed beside the skills", is no longer true. It says instead that they come with the plugin.
- **Back-end** — it says the old names, `/msg-<name>` for a skill and `msg-<name>` for an agent, belong to the old copy.

## Acceptance criteria

- [ ] `(read)` `## What a session gets` stands before `## The session context` and names the context, the branch guard and the end-of-session notice, each with a link
- [ ] `(read)` it says the plugin is on for every session of the user and stays silent in a repository that is not registered, apart from its skills and agents being listed
- [ ] `(read)` `## The skills and agents` follows `## The workflow` and lists each of the eighteen skills as `/msg:<name>` and each of the five agents as `msg:<name>`, one line each
- [ ] `(read)` it says the old names, `/msg-<name>` and the agent `msg-<name>`, belong to the old copy
- [ ] `(read)` "Unattended runs" says the four role agents come with the plugin, not that they are installed beside the skills

## References

- [Roadmap item](../../roadmap/17-describe-installing-the-plugin-and-leaving-the-old-copy/README.md) — the full picture
- `docs/naming.md` — the one rule doc; it holds no rule yet

## Implement with

No project skill covers this; work directly from this file.
