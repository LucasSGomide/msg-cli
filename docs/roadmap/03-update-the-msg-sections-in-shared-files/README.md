# 03 — Update the msg sections in shared files

**Depends on:** 02 · **Status:** done · **Estimate:** 5 · **Merged:** 2026-12-23

## Context

This project is a command-line tool called msg. It installs a way of planning work into other projects. A recent addition to it is the update command, which brings the files that an older version installed up to the version that is running. That command handles whole files: when a file is an old copy that nobody edited, it is replaced, and when its owner changed it, it stays.

Some files do not belong to one side alone. An assistant such as Claude Code or Codex reads a file with instructions every time it opens a project. The project's owner writes their own rules there, and the tool adds a section of its own with the rules of the planning workflow. The same is true for the file that lists the project's short commands, to which the tool adds two commands. In each of these files, a pair of marker lines shows where the tool's section begins and ends. Everything outside the markers is the owner's.

The update command passes over these files today. That matters most for the instructions. An assistant does what they say, so a project with new scripts and an old section works by old rules, and nobody sees why. This item makes the command replace the tool's section as well, and nothing around it.

The rule stays the same as for whole files. The tool replaces only what it can recognise as its own, unedited text. For that it carries fingerprints, which are short codes calculated from a text, of every version it ever released. For the file with the short commands, the whole section is compared with those fingerprints.

The section with the instructions needs more care. In the middle of it stands a list of the project's own areas, such as its interface or its database, each with the document that holds its rules. That list is different in every project. Owners also write text of their own directly after it. A fingerprint of the whole section would therefore never match. So the tool looks at two parts: the text before the list, and the text after it. When the section starts with the first part of a released version and ends with the second part of the same version, both parts are untouched. They are replaced by the current ones. Whatever stands between them stays exactly as it is, the list and the owner's text included. This was tried by hand on two real projects, and each one matched exactly one old version.

When the parts do not match, the owner changed the tool's text. The section then stays, and the report says so. It also says how to take the tool's version: delete the section with its markers and run the installer again. When a file has no such section, or does not exist, the owner may have removed it on purpose. The command does not put it back. It says so and names the installer.

The report, the dry run and the behaviour of a second run stay as they are for whole files. The list of fingerprints, the small program that makes it and the test that guards it are extended to these sections, so a changed section cannot be released without its fingerprint.

The last part is the documentation. The main page of the project will describe the update command next to the other commands. It has a paragraph today that explains how to replace two scripts by hand. One sentence that names the command takes its place.

## Technical Details

### Back-end

**The record.** `src/core/releasedVersions.json` gains three paths. `CLAUDE.md` and `AGENTS.md` each hold one entry for every released version of `templates/project/claude-block.md`, and each entry holds the length and the SHA-256 of the part before `{{areas}}` and of the part after it. For `AGENTS.md`, both parts go through the Codex adapter's `renderText` first. `Makefile` holds the hash of the whole section of `templates/project/Makefile.block`. All of them are taken over normalised text, from the start marker to the end marker, with no newline before or after. The first version of `Makefile.block` had no marker pair, so no section can be found by it and it is left out.

**The developer script and the guard** cover these templates too. `npm run record-versions` adds their versions, and `test/unit/released.test.ts` fails when a current one is missing.

**Finding a section.** The section runs from the first start marker to the next end marker, with the pairs that `markersFor` in `src/core/description.ts` gives and the rules that `stripBlock` in `src/core/blocks.ts` uses. A start marker with no end marker behind it cannot be measured, so the section counts as changed by the owner and stays.

**Replacing a section.** `src/core/blocks.ts` gains a pure function that takes the file's text, the current section and the released versions, and gives the new text or the reason it stays. The instructions section matches a version when it starts with the first part and ends with the second part of that same version, and the two do not overlap. Both parts are then replaced by the current ones and every byte between them stays. The `Makefile` section matches as a whole. The replaced text takes the line endings that the section has in the file. Every byte outside the markers stays.

**The plan.** `src/core/updatePlan.ts` handles the `appended` entries of `describeScaffold`, which it passes over today. A section that already has the current text is not listed. A replaced one is `updated`. Nothing is ever `created` here.

**Output.** An edited section gives `  kept    <path> — you changed the msg section — to take msg's version, delete it, markers included, and run msg init`. A missing section or file gives `  kept    <path> — no msg section here — run msg init to add it`. Neither is an error, and neither counts as something that was updated.

**Documentation.** The README lists `msg update` in the command block under "Commands" and describes it there: what it replaces, what it keeps, the two options, and what a skills-only install gets. Its paragraph on replacing the branch guard hooks by hand becomes one sentence that names `msg update`. The part that says nothing is ever overwritten stays true for `init`, and gains a pointer to `msg update`. The usage text in `src/usage.ts` already lists the command and gains the sections.

The project has no rule doc for the back-end. `docs/naming.md` is the only rule doc and holds no rule yet, so the work follows the code under `src/` and the conventions in `CLAUDE.md`.

### Front-end

None. The item has no screen.

### Technical References

- None. The brief asked for no research.

## As built

- A shared file that is not valid UTF-8 is kept and reported, because writing it back would lose the owner's bytes.
- A section with mixed line endings takes its first one, and when several released versions match, the longest wins.
- Prettier puts a list with one hash on one line and `JSON.stringify` does not, so `npm run record-versions` formats the record with Prettier.
- `msg init` adds nothing to a `Makefile` that has a `roadmap-sync:` target, markers or not. So for one without markers, `msg update` says to delete the two targets first.

## Blockers

- None.
