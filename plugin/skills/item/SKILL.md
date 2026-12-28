---
name: item
description: Turns a designed idea into a plan that can be built — the rules of the project's standards docs that apply to it, and the work part by part, with every new route, table, screen and job named — and records the step item with msg. Use after an item's design is validated, when someone says "plan the item", "write the technical plan", "how will we build this", "which rules apply", or runs /msg:item with an item's number.
---

# Write the rules and the work of an item

The idea says what must be true. The design shows the screens. This step says
how the item gets built: which rules of the standards docs decide it, and what
is built, in order. It is the step `item`. The tasks are cut from what you
write here, so what is vague here is guessed at later.

## Rules that hold for the whole step

- **msg decides, you write.** `msg next` says which step is due. `msg done`
  checks what you wrote, records the step and commits it in the home. So never
  choose the next step, never call your own work ready, and run no git command
  in the home. When `msg done` prints `problem` lines, fix each one and run it
  again. When a `msg` command prints an `error:` line and no `problem` line,
  show it and stop.
- **msg gives the paths.** `msg next <NN> --json` prints `doc`, the item's
  document, and `folder`, the item's folder, as absolute paths. The session
  context lists the four standards docs, as `Standard, naming: <path>` and so
  on, and `msg context` prints it again. Never build a path yourself. Write in
  the item's document and nowhere else. Read the code repository as much as
  you need, and change nothing in it.
- **Name a rule, never copy it.** A rule lives in its standards doc. Here it
  is named by its id, such as `A-12`, with a few words on what it means for
  this item. A copy goes out of date when the rule changes. An id does not.
- **Take each id from the doc itself.** msg refuses an id that no standards
  doc defines, wherever in the document it is written.
- **The item follows every rule.** When it cannot be built without leaving
  one, that is the person's decision. Ask, and write the answer under
  `## Decisions` with the rule's id and the reason.
- **Read before you ask**: the item's document, the design, the four standards
  docs and the code. **Ask one question at a time**, with the answer you
  recommend and why, and only what a person must decide.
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
  whose `step` is `item` is the item. Ask the person which one only when two or
  more are, or none is, and recommend the lowest number. When none is left, or
  `null` is printed, say that nothing is open and that `/msg:feature <idea>`
  starts an item, and stop.

Then run `msg next <NN> --json`. When `step` is not `item`, say which step is
due and stop. Go on only when `done` lists `item` and the person asked to
change the rules or the work. A recorded step can be recorded again, but msg
does not write the tasks again: say so when the item already has tasks.

## Steps

1. **Read** the item's document. Read `design.html` in the item's folder when
   the line that starts `**Design:**` names it. Read the four standards docs,
   and the code the item touches.
2. **Ask what they leave open**, one question at a time. Write each answer
   under `## Decisions`, as `- <date>. <the question> <the answer>.`
3. **Write `## Rules`**: the rules that decide how this item is built, the
   ones a builder would get wrong without being pointed at them. One line for
   each rule or group of rules:
   `- A-12, A-13: the link is created by a command handler.`
   Every rule of the standards docs applies anyway, so this is not the whole
   list. When the standards docs hold no rule yet, write one line that says
   so: msg wants text under this heading.
4. **Write `## Work`**: what will be built, part by part, in the order it can
   be built.
   - Name every new route, table, screen and background job, as the naming
     doc says to name them: `POST /lists/:id/links`, the table `links`. A name
     left open here is invented twice, by two tasks.
   - Say what each part does, not how its code reads. Write no task and no
     code: the tasks are the next step.
   - End with the line `After the build:` and, below it, what only a person
     can do or check, such as a deploy or a look at a real phone.
5. **Name the items this one waits for.** When it cannot be built before
   another item is, write that item's number in the header, after
   `**Depends on:**`.
6. **Run `msg done <NN> item`.**
7. **End** with two or three lines: what was recorded, and the step msg printed
   as due.

Leave the sections of the idea and the line that starts `**Design:**` as they
are. msg checks the idea again at this step, and only msg writes that line.
