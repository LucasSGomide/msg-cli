---
name: run-exploration
description: Starts an exploration with its question, or runs one that is already written, by its number. An exploration is research that changes no code. Has msg make the document of a new one, does the research, writes the findings and the verdict in the document, and has msg record when the run starts and when it is done. Goes on with a run that stopped part way, and asks before it runs an exploration that is parked or done. Use when someone says "start an exploration", "explore whether we can", "run exploration 02", "execute exploration 5", "go on with exploration 3", "run an exploration", or runs /msg:run-exploration with a question or an exploration's number. A plain question about the code is no exploration and does not start it.
---

# Start an exploration with its question, or run one by its number

An exploration is a document of the project that asks a question: research that
changes no code, and feeds an idea. It is `not-started`, `in-progress`, `parked`
or `done`. This skill finds the exploration or opens a new one, acts on its
state, does the research, writes what it found, and has msg record the run.

## Rules that hold all the way

- **Change no file of the code repository, and make no branch.** Read the code as
  much as you need. A change the research calls for is part of what you found.
- **msg makes the document and keeps the state.** `msg exploration new` makes the
  document of a new exploration. `msg exploration <NN> <state>` moves one, and
  writes its `Status`, `Executed` and `Note` lines. Both commit in the home. So
  never make the document or write those lines by hand, and run no git command in
  the home. When a `msg` command prints an `error:` line, show it and stop.
- **Never answer for the person.** This skill asks which exploration to run, what
  the question of a new one is, and whether to run one that is `parked` or
  `done`. The request to run it is not that yes: the person may not know its
  state. When nobody can answer one of these three, because the session has no
  tool to ask with or was told it runs unattended, say what you would have asked
  and stop, with nothing changed. Only what a question leaves unclear is
  different: "Open a new one" says what to do then.
- **You can stop at any time.** An exploration that is `in-progress` stays so,
  and `/msg:run-exploration <NN>` goes on with it in any session. It has only the
  files, so write what you found in the document as you go.

## Find the exploration

The argument is what follows `/msg:run-exploration`. When the person asked in
plain words, it is the number or the question in them: `02` in "run exploration
02". When they hold neither, there is no argument.

- There is no argument: run `msg exploration` and show what it prints. When it says
  that no exploration waits to run, ask for the question, and go on with the answer
  as the argument. Else ask which one, also when it lists only one, and go on with
  the number of the answer.
- The argument is any text but a number: it is a question. Go to "Open a new one".
- The argument is a number: run `msg exploration --json`. It lists every
  exploration, each with its `number`, which is `02` for 2, its `state`, and `doc`,
  the path of its file. When no exploration has the number, when two have it, or
  when `state` is `null`, run `msg exploration <NN> in-progress`: msg refuses,
  changes nothing and says why. Show its `error:` line and stop.

Then read the file at `doc`, whole.

## Open a new one

Do no research before the document is made: a later session has only the files.
When the person says that the exploration is for later, those words are not part
of the question.

1. **Look for one that asks the same.** Run `msg exploration --json` and leave out
   those that are `done`. When a title leaves a doubt, read the file at `doc`. When
   one asks the same question, say so, with its number, and open no other. When the
   person said that it is for later, go to step 4 with that number. Else go on with
   it as "Find the exploration" says for a number.
2. **Ask what the question leaves unclear**, and nothing else: what is to be decided
   with the answer, or what would count as one. Ask one thing at a time. When the
   question and the conversation make both clear, ask nothing. When nobody can
   answer, assume what is most likely and go on.
3. **Run `msg exploration new`** with a title of 3 to 8 words that names what is
   asked, on one line, with no `|`. Give it the text on standard input, as below:
   the question in the person's words, with what they answered at step 2, then what
   would count as an answer, then, when you assumed something, what it was. msg
   prints `exploration <NN>`, then the path of the document.
4. **When the person said that it is for later, stop here.** Do no research and
   leave its state as it is. End with the command that runs it,
   `/msg:run-exploration <NN>`.
5. **Else go to "Steps"** with that number, in this session.

```sh
msg exploration new "<title>" --question - <<'QUESTION'
<the question, in the person's words>

An answer is <what would count as one>.

Assumed, with nobody to ask: <what you assumed>.
QUESTION
```

Leave the last line out when you assumed nothing.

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
