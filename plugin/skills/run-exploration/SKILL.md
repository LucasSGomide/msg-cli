---
name: run-exploration
description: Runs an exploration that is already written, by its number. Reads its state, does the research without changing any code, writes the findings and the verdict in its document, and has msg record when the run starts and when it is done. Goes on with a run that stopped part way, and asks before it runs an exploration that is parked or done. Use when someone says "run exploration 02", "execute exploration 5", "go on with exploration 3", "run an exploration", or runs /msg:run-exploration with an exploration's number.
---

# Run an exploration by its number

An exploration is a document of the project that asks a question: research that
changes no code, and feeds an idea. It is `not-started`, `in-progress`, `parked`
or `done`. This skill finds the exploration, acts on its state, does the
research, writes what it found, and has msg record the run.

## Rules that hold all the way

- **Change no file of the code repository, and make no branch.** Read the code as
  much as you need. A change the research calls for is part of what you found.
- **msg keeps the state.** `msg exploration <NN> <state>` moves an exploration,
  writes its `Status`, `Executed` and `Note` lines and commits it in the home. So
  never write those yourself, and run no git command in the home. When a `msg`
  command prints an `error:` line, show it and stop.
- **Never answer for the person.** This skill asks two things: which exploration
  to run, and whether to run one that is `parked` or `done`. The request to run
  it is not that yes: the person may not know its state. When nobody can answer
  one of the two, because the session has no tool to ask with or was told it
  runs unattended, say what you would have asked and stop, with nothing changed.
- **You can stop at any time.** An exploration that is `in-progress` stays so,
  and `/msg:run-exploration <NN>` goes on with it in any session. It has only the
  files, so write what you found in the document as you go.

## Find the exploration

- There is no number: run `msg exploration` and show what it prints. When it says
  that no exploration waits to run, say so and stop. Else ask which one, also when
  it lists only one, and go on with the number of the answer.
- There is a number: run `msg exploration --json`. It lists every exploration,
  each with its `number`, which is `02` for 2, its `state`, and `doc`, the path of
  its file. When no exploration has the number, when two have it, or when `state`
  is `null`, run `msg exploration <NN> in-progress`: msg refuses, changes nothing
  and says why. Show its `error:` line and stop.

Then read the file at `doc`, whole.

## Act on its state

- `not-started`: go to the steps.
- `in-progress`: say that an earlier run stopped part way. Read what that run
  wrote in the document, go to the steps, and do only what is left.
- `parked`: say so, with its `Note`, and ask whether to run it now. On a yes, run
  `msg exploration <NN> not-started`, then go to the steps.
- `done`: say so, with the last day on its `Executed` line, and ask whether to
  run it once more. On a yes, go to the steps.

On a no, stop, with nothing changed.

## Steps

1. **Run `msg exploration <NN> in-progress`**, unless it is `in-progress` already.
2. **Do the research** the document asks for.
3. **Write what you found in the document**, below the question, under a `## `
   heading such as `## Findings`.
4. **Write the verdict in the `**Verdict:**` field of the header**: a few words
   that answer the question, on that one line, with no `|` and no `·`. When the
   header has no such field, add `· **Verdict:** <verdict>` at the end of the line
   that holds `**Status:**`.
5. **Run `msg exploration <NN> done`**, after both are written. It commits the
   document and the table of the explorations. It is the last step of the run, so
   do not leave it out. When the person chose to leave a part out, name it with
   `--note "<text>"`.

## End

End with the verdict. When it is that the idea is worth building, name
`/msg:feature <idea>` to paste, with the idea in one line. Open no item yourself.

When the exploration is still `in-progress`, say what is left and that
`/msg:run-exploration <NN>` goes on from there. When the person gives the run up,
run `msg exploration <NN> parked --note "<why>"`.
