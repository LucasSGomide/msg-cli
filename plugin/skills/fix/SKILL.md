---
name: fix
description: Repairs something wrong in an item that was built and has not shipped. Sees the problem happen, finds its cause, says what it would change and asks, then adds the repair to the item as one more task and has it built on the item's own branch, with a test that would have caught it. Use when someone tried what was built and says "this is wrong", "it doesn't work", "fix this", "there is a bug in 03", or runs /msg:fix with what is wrong or an item's number. For what is broken in what has shipped, use /msg:hotfix.
---

# Fix what an item built

An item was built, someone tried it, and something is wrong. The repair is one
more task of that item, built on the item's own branch. This skill sees the
problem happen, finds its cause, asks the person, writes the task and has it
built.

## Rules that hold all the way

- **msg decides, you write.** `msg fix ready` checks what you wrote, commits it
  in the home and starts its build. So never call your own work ready. When it
  prints `problem` lines, fix each one and run it again. When a `msg` command
  prints an `error:` line and no `problem` line, show it and stop.
- **Run git in the code repository only**, never in the home. The session
  context gives its path: go there first when the session started elsewhere.
- **msg gives the paths.** `msg next <NN> --json` prints `doc`, the item's
  document, and `tasks`, its task folder, as absolute paths. `msg fix new`
  prints the path of the task file. Never build a path yourself. Write in that
  task file, and in the item's document only under `## Decisions`.
- **Change no code yourself.** Read the code repository and run what it holds
  as much as you need. The agents of the build write the test and the repair.
  A script you need to see the problem goes in a temporary folder outside it.
- **Ask one question at a time**, with the answer you recommend and why. Ask
  only what a person must decide.
- **When nobody can answer**, because the session has no tool to ask with or
  was told it runs unattended, take the answer you would have recommended.
  Write it in the item's document, under `## Decisions`, as
  `- <date>. Ruling: <what> — <why> — <what it costs if wrong>.`
- **You can stop at any time.** Once the fix is open, its file and the item's
  state hold what a later session needs, and `/msg:fix <NN>` goes on from
  there. Before that nothing is kept: run this skill again with the same words.

## Find the item

When `git remote` prints `origin`, run `git fetch origin` first: msg sees what
was merged there only after it. When that fails, go on, and say so at step 5.

- The argument starts with an item's number: it is the item. The rest says
  what is wrong.
- Else run `msg status --json`. It lists every open item, also those that are
  built and wait to ship. Leave out an item with no `build.branch`: nothing of
  it is built. The item is the one whose `build.branch` is the branch that
  `git branch --show-current` prints, else the only one left. When several are
  left, ask which one, and recommend the one whose document covers what is
  wrong. When none is left, say that `/msg:hotfix <what is broken>` repairs
  what has shipped, and stop.

## Steps

1. **Run `msg next <NN> --json`** and read `do`, `build` and `ship`.
   - There is no `build.branch`: nothing is built yet. Say so and stop.
   - `ship` is `shipped`: say that `/msg:hotfix <what is wrong>` repairs it, and
     stop.
   - `do` is `/msg:fix <NN>`: a fix is open and not filled in. Its file is the
     one in `tasks` whose name starts with `build.task.number`, and it holds
     what is known of the problem. Go on with it, and open no other at step 6.
     When the person named another problem, say that this one comes first. When
     you stop before it is filled in, say that its file can be deleted.
   - `do` is `/msg:build <NN>`: the item is in its build. Go to step 8 when
     `build.task.title` names this problem, or when nobody named one.
   - Else go to step 2. When nobody said what is wrong, ask. With nobody to
     answer, stop.
2. **Go to the item's branch.** When `do` was `/msg:build <NN>` and the
   repository is on `build.branch`, a change in it belongs to that build: leave
   it as it is, and go to step 3. Else, when `git status --short` prints
   anything, it is someone's work: show it, say that it must be committed or
   stashed first, and stop. When the repository is not on `build.branch`, run
   `git checkout "<branch>"`. When git has no such branch, the item may have
   shipped. Say so, that `/msg:hotfix <what is wrong>` repairs it then, and
   that `msg ship <NN> --anyway` records that it shipped, and stop. When you
   stop before the fix is open, take the repository back to the branch it was
   on.
3. **See the problem happen**, before you look for its cause. Do what the person
   did, in the smallest way that shows it: run the command, send the request,
   call the function. Keep what you did, what came out and what should have.
   When it does not happen, open no fix: the repair of a problem nobody saw is a
   guess. Say what you tried, what each try gave and what you would need to
   know, and stop.
4. **Find the cause**: the place in the code where it goes wrong, which is
   often not the place where it shows. A repair makes the code do what the item
   was meant to do. When it needs more, such as a new requirement or another
   design, it is a new item. Open no fix: say what you found and that
   `/msg:feature <idea>` starts it, and stop. When the cause is in code that
   the item did not change, the problem has shipped:
   `git diff "<target>...<branch>"` shows what it changed, and the session
   context names the target branch. Open no fix: say that
   `/msg:hotfix <what is broken>` repairs it, and stop.
5. **Tell the person, in a few lines,** which item and branch this is about,
   what is wrong, why it happens and in which file, what you would change, and
   what the test will prove. Ask whether to go on. On a no, stop. On a change,
   settle it and ask again.
6. **Run `msg fix new <NN> "<title>" [--tier <tier>]`** and fill in the file it
   prints, as "What to write" says. Write first what is wrong and how to see
   it, in the person's words. Write a ruling now too: step 7 commits it. The
   title says what the repair does, such as "Refuse an empty list": it becomes
   the first line of the commit. The tier is `light` for a change with no
   decision in it, `heavy` for one where a mistake is expensive, and `standard`
   when you name none.
7. **Run `msg fix ready <NN>`.** It ends with the first action of the build.
   Leave that action to step 8.
8. **Run the skill `msg:build`** with the Skill tool, with the item's number as
   its argument and no other instruction.
9. **When that skill ends, run `msg next <NN> --json` again.** When `ship` is
   `waits`, the fix is built: say in two or three lines what was wrong, what
   changed, and how the person can see that it is gone. Else the build stopped,
   and its skill said why: add only that `/msg:fix <NN>` picks it up.

## What to write

Keep the three headings of the file, and write a checkbox only for a criterion:

- `## Context`: what is wrong and for whom. How to see it: what to do, what
  comes out, and what should. The cause: the file, the function and why. Then
  what must not change.
- `## Acceptance criteria`: one for each behaviour that was wrong, as in
  `- [ ] (FR2) An empty list gets no link.` It says what must happen from now
  on, in the very case that failed, so that its test fails on the code of today.
  "The check is fixed" would not have caught the problem. The requirement it
  repairs comes first, when the item has one. A test proves the criterion. Mark
  one `(read)`, after the ids, only when no test can: msg wants at least one
  that is not.
- `## References`: a file of the home as its path from the task file, such as
  `../../roadmap/<slug>/README.md`, and a file of the code as its path from the
  repository's root.
