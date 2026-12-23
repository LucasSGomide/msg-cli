# 01 — Record the released sections

**Roadmap:** [03](../../roadmap/03-update-the-msg-sections-in-shared-files/README.md) · **Scope:** back-end · **Depends on:** —

**Tier:** standard — it extends a record, a script and a test that exist, with one new shape

## Context

This tool adds a section of its own to files that belong to a project's owner. One is the file with instructions that an assistant reads when it opens the project. It has a different name for each of the two supported assistants, Claude Code and Codex. The other is the file that lists the project's short commands. Two marker lines show where the tool's section begins and ends.

The update command will soon replace old copies of these sections. It may only do so when nobody edited the text, so it needs to recognise every version the tool has released. For whole files, that already works. The tool carries a list of fingerprints, which are short codes calculated from a text, and a small program for the maintainer makes that list from the history of this project. This slice adds the sections to the same list, the same program and the same test.

The section in the instructions file is special. In its middle stands the list of the project's own areas, which differs in every project, and owners write their own text there too. So one fingerprint of the whole section would never match. Instead, the list holds two fingerprints for each version, one for the text before the areas and one for the text after them. Each comes with its length, so that a later step knows how much text to compare. The section with the short commands has no such gap, and one fingerprint is enough.

The guard works as before. When the maintainer changes one of these sections and forgets to add its fingerprints, a test fails and names the command that adds them.

It is its own slice because the list can be made and checked before the command uses it. Nothing changes yet for someone who runs the tool.

## Technical details

- **Back-end** — `src/core/releasedVersions.json` gains `CLAUDE.md` and `AGENTS.md`, each with one entry for every released version of `templates/project/claude-block.md`, oldest first. An entry holds the length and the SHA-256 of the part before `{{areas}}` and of the part after it.
- **Back-end** — for `AGENTS.md`, both parts go through `getHarness('codex').renderText` before they are measured and hashed.
- **Back-end** — `src/core/releasedVersions.json` gains `Makefile`, with the hash of the whole section for each version of `templates/project/Makefile.block` that has the marker pair. The first version has none and is left out, so there is one hash today.
- **Back-end** — every part is taken over normalised text, from the start marker to the end marker, both included, with no newline before the first or after the last. Lengths count the characters of that text.
- **Back-end** — `src/core/released.ts` gives the released versions of a section for a path. `isReleased` keeps working for whole files, and answers no for the paths of the instructions sections.
- **Back-end** — `npm run record-versions` (`test/tools/record-versions.ts`) adds the versions of both templates. It still only adds, and leaves the hashes of the whole files as they are.
- **Back-end** — the record passes `npm run format:check` exactly as the script writes it, with nothing added to `.prettierignore`. Prettier puts a list with one hash, as `Makefile` has, on one line, and `JSON.stringify` does not. So `addVersions` formats its text as Prettier does; `prettier` is already a dev dependency.
- **Back-end** — the guard in `test/unit/released.test.ts` covers the current sections for each harness and the `Makefile`, with the same message, and reads no git history.
- **Back-end** — no file under `templates/` changes.

## Acceptance criteria

- [ ] `(unit)` the current instructions section for each harness and the current `Makefile` section are in the record; a missing one fails with a message that names `npm run record-versions`
- [ ] `(unit)` adding versions that the record already holds gives the text of the committed file, byte for byte, sections included
- [ ] `(unit)` a section version that is in the record and not among the versions found stays, and a new version is added last
- [ ] `(read)` the record holds twelve entries for `CLAUDE.md`, twelve for `AGENTS.md` and one for `Makefile`, and the hashes of the whole files are unchanged

## References

- [Roadmap item](../../roadmap/03-update-the-msg-sections-in-shared-files/README.md) — the full picture

## Implement with

No project skill covers this; work directly from this file.
