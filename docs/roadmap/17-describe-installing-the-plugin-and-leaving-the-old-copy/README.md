# 17 — Describe installing the plugin and leaving the old copy

**Depends on:** 16 · **Status:** done · **Estimate:** 3 · **Merged:** 2026-12-29

## Context

This project is a command-line tool called msg. It supports a way of planning software work in documents, and most of that work is done by an AI coding assistant, Claude Code. msg used to reach the assistant by copying files into each code repository: instructions the assistant follows, called skills, the helper agents those skills start, small scripts called hooks that run at fixed moments of a session, a script that recomputes the planning tables, and blocks of text in the repository's own build file and instruction file. Every repository carried its own copy, and the planning documents lay beside the code.

That has changed in two steps. The planning documents moved into a home, a git repository of the developer's own, with one folder for each code repository. And the skills, agents and hooks became a plugin: one folder that Claude Code loads for every session on the machine, so that no repository carries a copy any more. The items before this one built all of it. What is missing is the page that tells a person how to use it.

Two readers need that page. The first is anyone who sets msg up on a machine. Nothing in the README says how the plugin is switched on. It takes three commands: one that builds the command-line tool and puts it on the machine's search path, one that tells Claude Code where this checkout is, and one that installs the plugin from it. Because Claude Code is pointed at a folder on the disk, it loads the plugin in place, so a later update is a pull and a rebuild and nothing else. There is also one setting to add, once: a session is started inside a code repository, and it may only write there unless the folder of the homes is named as an extra folder it may write in. Without that line every planning skill stops at its first write.

The same reader wants to know what the plugin does once it is on, because it is on for every session, not only for msg's own projects. The README already describes the pieces one by one: the context a session is handed at its start, the guard that asks for a branch before code is edited, the notice at the end of a session. It does not say in one place what a session gets, and it does not say what happens in a repository msg has never heard of, which is: nothing, apart from the plugin's skills and agents appearing in the lists. The skills and agents themselves have new names, and the README gains one list of them.

The second reader is the developer of msg, who has two repositories still on the old copy. Nothing can update those copies now, because the command that wrote them is gone. They are moved by hand, and the README gives the steps in order: make or pick a home, register the repository, copy the planning documents and two blocks of the old manifest into the project folder, check the result, commit it in the home, and then delete from the repository everything the old installation wrote. Where the old copy was never committed, that last step is only deleting the files and restoring the ones it edited.

This is a documentation item. No code changes, no command changes, and the plugin is not switched on by this work: whether it loads is for a person to try, following the page this item writes.

## Technical Details

### Back-end

The project has no rule doc for the back-end. `docs/naming.md` is the only rule doc and holds no rule yet, so the work follows the README as it stands and the conventions in `CLAUDE.md`. The brief's guardrails hold throughout, and one of them bears on every task here: no `claude` command is run, `claude plugin validate` included. The commands below are written into the README, never tried. Every task of this item is a documentation task that changes `README.md`; the last one also adds the test named at the end.

The README gains five parts. Relative to each other they stand in this order; the parts the README already has stay where they are.

**Install.** A part `## Install`, directly after the opening paragraphs and before `## Commands`. It says:

- what must be on the `PATH`: `jq`, `git` and `node`;
- `npm install`, once in a fresh checkout, then `make install-local`, which builds the command line and links `msg` onto the `PATH`;
- `claude plugin validate plugin/` is the first thing to run, from this checkout, and checks the plugin's files;
- `claude plugin marketplace add <path of this checkout>`, then `claude plugin install msg@msg-cli`, install the plugin for the user. `msg-cli` is the name in `.claude-plugin/marketplace.json` and `msg` the name in `plugin/.claude-plugin/plugin.json`;
- because the marketplace is a local folder, the plugin loads in place: after a `git pull` and `make install-local`, a new session has the new version.

**Let sessions write in the homes.** A part `## Let sessions write in the homes`, directly after `## Install`. It says a session started in a code repository may write only there, so the folder of the homes is added to `permissions.additionalDirectories` in `~/.claude/settings.json`, once, and gives the lines to paste:

```json
{
  "permissions": {
    "additionalDirectories": ["~/msg"]
  }
}
```

It says `~/msg` is the default folder of the homes and that a machine with `MSG_HOMES` set names that folder instead.

**What a session gets.** A part `## What a session gets`, directly before `## The session context`. In a few lines it names the three things the parts below it describe, and links to each: the context at the start of a session and of a sub-agent, the branch guard, and the notice at the end of a session. It says the plugin is on for every session of the user and stays silent in a repository that is not registered, apart from its skills and agents being listed.

**The skills and agents.** A part `## The skills and agents`, directly after `## The workflow`. One table of the eighteen skills under `plugin/skills/`, each as `/msg:<name>` with one line on what it does, taken from the `description` of its `SKILL.md`; and one table of the five agents under `plugin/agents/`, each as `msg:<name>` with one line. It says the old names, `/msg-<name>` and the agent `msg-<name>`, belong to the old copy. In "Unattended runs", the sentence that says the four role agents "are installed beside the skills" is corrected: they come with the plugin.

**Moving a repository off the old copy.** A part `## Moving a repository off the old copy`, directly before `## Development`, as numbered steps to run by hand:

1. Create a home with `msg init <name>`, or pick one.
2. `msg add-repo <path>` from the home, which makes the project folder.
3. Copy the repository's `docs/` into the project folder, and the `areas` and `autopilot` blocks of the old `project.yml` into the project folder's `project.yml`, where the `areas` block takes the place of the one `msg add-repo` wrote.
4. `msg sync --check` in the project. When it reports a stale table, `msg sync` rewrites it.
5. Commit in the home.
6. Remove from the repository: `.claude/skills/msg-*`, `.claude/agents/msg-*`, the four files under `.claude/hooks/` and their entries in `.claude/settings.json`, `scripts/roadmap-sync.mjs`, the msg blocks of the `Makefile`, `CLAUDE.md` and `.gitignore`, the `msg-*` folders under `.agents/skills/`, `project.yml` and the moved docs. The msg blocks stand between the marker lines `# --- msg-roadmap:start` and `# --- msg-roadmap:end`, or `<!-- msg-roadmap:start -->` and `<!-- msg-roadmap:end -->` in `CLAUDE.md`; the rest of each file stays.

It ends with: where the old copy was never committed, deleting the files and restoring the edited ones is all.

**Test.** `test/unit/docs.test.ts` gains one test: the README holds the five headings, in this order.

### Front-end

None. The item has no screen.

### Technical References

- From the Claude Code documentation, as the brief records it on 2026-12-26: a plugin from a local-folder marketplace loads in place; files under `permissions.additionalDirectories` follow the rules of the working folder; names of a plugin's skills and agents are prefixed with the plugin's name.

## As built

- The `areas` block copied from an old manifest replaces the one msg writes. With both in the file, `msg check` still passes and only the last block is used, so the mistake is silent.
- The removal list names the documents that were moved, not `docs/` as a whole, and no restore command, because `git restore` would also drop the reader's own uncommitted edits.
- The steps do not cover what an old copy set up for Codex (`.codex/` and a block in `AGENTS.md`), nor a CI step that calls `make roadmap-check`.

## Blockers

- Whether the plugin loads cannot be tried in this run: the brief's guardrails forbid every `claude` command. The commands in `## Install` are written from the brief and from `.claude-plugin/marketplace.json`, and a person runs them first.
- The four files under `.claude/hooks/` of an old copy are `branch-guard-pre.sh`, `branch-guard-post.sh`, `acceptance-criteria-gate.sh` and `retire-breakdown-post.sh`, as this repository's own `.claude/hooks/` holds them. The README names them so a reader deletes those and no hook of their own.
