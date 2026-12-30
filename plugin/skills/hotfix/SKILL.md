---
name: hotfix
description: Repairs something broken in what has already shipped. Sees the problem happen on the target branch, finds its cause, says what it would change and asks, then opens a hotfix and has it built on its own branch, with a test that would have caught it. Ends by asking how it reaches the target branch, and merges or pushes only on that answer. Use when someone says "production is broken", "hotfix", "users see an error", "this broke after the release", or runs /msg:hotfix with what is broken or a hotfix's number. For an item that has not shipped, use /msg:fix.
---

# Repair what has shipped

Something is broken in what people already use. The repair is an item of its
own, a hotfix, with one task and no planning step, built on a branch that starts
from the target branch. This skill sees the problem happen, finds its cause,
asks the person, writes the hotfix, has it built, and asks how it should ship.

## Rules that hold all the way

- **Only the answer to the last question merges or pushes.** A yes that was
  given before it does not count. With nobody to answer, neither happens.
- **msg decides, you write.** `msg hotfix ready` checks what you wrote, commits
  it in the home and starts its build. So never call your own work ready. When
  it prints `problem` lines, fix each one and run it again. When a `msg` command
  prints an `error:` line and no `problem` line, show it and stop.
- **Run git in the code repository only**, never in the home. The session
  context gives its path: go there first when the session started elsewhere.
- **msg gives the paths.** `msg hotfix new` prints the paths of the document and
  of the task file. `msg next <NN> --json` prints `doc`, the document, and
  `tasks`, the task folder. Never build a path yourself. Write in those two
  files and nowhere else.
- **Change no code yourself.** Read the code repository and run what it holds
  as much as you need. The agents of the build write the test and the repair.
  A script you need to see the problem goes in a temporary folder outside it.
- **Ask one question at a time**, with the answer you recommend and why. Ask
  only what a person must decide.
- **When nobody can answer**, because the session has no tool to ask with or
  was told it runs unattended, take the answer you would have recommended.
  Write it in the document, under `## Decisions`, as
  `- <date>. Ruling: <what> — <why> — <what it costs if wrong>.`
- **You can stop at any time.** Once the hotfix is open, its files and its state
  hold what a later session needs, and `/msg:hotfix <NN>` goes on from there.
  Before that nothing is kept: run this skill again with the same words.

## Find where to start

- The argument is a number: run `msg next <NN> --json`.
  - `kind` is not `hotfix`: say that `/msg:fix <NN>` repairs an item that has
    not shipped, and `/msg:hotfix <what is broken>` what has. Then stop.
  - `step` is `problem`: the hotfix is open and not ready. Go on from step 1
    with the problem its title and its files name, and open no other at step 5.
  - `do` is `/msg:fix <NN>`: a fix of this hotfix is open. Say that this command
    goes on with it, and stop.
  - `step` is `build`: go to step 7. `ship` is `waits`: go to step 9.
  - `ship` is `shipped`: say so, with `note`, and stop.
- Else run `msg status --json`, which lists every open item. A hotfix whose
  title names the problem, or the only hotfix when nobody named one, is the one:
  go on as for its number. Otherwise go to step 1. When nobody said what is
  broken, ask. With nobody to answer, stop.

## Steps

1. **Go to the code that shipped.** Run `msg check` first. When it prints
   `none` for `build.test` or `build.checks`, say that a hotfix needs that key
   in `project.yml`, name the command this repository has for it, and stop. The
   session context names the target branch, as `Target branch: <name>`, and
   `msg context` prints it again. When `git status --short` prints anything, it
   is someone's work: show it, say that it must be committed or stashed first,
   and stop. When the repository is not on the target branch, run
   `git checkout "<target>"`. When you stop before the hotfix is open, take it
   back to the branch it was on. When `git remote` prints `origin`, run
   `git pull --ff-only origin "<target>"`. When that fails, go on from the code
   as it is here, and say so at step 4.
2. **See the problem happen** there, before you look for its cause. Do what the
   person did, in the smallest way that shows it: run the command, send the
   request, call the function. Keep what you did, what came out and what should
   have. When it does not happen, open no hotfix: the repair of a problem nobody
   saw is a guess. Say what you tried, what each try gave and what you would
   need to know, and stop. A problem that only the branch of an item shows has
   not shipped: `/msg:fix <NN>` repairs it.
3. **Find the cause**: the place in the code where it goes wrong, which is often
   not the place where it shows. A repair is the smallest change that makes the
   code do what it was meant to do. When it needs more, such as a new
   requirement or another design, it is a new item. Open no hotfix: say what you
   found and that `/msg:feature <idea>` starts it, and stop.
4. **Tell the person, in a few lines,** what is broken, why it happens and in
   which file, what you would change, and what the test will prove. Ask whether
   to go on. On a no, stop. On a change, settle it and ask again.
5. **Run `msg hotfix new "<title>"`** and fill in the two files it prints, as
   "What to write" says. Write first what is broken and how to see it, in the
   person's words. Write a ruling now too: step 6 commits it. The title says
   what the repair does, such as "Refuse the link of a deleted list": it names
   the branch, and becomes the first line of the commit.
6. **Run `msg hotfix ready <NN>`.** It creates the branch, and ends with the
   first action of the build. Leave that action to step 7.
7. **Run the skill `msg:build`** with the Skill tool, with the hotfix's number
   as its argument and no other instruction.
8. **When that skill ends, run `msg next <NN> --json` again.** When `ship` is
   `waits`, the hotfix is built: go on. Else the build stopped, and its skill
   said why: add only that the command in `do` picks it up, and stop.
9. **Ask one question: how should it reach the target branch?** When
   `git remote` prints `origin`, run `git fetch origin` and
   `msg next <NN> --json` first: when `ship` is now `shipped`, run
   `msg ship <NN>`, say so and stop. Say, in a line or two, what was broken and
   what changed. Its branch is `build.branch`. Recommend the first answer: the
   branch passed every check.
   - **Merge it now.** Bring the target branch up to date, as in step 1. When
     that fails, show what git says and stop. Run `msg ship <NN> --merge`: it
     merges the branch, records it and pushes nothing. The target branch may
     hold what the build did not see, so run the commands under `build.checks`
     of `project.yml` again. When they pass, say that the target branch is
     theirs to push. When one fails, show it and say that the branch must not
     be pushed yet: `/msg:hotfix <what fails>` repairs it, or
     `git revert -m 1 <commit>`, with the commit msg printed, takes the merge
     back. After a conflict nothing is merged: the person merges by hand, and
     `msg ship <NN>` records it.
   - **Open a pull request.** Offer it only when there is an `origin`. Run
     `git push --set-upstream origin "<branch>"`, then open one into the target
     branch with the tool the session has, such as `msg gh pr create`, which
     runs `gh` as the GitHub account of the home. Write it from the document,
     and name no file of the home. With no such tool, say that opening it is
     theirs to do. Once it is merged, `git fetch` and `msg ship <NN>` record it.
   - **Leave the branch as it is.** Do this too when nobody can answer, and
     write no ruling. Say that nothing was merged or pushed, name the branch,
     and say that `/msg:hotfix <NN>` asks again.

## What to write

In the document, `## Problem` says what is broken, for whom, since when, and how
to see it: what to do, what comes out, and what should. `## Cause` names the
file, the function and why. `## Fix` says what changes, in words, and what stays
as it is. In the task file, keep the three headings, and write a checkbox only
for a criterion:

- `## Context`: the problem and its cause, in short, and what must not change.
- `## Acceptance criteria`: one for each behaviour that was wrong, as in
  `- [ ] The link of a deleted list answers 404.` It says what must happen from
  now on, in the very case that failed, so that its test fails on the code of
  today. "The check is fixed" would not have caught the problem. It names no
  requirement: a hotfix has none. A test proves the criterion. Mark one
  `(read)` only when no test can: msg wants at least one that is not.
- `## References`: the document, as `../../roadmap/<slug>/README.md`, and files
  of the code, each as its path from the repository's root.
