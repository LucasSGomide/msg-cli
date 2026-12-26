# 01 — The README says how to install the plugin

**Roadmap:** [17](../../roadmap/17-describe-installing-the-plugin-and-leaving-the-old-copy/README.md) · **Scope:** back-end · **Depends on:** —

**Tier:** standard — two short parts, but every command in them is one a person will type

**Kind:** documentation — README.md

## Context

msg is a command-line tool for planning software work in documents, and most of that work is done by an AI coding assistant, Claude Code. msg reaches the assistant through a plugin: one folder of instructions, helper agents and small scripts that Claude Code loads for every session on the machine. The plugin is built. The README does not yet say how a person switches it on.

This slice writes that. A reader who has cloned msg needs three things, in order. First the command-line tool itself, which one command of the build file builds and puts on the machine's search path; the plugin's scripts call it, so nothing works without it. Then two commands of Claude Code: one that tells it where this checkout is, and one that installs the plugin from there for the user. Before either, the reader is told to run the command of Claude Code that checks a plugin's files, because a plugin that does not load fails silently. The part also names the three programs that must be installed, since the plugin's scripts end quietly without them and a reader would otherwise see nothing happen and not know why.

One consequence is worth a sentence of its own. Claude Code is pointed at a folder on the disk, not at a copy, so it loads the plugin in place. An update is therefore a pull of this repository and a rebuild of the command-line tool; the next session has the new version, with nothing to reinstall.

The second part is one setting. The planning documents live in a home, a git repository of the developer's own, outside every code repository. A session is started inside a code repository and may write only there. Unless the folder that holds the homes is named in the user's settings as an extra folder a session may write in, every planning skill stops at its first write. The README gives the lines to paste, says it is done once, and says which folder to name when the homes are not in the default place.

Nothing here is tried by this work. The run that writes it is not allowed to start Claude Code, so the commands are written from what the project already decided, and a person runs them first.

## Technical details

- **Back-end** — `README.md` gains `## Install`, directly after the opening paragraphs and before `## Commands`.
- **Back-end** — it names `jq`, `git` and `node` as what must be on the `PATH`, then `npm install`, once in a fresh checkout, and `make install-local` as what builds the command line and links `msg` onto the `PATH`.
- **Back-end** — it names `claude plugin validate plugin/` as the first thing to run, from this checkout, and says it checks the plugin's files; then `claude plugin marketplace add <path of this checkout>` and `claude plugin install msg@msg-cli`, which install the plugin for the user. `msg-cli` is the name in `.claude-plugin/marketplace.json` and `msg` the name in `plugin/.claude-plugin/plugin.json`.
- **Back-end** — it says the marketplace is a local folder, so the plugin loads in place: after a `git pull` and `make install-local`, a new session has the new version.
- **Back-end** — `README.md` gains `## Let sessions write in the homes`, directly after `## Install`: a session may write only in its code repository, so the folder of the homes is added to `permissions.additionalDirectories` in `~/.claude/settings.json`, once. It gives the lines to paste as a `json` block with `"additionalDirectories": ["~/msg"]` under `"permissions"`, and says `~/msg` is the default folder of the homes and that a machine with `MSG_HOMES` set names that folder instead.
- **Back-end** — no `claude` command is run to write or check any of this.

## Acceptance criteria

- [ ] `(read)` `## Install` stands before `## Commands` and names `jq`, `git`, `node`, `npm install` for a fresh checkout and `make install-local`
- [ ] `(read)` it gives `claude plugin validate plugin/` as the first thing to run, then `claude plugin marketplace add <path of this checkout>` and `claude plugin install msg@msg-cli`
- [ ] `(read)` it says the plugin loads in place, so a `git pull` and `make install-local` are all an update takes
- [ ] `(read)` `## Let sessions write in the homes` follows it and gives the lines to paste for `permissions.additionalDirectories` in `~/.claude/settings.json`, with `~/msg` and the `MSG_HOMES` case

## References

- [Roadmap item](../../roadmap/17-describe-installing-the-plugin-and-leaving-the-old-copy/README.md) — the full picture
- `docs/naming.md` — the one rule doc; it holds no rule yet

## Implement with

No project skill covers this; work directly from this file.
