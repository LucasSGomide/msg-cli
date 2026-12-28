---
name: build
description: Builds the tasks of a roadmap item one at a time, by asking msg which action is due, starting the agent msg names and reporting back, until the item is built or msg stops the build. msg checks every change, ticks the boxes and makes the commits. Picks a stopped build up where it stopped. Does the step build. Use when an item's tasks are reviewed, when someone says "build it", "build the item", "build 03", "start the build", "continue the build", or runs /msg:build with an item's number.
---

# Build the tasks of an item

An item is built one task at a time. For each task an agent writes the change,
msg checks it, a second agent judges it, and msg accepts it or asks for another
attempt. msg runs all of that. This skill only carries: it asks msg which
action is due, does that one thing, and tells msg when it is done. It is the
step `build`.

## Rules that hold all the way

- **msg decides, you carry.** `msg build` prints one action at a time. Do that
  action and no other. Never choose a task, never change the order, and never
  give a task another attempt: msg counts the attempts.
- **Change nothing yourself.** Edit no file, tick no box, make no commit and
  run no git command, in the code repository or in the home. msg creates the
  branch, runs the checks, ticks the boxes and makes the commits. The agents
  write the code.
- **Never judge an agent's work.** Do not check what an agent changed, and do
  not act on what it says at its end. msg checks the change itself, and the
  verifier reports to msg, not to you.
- **Pass the prompt on as it is.** `prompt` is the agent's whole prompt, word
  for word. Add no context, no advice and nothing from an earlier attempt: the
  file it names holds all of that.
- **One agent at a time.** Every agent works in the same code repository. Wait
  for one to end before anything else starts.
- **A stopped build is picked up by running this skill again, in any
  session.** msg keeps the build in the item's state, and `msg build <NN>`
  prints the action that is due again.

## Find the item

- The argument is a number: it is the item.
- There is no argument: run `msg next --json`. Leave out an item whose `do` is
  `null`: it is built and waits to ship, or it waits for another item. One open
  item is printed as one object, and that is the item. Several are printed as a
  list: the one whose `step` is `build` is the item. Ask the person which one
  only when two or more are, or none is, and recommend the lowest number. When
  none is left, or `null` is printed, say that nothing is open and that
  `/msg:feature <idea>` starts an item, and stop.

When nobody can answer, because the session has no tool to ask with or was
told it runs unattended, take the lowest number.

## Steps

1. **Run `msg build <NN> --json`** and read `action`. The first run creates
   the item's branch in the code repository. When it prints an `error:` line,
   show what it printed and stop: it names what is in the way, such as a step
   that is still due or changes that are not committed. One case is no reason
   to stop: when your own `then` command still runs, wait for it to end, then
   run this again. msg lets one build command work at a time.
2. **`action` is `stop`: the build waits for a person.** Give the person
   `reason`, whole. It says why the build stopped, and it names the command
   that picks the build up once that is settled, such as
   `msg build <NN> --retry`. Run that command only when the person asks you
   to. After it, `/msg:build <NN>` goes on from this point, in any session.
   Then stop.
3. **`action` is `done`: the item is built.** Give the person `report`, whole.
   It says what is left for them. Then stop.
4. **Any other action: start the agent `agent` names**, on the model `model`
   names, with `prompt` as its whole prompt. Say one line first: the task, the
   attempt and the action. When this session cannot choose a model, or cannot
   use the one named, start the agent on the model it gets by itself, and say
   so at the end. When it cannot start an agent, or does not have this one,
   say so and stop: never do an agent's work yourself.
5. **When the agent ends, run the command in `then`**, as it is printed,
   whatever the agent said. It runs the project's tests and checks, which can
   take many minutes: run it in the background and wait for it to end, or with
   the longest time-out you have. Never run it twice at once.
6. **Go back to step 1.** When it prints the same `action`, `task` and
   `attempt` as the time before, nothing moved: show what the command in
   `then` printed, and stop. Going on would go round in a circle.

## End

Add nothing to `reason` and nothing to `report`: msg wrote them for the person.
When you stopped for another cause, say in two or three lines which action was
due, for which task, and why you stopped. When another skill started this one,
such as `/msg:hotfix`, go on with its next step then, however this one ended.
