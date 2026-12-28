---
name: idea
description: Turns an idea for a feature into the first part of a roadmap item — the problem, the user needs and the requirements — by interviewing the person and reading the code, then records the step idea with msg. Use when someone has an idea and nothing written yet, says "I have an idea", "write the requirements", "what should this feature do", or runs /msg:idea with an idea or an item's number. To go all the way from an idea to tasks, use /msg:feature.
---

# Write the idea of an item

An item starts as an idea. This step makes the idea clear enough to design and
to build: what is wrong today, who has the problem, and what must be true once
the item is built. It is the step `idea`, the first step of an item.

## Rules that hold for the whole step

- **msg decides, you write.** `msg next` says which step is due. `msg done`
  checks what you wrote, records the step and commits it in the home. So never
  choose the next step, never call your own work ready, and run no git command
  in the home. When `msg done` prints `problem` lines, fix each one and run it
  again. When a `msg` command prints an `error:` line and no `problem` line,
  show it and stop.
- **msg gives the paths.** `msg next <NN> --json` prints `doc`, the item's
  document, as an absolute path. Never build a path yourself. Write in that
  document and nowhere else. Read the code repository as much as you need, and
  change nothing in it.
- **Read before you ask.** Read the item's document, the code, and the four
  standards docs. The session context lists them, as `Standard, naming: <path>`
  and so on, and `msg context` prints it again. Never ask what they answer.
- **Ask one question at a time**, with the answer you recommend and why. Ask
  only what a person must decide.
- **When nobody can answer**, because the session has no tool to ask with or
  was told it runs unattended, take the answer you would have recommended.
  Write it under `## Decisions`, as
  `- <date>. Ruling: <what> — <why> — <what it costs if wrong>.`
- **You can stop at any time.** Everything a later session needs is in the
  item's files and its state. Run this skill again and it goes on from the step
  that is due.

## Find the item

- The argument is a number: it is the item.
- The argument is text: it is an idea. Run `msg next --json` first. An open
  item at the step `idea` whose title already names this idea is the item:
  running the skill twice must not open two. Otherwise open one with
  `msg item new "<title>"`. The title is 3 to 7 words that name the outcome,
  such as "Share a list by link". msg prints `item <NN>`, then the path of the
  item's document. Write the person's words there, under `## Problem`, as they
  said them: a later session has only the files. Step 4 rewrites them.
- There is no argument: run `msg next --json`. Leave out an item whose `step`
  is `null`: it is built and only waits to ship. One open item is printed as
  one object, and that is the item. Several are printed as a list: the one
  whose `step` is `idea` is the item. Ask the person which one only when two or
  more are, or none is, and recommend the lowest number. When none is left, or
  `null` is printed, ask the person for the idea, then open the item as above.
  With nobody to answer and no idea, stop.

Then run `msg next <NN> --json`. When `step` is not `idea`, the idea is
recorded: say which step is due and stop. Go on only when the person asked to
change the idea. A recorded step can be recorded again, but msg does not check
the later steps again: say which of them were written for the old idea.

## Steps

1. **Read** the item's document, then the code the idea touches. The idea is
   the item's title, what `## Problem` holds, and what the person said in this
   conversation.
2. **Interview the person** until three things are clear: the problem, who has
   it, and what must be true once the item is built. Then stop asking. How it
   will be built is decided at the step `item`.
3. **Keep it small.** Write what the first version needs, few and sharp. What
   the person sets aside goes under `## Out of scope`, so that nobody builds it
   by accident.
4. **Write four sections** of the item's document, as "What to write" says.
5. **Run `msg done <NN> idea`.**
6. **End** with two or three lines: what was recorded, and the step msg printed
   as due.

## What to write

```markdown
## Problem

Two or three sentences: what is wrong today, and for whom.

## User needs

- **UN1** As a <who>, I need <what>, so that <why>.

## Requirements

- **FR1** (UN1) <one behaviour someone could see happen>

## Out of scope

- <what this item leaves out>
```

- **A requirement is one thing a test or a person could see happen.** One on
  each line. "The owner can create a link to a list" is a requirement. "Add a
  links table" is not: it says how, and that is not decided yet.
- **Write the failures the application must handle** as requirements too: "A
  link that does not exist answers 404."
- **A requirement names the user needs it serves**, in brackets after its id:
  `(UN1)`, or `(UN1, UN2)`. Every user need is named by at least one
  requirement. msg checks both, so a need with no requirement is a problem.
- **Under those two headings, every list item is a user need or a
  requirement**, started exactly as above: msg reads the ids there. A note goes
  on an indented line below the one it explains.
- **Ids count from 1 inside the item**, and an id is never used twice: tasks
  cite them later.
- **`## Out of scope` always has a line.** When nothing was set aside, say so.
- **Leave the rest of the document as it is**: the title, the header line, and
  the headings `## Design`, `## Rules` and `## Work`. Later steps fill them,
  and msg finds each section by its heading.
