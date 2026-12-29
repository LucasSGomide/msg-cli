# 27 — Design on the project's one canvas

**Depends on:** 26 · **Status:** done · **Estimate:** 2 · **Merged:** 2026-12-29

## Context

`/msg:design` always drew a new page and published it as an artifact of its own. A project whose screens were already on a design canvas got a second design of the same feature, and every feature added one more artifact. It happened in a real project: the design doc named the canvas and the rule for its sheets, the session read both, and the fixed steps of the skill still won.

The skill now looks for the design before it draws, and a project has one canvas with a sheet for each feature. This answers UN.15.

## Technical Details

### Back-end

The change is in the text of `/msg:design`. The state and the gates stay as they are: `msg done <NN> design --artifact` already takes the link of a sheet. Only its help and its error say "published page" no more.

`design.html` stays. msg hashes it to see that a design changed after the yes, and the agents that build have no tool that opens a canvas. It is a copy of the sheet and is never published.

The design doc names the canvas, not `project.yml`: it is a rule about how screens are drawn, and every session is already given that doc. When it names none, the first design makes the canvas and adds the rule.

A canvas that is named and cannot be opened stops the step. Going on would draw the second design this item exists to prevent.

msg cannot see whether the sheet and the page still match. It sees only a change of the page.

### Front-end

None.

## Acceptance

- [x] The skill looks for an existing design before it draws, and copies the one it finds.
- [x] The skill never publishes `design.html` on its own, and makes a canvas only when the design doc names none.
- [x] The README, the help of `msg done` and its error describe the link as the place where the design is seen.
- [x] `npm run typecheck`, `npm run format:check`, `npm run build` and `npm test` pass.
- [x] In a real session, an item whose feature has a sheet is recorded with the link of that sheet, and no artifact is created.
- [x] In a real session, an item with no sheet gets one on the canvas the design doc names.

## Blockers

None.
