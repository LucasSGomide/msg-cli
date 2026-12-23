# 01 — Record of released versions

**Roadmap:** [02](../../roadmap/02-update-the-files-msg-installed/README.md) · **Scope:** back-end · **Depends on:** —

**Tier:** standard — the shape is decided, but a wrong record would later overwrite or keep the wrong files

## Context

This tool installs a few small scripts into other projects: four that guard the way an assistant works, and one that keeps the planning tables correct. A later slice adds a command that replaces old copies of these scripts with new ones. It may only do that when nobody has edited the copy. This slice builds the list that makes the difference visible.

The list holds a fingerprint of every version of each script that the project's history contains. A fingerprint is a short code calculated from the content of a file. The same content always gives the same code, and any edit gives another one. So a file whose fingerprint is on the list is a copy that nobody has touched, and a file whose fingerprint is not on it was changed by someone.

The tool can install for two assistants, Claude Code and Codex. The guarding scripts are the same for both except for a few names of folders and files, which the tool replaces while it installs. The list therefore holds separate fingerprints for each assistant, taken from the text that its projects really received.

A small program for the maintainer makes the list from the history of this project. People who use the tool never run it, and the tool itself never looks at any history. It only reads the finished list, which travels inside it.

One thing can go wrong. The maintainer changes a script and forgets to add its new fingerprint. A project with that version would then later be told that its owner had edited it. A test guards against that. It fails when the current version of a script is missing from the list, and it names the command that adds it.

It is its own slice because the list can be made and checked before anything uses it.

## Technical details

- **Back-end** — `src/core/releasedVersions.json` maps each installed path to the SHA-256 hashes (hex) of its released versions, oldest first: `.claude/hooks/<name>` and `.codex/hooks/<name>` for the four hooks, and `scripts/roadmap-sync.mjs`. Each hash is taken over the text after `normalise` (`src/core/classify.ts`).
- **Back-end** — the Codex hashes are taken over `getHarness('codex').renderText` of each version. Today's `renderText` is right for every old version: its one change since Codex support began replaces `.claude/agents/`, which none of these files names.
- **Back-end** — `src/core/released.ts` imports the JSON, so it is bundled into `dist/cli.js`, and exports a function that answers whether a text is a released version of an installed path. A path that is not in the record is never released. It is not under `templates/`, and no file there changes.
- **Back-end** — `test/tools/record-versions.ts` is the developer script, run as `npm run record-versions`. It reads every version of each template from this repository's git history, adds the one in the working tree, and writes the JSON in a form that `npm run format:check` accepts. It only adds: a hash already in the file stays, so a shallow clone loses nothing. The step that adds versions to a record and renders its text is a function that reads no git and writes no file, so a test can call it. Importing the script runs nothing.
- **Back-end** — the script needs TypeScript modules from `src/` and runs on Node 20, which cannot run TypeScript itself. It uses what is already installed (`tsup`), writes no build output that git would see, and adds no dependency.
- **Back-end** — the guard test compares the current hooks, rendered for each harness, and the current engine with the record. Its failure message names `npm run record-versions`. It reads no git history.
- **Back-end** — the git history holds four versions of `branch-guard-pre.sh`, three of `branch-guard-post.sh`, four of `acceptance-criteria-gate.sh`, three of `retire-breakdown-post.sh` and six of `roadmap-sync.mjs`.

## Acceptance criteria

- [ ] `(unit)` the current version of each hook, for each harness, and of the engine is in the record; a missing one fails with a message that names `npm run record-versions`
- [ ] `(unit)` an old released text of a hook is recognised for its installed path, with LF and with CRLF line endings
- [ ] `(unit)` the same text with one character changed is not recognised, and neither is any text for a path the record does not hold
- [ ] `(unit)` an old hook text rendered for Codex is recognised under `.codex/hooks/` and not under `.claude/hooks/` when the two texts differ
- [ ] `(read)` the record holds 4, 3, 4 and 3 hashes for the four hooks, in the order of the last Technical details bullet, for each harness, and 6 for the engine
- [ ] `(unit)` adding versions that the record already holds gives the text of the committed file, byte for byte
- [ ] `(unit)` a hash that is in the record and not among the versions found stays, and a new version is added last
- [ ] `(read)` `package.json` gains one script and no dependency

## References

- [Roadmap item](../../roadmap/02-update-the-files-msg-installed/README.md) — the full picture

## Implement with

No project skill covers this; work directly from this file.
