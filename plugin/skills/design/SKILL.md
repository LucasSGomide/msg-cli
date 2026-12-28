---
name: design
description: Designs the screens of a roadmap item as one static HTML page made of the project's own design tokens and components, shows it to the person and records their yes, or records that the item changes no screen. Does the steps design and validate. Use when an item needs its screens designed or approved, when someone says "design this", "mock up the screen", "show me how it will look", "change the design", or runs /msg:design with an item's number.
---

# Design the screens of an item

Before a screen is built, a person sees it and says yes. This skill draws the
item's screens as one HTML page, records the page, shows it and records the
answer. These are the steps `design` and `validate`. An item that changes no
screen gets a reason, and no page.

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
  item's folder, and in the design doc when a component is missing. Read the
  code repository as much as you need, and change nothing in it.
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
   - `validate`: go to step 6. When `note` says the design changed, the page
     is not the one that was recorded or approved: go to step 5.
   - Another step: say which step is due and stop. Go on, from step 2, only
     when `done` lists `design` and the person asked to change the design. msg
     then wants the new page validated.
2. **Decide whether the item changes a screen**, from its requirements and the
   code. When it changes none, or the project has no web app, run
   `msg done <NN> design --none "<reason>"`, with the reason as one sentence,
   and go to step 7. There is no page, so nothing is validated.
3. **Write `design.html` in the item's folder.**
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
4. **List the screens in the item's document**, under `## Design`: one line for
   each screen, with its name, what it shows and its states. Leave the line
   that starts `**Design:**` alone. Only msg writes it.
5. **Record the page.** When the session has a tool that publishes an HTML
   page as a private artifact, publish `design.html` with it, as it is, private
   and shared with nobody. Then run `msg done <NN> design --artifact <link>`.
   With no such tool, or when it refuses the page, run `msg done <NN> design`:
   the file is the design. When the page was published before, publish to the
   same link when the tool can, and pass `--artifact` again: msg drops the link
   when the design is recorded without it.
6. **Ask the person whether the design is right.** Show the link, which is on
   the `**Design:**` line, or the full path of `design.html` when there is no
   link. This question has no recommended answer: it is theirs.
   - Yes: run `msg done <NN> validate`. It records the name the home commits
     with. Add `--by "<name>"` when someone else said yes.
   - A change, said in words: change the page and the lines under `## Design`,
     go back to step 5, and ask again.
   - Nobody can answer: run `msg done <NN> validate --unattended`.
7. **End** with two or three lines: what was recorded, and the step msg printed
   as due. Say so when the design was validated unattended: no person has seen
   it. Say so when you changed the design doc: msg committed it with the page.
