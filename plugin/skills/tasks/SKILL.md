---
name: tasks
description: Cuts a planned roadmap item into tasks, each one small change with acceptance criteria that prove the item's requirements, then has a fresh agent review them against the item. Does the steps tasks and review. Use when an item has its rules and its work written, when someone says "break this down", "split it into tasks", "write the tasks", "review the tasks", or runs /msg:tasks with an item's number.
---

# Cut an item into tasks

A task is one piece of an item's work that can be built, tested and reviewed
by itself. This skill writes the tasks of an item from its `## Work`, then has
an agent that saw none of your reasoning review them. These are the steps
`tasks` and `review`.

## Rules that hold for both steps

- **msg decides, you write.** `msg next` says which step is due. `msg done`
  checks what you wrote, records the step and commits it in the home. So never
  choose the next step, never call your own work ready, and run no git command
  in the home. When `msg done` prints `problem` lines, fix each one and run it
  again. When a `msg` command prints an `error:` line and no `problem` line,
  show it and stop.
- **msg gives the paths.** `msg next <NN> --json` prints `doc`, the item's
  document, `folder`, the item's folder, and `tasks`, its task folder, as
  absolute paths. `msg task new` prints the path of each task file. Never build
  a path yourself. Write in the task files, and in the item's document only
  under `## Decisions`. Read the code repository as much as you need, and
  change nothing in it.
- **A task is one change a reviewer could accept or reject by itself.** It
  ends in something that works. Cut by behaviour, never by layer: "all the
  tables" is not a task. Set-up, configuration and documentation go in the
  task whose behaviour needs them. There is no last task for tests and docs.
- **A criterion is one behaviour someone could see.** It starts with the
  requirements it proves: `- [ ] (FR2) A link that does not exist answers 404.`
  An automated test proves it, also for what a script does when it runs. For
  the rare one no test can prove, write `(read)` after the ids: it is then
  checked by reading the change, as in
  `- [ ] (FR1) (read) The token never appears in a log line.`
- **Point, never copy.** A task names where to read: a section of the item, a
  rule id, the design, a file. Text copied into a task goes out of date.
- **Ask only what a person must decide**, one question at a time, with the
  answer you recommend and why. The item, the design, the standards docs and
  the code answer most of it: read them first.
- **When nobody can answer**, because the session has no tool to ask with or
  was told it runs unattended, take the answer you would have recommended.
  Write it in the item's document, under `## Decisions`, as
  `- <date>. Ruling: <what> — <why> — <what it costs if wrong>.`
- **You can stop at any time.** Everything a later session needs is in the
  item's files and its state. Run this skill again and it goes on from the step
  that is due.

## Find the item

- The argument is a number: it is the item.
- There is no argument: run `msg next --json`. Leave out an item whose `step`
  is `null`: it is built and only waits to ship. One open item is printed as
  one object, and that is the item. Several are printed as a list: the one
  whose `step` is `tasks` or `review` is the item. Ask the person which one
  only when two or more are, or none is, and recommend the lowest number. When
  none is left, or `null` is printed, say that nothing is open and that
  `/msg:feature <idea>` starts an item, and stop.

## Steps

1. **Run `msg next <NN> --json`** and read `step`.
   - `tasks`: go to step 2.
   - `review`: go to step 7.
   - Another step: say which step is due and stop. Go on, from step 2, only
     when `done` lists `tasks` and the person asked to change the tasks. Both
     steps are then recorded again, so the change is reviewed too.
2. **Read** the item's document whole, and `design.html` in the item's folder
   when there is one. When the task folder already holds task files, read
   them and go on from there: a task is never written twice.
3. **Cut `## Work` into tasks**, in the order they can be built. What comes
   after `After the build` is for a person, and becomes no task.
4. **For each task, in that order,** run
   `msg task new <NN> "<title>" --tier <tier> [--depends-on <MM,MM>] [--kind docs]`.
   It makes the task file and prints its path.
   - `--tier` says how much model the task needs: `light` for a change with no
     decision in it, `heavy` for one where a mistake is expensive or the design
     is open, `standard` for the rest. One too low leaves a weak model to guess.
   - `--depends-on` names the tasks that must be built first. It takes only
     tasks that exist, which is why the order matters.
   - `--kind docs` is for the rare task that changes documents only, such as a
     guide that a requirement asks for. Its criteria name a requirement too,
     and carry `(read)`.
5. **Fill in the three sections of each file.** Keep the three headings, in
   their order, and add no other.
   - `## Context`: what the task is for, where it sits in the item, and what
     must not change. Write it for someone who has read nothing else.
   - `## Acceptance criteria`: the criteria, none ticked. Give each state of a
     screen one. A rule about how code is written gets none: the builder reads
     the rules anyway. Write a checkbox only for a criterion: msg counts every
     box in the file.
   - `## References`: the item's sections, rule ids, the design, files to read.
     Write a file of the home as its path from the task file, such as
     `../../roadmap/<slug>/README.md`, and a file of the code as its path from
     the repository's root. A full path is wrong on the next machine.
6. **Run `msg done <NN> tasks`.** msg checks every task file, and that each
   requirement of the item is proved by at least one criterion.
7. **Start the agent `msg:breakdown-reviewer`.** Write in its prompt the item's
   number, the three paths `doc`, `folder` and `tasks`, and the paths of the
   code repository and of the four standards docs from the session context.
   Write nothing about why you cut the tasks this way: a reviewer who is told
   the reasons tends to agree with them. When this session cannot start an
   agent and wrote none of these tasks, do the review yourself, as
   `${CLAUDE_PLUGIN_ROOT}/agents/breakdown-reviewer.md` says, and take your
   lines to step 8. When it wrote them, say that the review is due in a new
   session and stop: the one who wrote the tasks finds little in them.
8. **When the agent returns**, copy each of its lines that starts with `left`
   into the item's document, under `## Decisions`, as
   `- <date>. Left by the review: <the line>.` Only the person can settle one,
   and a closing message is not kept. Then run
   `msg done <NN> review --summary "<what the reviewer changed, in one line>"`.
   The summary is `no change` when it changed nothing, and it ends with what
   was left, as in `no change; 1 left for the person`. The agent may have left
   a task that msg refuses: fix what `msg done` lists, as always.
9. **End** with two or three lines: what was recorded, and the step msg printed
   as due. Repeat each `left` line. Say so when this session has no skill for
   the step that is due.

Leave the `README.md` of the task folder alone: msg fills its table.
