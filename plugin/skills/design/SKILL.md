---
name: design
description: Designs the screens of a roadmap item from the project's own design tokens and components, on a sheet of the project's one design canvas, shows them to the person and records their yes. Uses the design that is already there when the feature has one, and records when the item changes no screen. Does the steps design and validate. Use when an item needs its screens designed or approved, when someone says "design this", "mock up the screen", "show me how it will look", "change the design", or runs /msg:design with an item's number.
---

# Design the screens of an item

Before a screen is built, a person sees it and says yes. This skill finds the
item's design or draws it, records it, shows it and records the answer. These
are the steps `design` and `validate`. An item that changes no screen gets a
reason, and no design.

A design is in two places that show the same thing:

- **The sheet** is what the person looks at. A project has one design canvas,
  which its design doc names, and each feature has its own sheet there.
- **The page** is `design.html` in the item's folder. msg checks it and the
  agents that build read it, because they cannot open a canvas.

## Rules that hold for both steps

- **msg decides, you write.** `msg next` says which step is due. `msg done`
  checks what you wrote, records the step and commits it in the home. So never
  choose the next step, never call your own work ready, and run no git command
  in the home. When `msg done` prints `problem` lines, fix each one and run it
  again. When a `msg` command prints an `error:` line and no `problem` line,
  show it and stop.
- **msg gives the paths.** `msg next <NN> --json` prints `doc`, the item's
  document, and `folder`, the item's folder, as absolute paths. The session
  context names the design doc, as `Standard, design: <path>`, and
  `msg context` prints it again. Never build a path yourself. Write in the
  item's folder, and in the design doc when a component is missing or it names
  no canvas yet. Read the code repository as much as you need, and change
  nothing in it.
- **Never draw again what is drawn.** A design the feature already has is the
  design, whoever made it. Copy it, and add only what it lacks.
- **One canvas for the project, never one for each item.** Never publish
  `design.html` on its own. Before you write to the canvas, read it as it is
  now: others work on it. Change only this item's sheet, and never who can see
  the canvas.
- **The page shows what is on a screen, never how it behaves.** It is static
  on purpose: the person approves a picture, and a page that does things can
  look different from what was approved. A second state is a second frame,
  never a hover or a click.
- **The design doc decides how things look.** Use only the tokens and the
  components it lists. A component it lacks is added to the design doc first,
  as a row of its inventory: its name, what it is for, its variants. Then it is
  drawn. A design doc that lists none yet is filled the same way, from what the
  web app's code already uses. Where the design doc says how a design page is
  made, follow it.
- **The words win.** `## Design` lists the screens in words. When the page and
  those words disagree, the words are right and the page is fixed.
- **Read before you ask**: the item's document, the design doc, the code of
  the web app. **Ask one question at a time**, with the answer you recommend
  and why, and only what a person must decide.
- **When nobody can answer**, because the session has no tool to ask with or
  was told it runs unattended, take the answer you would have recommended.
  Write it under `## Decisions`, as
  `- <date>. Ruling: <what> — <why> — <what it costs if wrong>.`
- **You can stop at any time.** Everything a later session needs is in the
  item's files and its state. Run this skill again and it goes on from the step
  that is due.

## Find the item

- The argument is a number: it is the item.
- There is no argument: run `msg next --json`. Leave out an item whose `step`
  is `null`: it is built and only waits to ship. One open item is printed as
  one object, and that is the item. Several are printed as a list: the one
  whose `step` is `design` or `validate` is the item. Ask the person which one
  only when two or more are, or none is, and recommend the lowest number. When
  none is left, or `null` is printed, say that nothing is open and that
  `/msg:feature <idea>` starts an item, and stop.

## Steps

1. **Run `msg next <NN> --json`** and read `step` and `note`.
   - `design`: go to step 2.
   - `validate`: go to step 7. When `note` says the design changed, the page
     is not the one that was recorded or approved: go to step 6.
   - Another step: say which step is due and stop. Go on, from step 2, only
     when `done` lists `design` and the person asked to change the design. msg
     then wants the new page validated.
2. **Decide whether the item changes a screen**, from its requirements and the
   code. When it changes none, or the project has no web app, run
   `msg done <NN> design --none "<reason>"`, with the reason as one sentence,
   and go to step 8. There is no page, so nothing is validated.
3. **Look for a design that is there already**: a link the person gave, now or
   in the item's document; then the canvas the design doc names, and its sheets.
   A sheet is this item's when it draws the screens of this feature, whatever
   its name. Ask only when two could be.
   - There is one: it is the design. Step 4 copies its screens, states and words
     as they are. A state the requirements need and it lacks is added to the
     sheet too, and you tell the person which.
   - The design doc names a canvas or a link was given, and this session cannot
     open it: say so and stop. Drawing it again would make a second design. When
     nobody can answer, stop too.
   - There is none: step 4 draws it.
4. **Write `design.html` in the item's folder.**
   - It is one file that needs no other: its styles sit in one `<style>` block
     and it uses no image file. It is at most 300 KB.
   - It starts with `<!doctype html>` and has a `<title>`.
   - Each screen sits in its own frame, under a label with the screen's name,
     at a realistic size. Draw a phone's width first.
   - Each state a screen can be in is written in words beside its frame, or
     drawn in a frame of its own: empty, loading, error, and the item's own.
   - It uses the real words, and sample data that could be true.

   msg refuses a page that holds any of these: a `<script>`, an `<iframe>`, an
   `<object>` or an `<embed>`; an attribute whose name starts with `on`, such
   as `onclick`; a `javascript:` address; a `<meta http-equiv="refresh">`; a
   `src`, or the `href` of a `<link>`, that starts with `http:`, `https:` or
   `//`.
5. **List the screens in the item's document**, under `## Design`: one line for
   each screen, with its name, what it shows and its states. Leave the line
   that starts `**Design:**` alone. Only msg writes it.
6. **Put the design on the canvas, then record it.**
   - The item has a sheet: make it show what the page shows. When the page is a
     copy of it, there is nothing to change.
   - The canvas has no sheet for the item: add one, named as the design doc says
     or else after the item, with one board for each frame of the page.
   - The design doc names no canvas, and the design of step 3 is on one: that
     is the project's canvas. When the design of step 3 is somewhere else, leave
     it there and make no canvas: its link is the one to record.
   - The design doc names no canvas, step 3 found no design, and this session
     has a tool that makes a design canvas with several sheets: make one for the
     whole project, private and shared with nobody, with this item's sheet.
   - No canvas and no such tool: the page alone is the design.

   A canvas the design doc did not name is added to it, as a rule with the next
   free number: its link, and that every feature is drawn there on a sheet of
   its own.

   Then run `msg done <NN> design --artifact <link>`, with the link that opens
   the sheet, or the canvas when a sheet has none. With no link, leave
   `--artifact` out. Pass it each time you record: msg drops the link when the
   design is recorded without it.
7. **Ask the person whether the design is right.** Show the link, which is on
   the `**Design:**` line, or the full path of `design.html` when there is no
   link. This question has no recommended answer: it is theirs.
   - Yes: run `msg done <NN> validate`. It records the name the home commits
     with. Add `--by "<name>"` when someone else said yes.
   - A change, said in words: change the page and the lines under `## Design`,
     go back to step 6, which changes the sheet too, and ask again.
   - Nobody can answer: run `msg done <NN> validate --unattended`.
8. **End** with two or three lines: what was recorded, and the step msg printed
   as due. Say whether the design was there already or is new, and name the
   canvas when you made one. Say so when the design was validated unattended: no
   person has seen it. Say so when you changed the design doc: msg committed it
   with the page.
