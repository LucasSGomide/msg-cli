---
name: run-prompt
description: Runs a prompt that is already written, by its number. Reads its state, does the work it describes, and has msg record when the run starts and when it is done. Goes on with a run that stopped part way, and asks before it runs a prompt that is parked or done. Use when someone says "run prompt 07", "execute prompt 50", "go on with prompt 12", "run a prompt", or runs /msg:run-prompt with a prompt's number. To write a prompt, use /msg:write-prompt.
---

# Run a prompt by its number

A prompt is a document of the project that describes work to do. It is
`not-started`, `in-progress`, `parked` or `done`. This skill finds the prompt,
acts on its state, does the work, and has msg record the run.

## Rules that hold all the way

- **msg keeps the state.** `msg prompt <NN> <state>` moves a prompt, writes its
  `Status`, `Executed` and `Note` lines and commits it in the home. So never
  write in the prompt yourself, and never commit it. When a `msg` command
  prints an `error:` line, show it and stop.
- **Never answer for the person.** This skill asks two things: which prompt to
  run, and whether to run one that is `parked` or `done`. The request to run it
  is not that yes: the person may not know its state. When nobody can answer
  one of the two, because the session has no tool to ask with or was told it
  runs unattended, say what you would have asked and stop, with nothing changed.
- **You can stop at any time.** A prompt that is `in-progress` stays so, and
  `/msg:run-prompt <NN>` goes on with it in any session.

## Find the prompt

- There is no number: run `msg prompt` and show what it prints. When it says
  that no prompt waits to run, say so and stop. Else ask which one, also when it
  lists only one, and go on with the number of the answer.
- There is a number: run `msg prompt --json`. It lists every prompt, each with
  its `number`, which is `07` for 7, its `state`, and `doc`, the path of its
  file. When no prompt has the number, when two have it, or when `state` is
  `null`, run `msg prompt <NN> in-progress`: msg refuses, changes nothing and
  says why. Show its `error:` line and stop.

Then read the file at `doc`, whole.

## Act on its state

- `not-started`: go to the steps.
- `in-progress`: say that an earlier run stopped part way. Look at what is there
  before you do anything: the roadmap item it opened, its branch and the commits
  on it, changes that are not committed, and what the prompt asks for that
  exists already. Go to the steps, and do only what is left of each.
- `parked`: say so, with its `Note`, and ask whether to run it now. On a yes, run
  `msg prompt <NN> not-started`, then go to the steps.
- `done`: say so, with the last day on its `Executed` line, and ask whether to
  run it once more. When it ran as a roadmap item, say which one, and that a yes
  opens a new one. On a yes, go to the steps.

On a no, stop, with nothing changed.

## Steps

A prompt that says its work is to be planned or built as a roadmap item, or with
`/msg:feature`, asks for an item: do the next section in place of these steps.
Any other prompt does not, however large it is.

1. **Run `msg prompt <NN> in-progress`**, unless it is `in-progress` already.
2. **Before your first code edit, be on a branch made for this prompt.** When an
   earlier run made one, go on there. Else make one by the repository's own
   rules, which decide its name, the tool and the rest: look in its `CLAUDE.md`
   and for a version control skill. Only when nothing there says how, use
   GitButler (`but`) when the repository is set up for it, else
   `git checkout -b`. A prompt that changes no code needs no branch.
3. **Do the work the prompt describes**, all of it.
4. **Run `msg prompt <NN> done` once that work is done**, and not before. It is
   the last step of the run, so do not leave it out. msg writes the day. When
   the person chose to leave a part out, name it with `--note "<text>"`.

## A prompt that asks for a roadmap item

The work is done by `/msg:feature`, on one item. The build of the item makes its
branch, so make none. `<MM>` is the number of the item.

1. **Find the item**, so that no second one is opened. It is the first of these
   that there is:
   - the item the prompt itself says to go on with;
   - the last one its `Note` line names as `runs as item <MM>`: an earlier run
     had msg write that;
   - one whose document asks for the same work. The session context names the
     folder of the roadmap items. Each numbered folder in it is an item, named
     after its title: read the `README.md` of each one whose name may fit, one
     that is built included. When the folder of the roadmap items is not there,
     there is no item.

   For a prompt that was `done` until now, only the first counts: the item it ran
   as is built, and the person said yes to a new one.
2. **There is none: open it** with `msg item new "<title>"`. The title is 3 to 7
   words that name the outcome, such as "Share a list by link". msg prints
   `item <MM>`, then the path of the item's document. Write there, under
   `## Problem`, the goal of the prompt, its path from the project folder, and
   that it holds the whole idea: a later session has only the files.
3. **Run `msg prompt <NN> in-progress --note "runs as item <MM>"`**, unless it is
   `in-progress` already. Leave `--note` out when the `Note` line says so
   already.
4. **Run the skill `msg:feature`** with the Skill tool, with the item's number as
   its argument and no other instruction.
5. **When that skill ends, run `msg next <MM> --json`.** The item is built when
   `step` is `null` and `state` is `done`. Then do what else the prompt asks for,
   and run `msg prompt <NN> done`. Else the prompt stays `in-progress`: say which
   step the item is at, and that `/msg:run-prompt <NN>` goes on with this item.

## End

Say in two or three lines what was done and the state the prompt is in. When it
is still `in-progress`, say what is left and that `/msg:run-prompt <NN>` goes on
from there. When the person gives the run up, or another prompt replaces this
one, run `msg prompt <NN> parked --note "<why>"`.
