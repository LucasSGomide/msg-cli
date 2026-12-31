---
name: improve
description: Makes a project's documents shorter and truer. Reads the four standards docs, the open items and the code, writes down each rule that is said twice, disagrees with another one or no longer matches the code, then settles them one at a time, asking the person whenever a meaning would change. Also moves a project that still has the old rule docs, one for each topic, to the four standards docs. Never changes code. Only the person starts it, by typing /msg:improve.
disable-model-invocation: true
---

# Improve the project's documents

Every session reads the four standards docs before it changes anything. A rule
that is said twice, or is no longer true, misleads all of them. This skill finds
those rules and settles them. The documents end the same size or smaller.

## Rules that hold for the whole run

- **Find first, settle after.** Write down every finding before you settle one.
  A run that is cut off then loses nothing: run this skill again and it goes on.
- **msg opens and closes the run.** `msg improve done` checks it and commits it
  in the home. So make no commit, and run no git command in the home but the
  ones under "Old rule docs". When a command prints an error and nothing here
  says what to do, show it and stop.
- **The session context gives the paths**: the project folder, the code
  repository, the roadmap items, the tasks and the standards docs, each as
  `Standard, naming: <path>`. `msg context` prints it again.
- **Do what changes no meaning. Ask about the rest**, one finding at a time,
  with the answer you recommend and why. Never change code.
- **A rule is removed for one of three reasons**: what it guards is gone, a tool
  now enforces it, or the person retires it. "Nobody broke it lately" is no
  reason: the rule may be why.
- **An id is permanent.** Never give a rule another number, and never use the
  number of a removed rule again. A removed rule leaves a gap.
- **Add no rule.** What the docs do not say yet is no finding. A rule about
  something that is not built yet is not stale.
- **When nobody can answer**, because the session has no tool to ask with or was
  told it runs unattended, do only what changes no meaning. Leave every other
  finding open, with your recommendation and why after `Proposed:`.

## Steps

1. **Run `msg improve start`.** It prints the path of the run's file,
   `docs/improve.md`. When its `error:` line says that a run is open, read that
   file. It has the line `**Lines before:**`: go to step 4. It does not: the
   reading was cut off, so go to step 2 and add only what the file lacks.
2. **Read, and write each finding when you find it.** When `project.yml` has
   `areas` and no `standards`, read "Old rule docs" first. Read in this order:
   - the four standards docs, whole;
   - what `msg check` prints: each `problem` line is a finding;
   - each item whose `**Status:**` is not `done`, and its tasks with an open
     box. What is done is history: leave it alone, unless a `problem` line names
     it;
   - for each rule, the code it speaks about. Count how often the code follows
     the rule and how often it does not.

   A finding is one box under `## Findings`:

   ```markdown
   - [ ] duplicate: both say a date is stored in UTC, at docs/architecture.md A-5 and docs/stack.md S-9. Proposed: keep A-5.
   - [ ] code disagrees: 9 of 10 files are named like this one, at docs/naming.md N-4 and src/dateFormat.ts:1. Proposed: N-4 says camelCase.
   ```

   The kinds are `duplicate`, `contradiction` (nobody can follow both), `stale`
   (what it is about is gone, a tool enforces it, or a link leads nowhere),
   `unclear` (two readers would do two things), `code disagrees` and `migrate`.
   Name every place in full: a document by its path from the project folder and
   the rule's id, or its line when the rule has none, code by its path from the
   repository's root and its line.
3. **When the reading is finished**, and not before, add above `## Findings` how
   long each doc is, as
   `**Lines before:** naming 120 · architecture 180 · stack 90 · design 10`.
4. **Settle each open finding, in order.** When one of them is a `migrate`, do
   "Old rule docs" instead: it settles them all. First read the places a finding
   names again: an earlier one may have changed them. Tick its box once the
   document is right. When the person chose something you did not propose, end
   the finding with what was done. When they want no change, leave the box open
   and end the finding with `(left: <their reason>)`.
   - **Said twice**: keep the copy in the doc the subject belongs to, with what
     only the other copy said. The other place names its id instead. When that
     place is a rule of its own, it stays, as `- **S-9** See A-5.`
   - **A link that leads nowhere**: correct it. **Unclear words**: write them
     again with the same meaning, and no longer. When you cannot tell what is
     meant, ask.
   - **Ask before you** remove a rule, choose between two that disagree, or
     change what one says. Show each text with its file and line.
   - **A document and the code disagree**: show both, each with file and line,
     and ask which is right. When the code is, change the document. When the
     document is, leave the box open and end the finding with
     `(left: the code is wrong — <what to fix>)`.
   - **A `problem` line names an item or a task**, also one that is done: correct
     the document, and ask when you cannot tell what is right. For a status, run
     `msg sync` once the other documents are right. Name the path of each file
     that changed in the finding.
   - **Two rules have one id**: ask which one keeps it. The other takes a number
     above every one a document names. No other rule ever gets a new number.
   - **A rule goes, or gets a new number**: search the project folder for its old
     id. A range such as `D-1 to D-4` cites D-2 too. In each standards doc, open
     item and open task, correct the citations that mean this rule, and nothing
     else. Add the path of each item and task to the finding.
5. **Run `msg improve done`** when no finding is open, and a ticked one names the
   path of each item and task you changed: msg commits no other. Each `problem`
   line it prints is a finding you missed: write it down, settle it, run it
   again. When findings wait for the person, do not run it. The run stays open.
6. **End** with what changed in each doc and its lines before and after. Say why
   when one got longer. Name each finding that was left or waits, and why, and
   each place where the code is wrong: `/msg:hotfix <what is wrong>` repairs a
   bug there, and `/msg:feature <idea>` plans anything larger. Name each file
   msg printed as `skipped`: its change is not committed. When the run is still
   open, say that nothing is committed yet and that `/msg:improve` goes on with
   it.

## Old rule docs

An older project has one rule doc for each topic, under `areas` in
`project.yml`. The run moves their rules to the four standards docs. The person
has to see the result: unattended, write the findings and leave them all open.
A run that was cut off goes on with the first step here that is not done.

1. **Read the old docs in place of the four.** Write one `migrate` finding for
   each, with where its topics go, and one for each group of things to drop for
   the same reason. Write the other kinds as always, and settle them while you
   write the four docs: never edit an old doc.
   - naming: what files, code, tests, routes, tables and branches are called.
   - architecture: layers, folders, data access, errors, the rules for tests,
     how sign-in works and who may do what.
   - stack: languages, libraries, services, the database engine, infrastructure,
     commands, tools and their traps.
   - design: words on a screen, colours, sizes, components, accessibility.
2. **Ask every question before you write a doc**, and add each answer to its
   finding. Nothing is dropped without a yes.
3. **Note where the old text is kept**, once: when `docs/improve.md` has the
   line `**Old docs:**`, go to step 4. Run
   `git -C "<project folder>" status --short`. When it lists an old rule doc,
   ask the person to commit that change, and stop. Else run
   `git -C "<project folder>" rev-parse --short HEAD`, and add what it prints
   above `## Findings`, as `**Old docs:** commit 1a2b3c4 · written: none`.
4. **Write `docs/naming.md`, `docs/architecture.md`, `docs/stack.md` and
   `docs/design.md`**, each under 230 lines, and name each one after `written:`
   once it is there. Write only those that line does not name yet. A new doc may
   take the place of an old one, so read the old text at the commit of that line:
   `git -C "<project folder>" show "1a2b3c4:./docs/auth.md"`.
   A doc says first what it decides, then that a rule's number is never changed
   or reused. Its rules follow, under a `## ` heading for each topic:
   `- **A-1** <one thing to do, and why>`. The letters are N, A, S and D. A rule
   that has such an id already keeps it, and a new rule takes a number above the
   highest one. With no old ids, each doc counts from 1. A doc may have no rule.
5. **In `project.yml`, replace the block `areas`** with the block `standards`:
   the keys `naming`, `architecture`, `stack` and `design`, each with the path
   of its doc. `msg check` must then print no `problem` line. When one names an
   item or a task, settle it as step 4 of the run says, and add the file's path
   to a finding.
6. **Show the person the result**: for each old doc, where its parts went and
   what was dropped. Ask whether the old docs can go. On a yes, run
   `git -C "<project folder>" rm "<path>"` for each one that is still there and
   is not one of the four, and tick each finding this settled. On a no, change
   what the person names and ask again, or end the `migrate` findings with
   `(left: <their reason>)`. But for step 5, items and tasks stay as they are:
   when an open one names an old rule doc, say so at the end.
