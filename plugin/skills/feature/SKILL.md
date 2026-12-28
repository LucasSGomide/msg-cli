---
name: feature
description: Takes a feature from an idea to built code, one step at a time — idea, design, item, tasks, build — by asking msg which step is due and running the skill that does it. Picks an open item up where it stopped. Use when someone wants to plan or start a feature, says "new feature", "let's build", "plan this", "continue the item", "what's next on 03", or runs /msg:feature with an idea or an item's number.
---

# Take a feature from an idea to built code

An item goes through fixed steps: idea, design, validate, item, tasks, review,
build. msg knows which step is due for each item. This skill asks msg, runs
the skill that does that step, and asks again. It ends when nothing is due,
or when a step waits for the person.

## Rules that hold all the way

- **msg decides the order.** Run the step `msg next` names, and no other.
  Never skip a step and never do two at once.
- **Add nothing to a step.** Each step has its own skill, and it must do the
  same work here as when someone runs it alone. Give it the item's number and
  no other instruction. Write nothing in the item's files but the idea of an
  item you open, run no `msg done`, and make no commit: the step's skill and
  msg do all of that.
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
  said them: the step `idea` starts from them, and a later session has only
  the files.
- There is no argument: run `msg next --json`. Leave out an item whose `do` is
  `null`: it is built and waits to ship, or its build waits for another item. One open item is printed as
  one object, and that is the item. Several are printed as a list: ask the
  person which one, and recommend the lowest number. When none is left, or
  `null` is printed, ask the person for the idea, then open the item as above.

When nobody can answer, because the session has no tool to ask with or was
told it runs unattended, take the lowest number. With no open item and no
idea, say that nothing is open and stop.

## Steps

1. **Run `msg next <NN> --json`.** Read `step`, `do` and `note`. When it prints
   an `error:` line, show it and stop.
2. **`do` is `null`: there is nothing to run now.** Every step is recorded, or
   the build waits for another item. Say which, with `note`, and stop.
3. **Run the skill `do` names**, with the Skill tool: `/msg:design 03` is the
   skill `msg:design` with the argument `03`. When this session does not have
   that skill, say which step is due and what `do` names, and stop.
4. **When that skill ends, run `msg next <NN> --json` again.** When `do` is
   the same as before, the skill stopped before it finished: a question nobody
   answered, a design that waits for a yes, an `error:` line, something this
   session cannot do. Stop there. Running it again would go round in a circle.
5. **Else say one line**: what was recorded, and which step is next. Skip it
   when the step's skill has just said the same. Go back to step 2, with what
   step 4 printed.

## End

Say in two or three lines which steps were recorded in this session, and what
`msg next` says is due now.
