# 26 — Open a cheat sheet with msg guide

**Depends on:** 25 · **Status:** done · **Estimate:** 2 · **Merged:** 2026-12-29

## Context

The README is long and `msg --help` lists every option, so neither answers "which command do I need now?" at a glance. This item adds one visual page for daily use and the command that opens it.

The page is not copied into a home. A copy would describe the msg that made it, and every home would need a refresh after an update.

## Technical Details

### Back-end

`msg guide` opens `templates/guide.html` of the installed package with the program the system has for it, does not wait for it, and prints the path. On a Linux machine with no screen, or when that program cannot start, it only prints the path. `msg init` ends by naming the command.

### Front-end

One HTML file with no dependency and nothing from the network. It has a light and a dark form, fits a phone, and copies a command on a click.

It does not show the open items of a project: `msg status` does.

## Acceptance

- [x] `msg guide` opens the page and prints where it is, and prints it too when nothing can open it.
- [x] The page names every skill, and no command, option or skill that msg does not have.
- [x] The page loads nothing from the network and is in the published package.
- [x] `msg init` names `msg guide` in its last line.
- [x] `npm run typecheck`, `npm run format:check`, `npm run build` and `npm test` pass.

## Blockers

None.
