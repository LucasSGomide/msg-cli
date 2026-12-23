# 02 — Replace the sections

**Roadmap:** [03](../../roadmap/03-update-the-msg-sections-in-shared-files/README.md) · **Scope:** back-end · **Depends on:** 01

**Tier:** heavy — it edits files that belong to the project's owner, where a mistake loses their text

## Context

The update command brings a project up to the running version of this tool. Until now it handled whole files only. This slice makes it handle the sections that the tool keeps inside files that belong to the project's owner: the instructions that an assistant reads, and the list of short commands.

Two marker lines show where the tool's section begins and ends. The command looks only at what is between them, and everything outside stays exactly as it was, down to the kind of line endings.

The command replaces a section only when it recognises it as a released version that nobody edited. The list with the short commands is compared as a whole. The instructions have a gap in the middle, where every project has its own list of areas and where owners often add text of their own. There, the command compares the text before the gap and the text after it. When both belong to the same released version, it replaces both and leaves everything in between as it is. So an owner who wrote a page of rules after the list of areas keeps every word, and still gets the current rules of the tool around it.

When the tool's own text was changed, the section stays, and the report says so. The way to take the tool's version is then to delete the section with its markers and run the installer again. When a file has no section, or does not exist, the command adds nothing, because the owner may have removed it on purpose. It says so and names the installer.

The developer sees the same kind of report as before, with a line for each of these files when it was updated or kept. A dry run and a second run behave as they do for whole files.

It is its own slice because it edits text inside a file that someone else owns, which needs more care than replacing a file.

## Technical details

- **Back-end** — `src/core/blocks.ts` gains a pure function that takes a file's text, its markers (`markersFor`), the current section and the released versions of the path. It gives the new text, or says that the section is current, edited or absent.
- **Back-end** — the section runs from the first start marker to the next end marker, as in `stripBlock`. A start marker with no end marker behind it counts as edited.
- **Back-end** — the instructions section matches a version when its normalised text starts with the first part and ends with the second part of the same version, and the two do not overlap. Both parts are replaced by the current ones, and every byte between them stays. When both parts are already current, nothing changes.
- **Back-end** — the `Makefile` section matches as a whole and is replaced as a whole.
- **Back-end** — the replaced text takes the line endings of the section in the file. Every byte outside the markers stays, a missing newline at the end of the file included. A file that is not valid UTF-8 would lose bytes when it is written back, so it is kept with the reason `msg cannot read it as UTF-8 text`.
- **Back-end** — `src/core/updatePlan.ts` handles the `appended` entries of `describeScaffold`, for each recorded harness. The result is `updated` or `kept`, never `created`, and a current section is not listed.
- **Back-end** — reasons of a `kept`: `you changed the msg section — to take msg's version, delete it, markers included, and run msg init`, and for a missing section or file: `no msg section here — run msg init to add it`. Neither changes the exit code, and a run with only `kept` lines still says there is nothing to do.
- **Back-end** — the update part of `src/usage.ts` says that the msg sections in shared files are updated too, and that an edited one stays. `msg init` and `msg uninstall` keep their behaviour and output.

## Acceptance criteria

- [x] `(integration)` an older released instructions section in `CLAUDE.md` and in `AGENTS.md` gets the current text before and after the areas, and the areas and the owner's text after them stay byte for byte
- [x] `(integration)` everything outside the markers stays byte for byte, in a file with LF and in a file with CRLF line endings, and the replaced section keeps the line endings it had, and a file that is not valid UTF-8 is kept and reported
- [x] `(integration)` a section with one word changed before the areas, or one after them, is kept byte for byte and reported with the way to take msg's version
- [x] `(unit)` a section whose first part is of one released version and whose second part is of another counts as edited
- [x] `(unit)` a `Makefile` section that matches an older released version is replaced as a whole, and one with a changed line counts as edited
- [x] `(unit)` a start marker with no end marker behind it counts as edited
- [x] `(integration)` a file without the markers and a missing file are not changed or created, and the report names `msg init` for each; when these are the only lines, the run exits 0 and says there is nothing to do
- [x] `(integration)` `--dry-run` prints the same lines and changes nothing on disk, and a second run after the real one has nothing to do
- [x] `(integration)` `msg uninstall` after the update removes the updated section and leaves the owner's text around it
- [x] `(read)` the update part of `src/usage.ts` says that the msg sections in shared files are updated too, and that an edited one stays

## References

- [Roadmap item](../../roadmap/03-update-the-msg-sections-in-shared-files/README.md) — the full picture

## Implement with

No project skill covers this; work directly from this file.
