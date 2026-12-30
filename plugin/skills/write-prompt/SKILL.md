---
name: write-prompt
description: Structure a prompt as a Goal/Context/Constraints/Tone/Output/Examples markdown block, filling it from what the user already said and asking only for what's missing. Use when the user asks to generate, write, or structure a prompt for a task.
---

# Write a structured prompt

Turn what the user already said into a structured prompt, and interview them
only for the parts they didn't cover. The prompt is the deliverable — write
it, don't summarize it.

**Find the project folder first.** Prompt files are planning documents, kept in
a home, a git repository of the user's own, and not in the code repository. The
session context names the project folder on its `Project folder:` line. When the
context does not hold it, run `msg where`, which prints it. When `msg where`
refuses, do not stop: give the prompt in the conversation, write no file, and say
that `msg link <path>` registers the repository.

## Template

```markdown
# Goal: <short descriptive text — the prompt's main goal>

**Status:** not-started

## Context
<descriptive text, more detail on what the user wants to achieve>

## Constraints
1. <constraint>
2. <constraint>

## Tone
<optional — only when the intended output is text/a document>

## Output
<optional — the format the prompt should produce: code, a script in another
language, an MD file, etc.>

## Examples
<optional — examples the user provides for the goal>
```

- **Goal** — required, one line, imperative/descriptive.
- **Context** — required. No fixed length; scale it to how bold the task
  is. A small task gets 1–2 sentences; an ambitious one gets a fuller
  paragraph. Still no filler.
- **Constraints** — numbered list. Only written when real constraints exist
  or are elicited. Never invent one.
- **Tone** — optional. Include only when the intended output is text or a
  document. If it applies and the user hasn't stated one, default to
  "direct, clear, avoiding jargon, explaining like a teacher addressing a
  beginner."
- **Output** — optional. Include only when the deliverable format isn't
  already obvious from Goal and Context.
- **Examples** — optional. Include only when the user actually supplies
  examples. Never fabricate one.

Omit an inapplicable optional section entirely — no empty headings.

## Flow

1. **Read the request.** Map whatever it already states onto Goal, Context,
   Constraints, Tone, Output, Examples.
2. **Check the scope.** Decide whether the request is one cohesive change
   (several related parts of a single deliverable) or genuinely spans more
   than one independent concern (e.g. "fix a skill, update the CLI, add an
   agent, and create a new skill" — four unrelated deliverables). If it's
   genuinely multiple concerns, stop drafting and tell the user it should be
   split: propose the number of prompts and a one-line goal for each, and
   confirm before writing anything. If it's one cohesive change, continue.
3. **Assess the gaps:**
   - Goal unclear or missing → gap.
   - Context too thin for how ambitious the task sounds → gap.
   - The task clearly has real constraints but none are stated → gap.
   - Tone and Output are gaps only when the prompt genuinely needs them
     (Tone when the output is a document; Output when the format is
     genuinely ambiguous) — never force them.
   - Examples are never a gap.
4. **Decide how much to ask from the size of the gaps:**
   - No real gaps → ask nothing; draft directly.
   - A little missing (e.g. Context thin, everything else clear) → ask only
     what blocks the draft, one to three questions.
   - A lot missing (Goal vague, Context absent, Constraints unstated) → ask
     about every missing field, and follow up when an answer opens a new
     question.
5. **Ask about exactly the missing template fields**, and nothing else. One
   question at a time, each with a recommended answer and why. Read the
   repository first, and never ask what it answers.
6. **Assemble the prompt(s)** from the original request plus the user's
   answers, following the template and section rules above. Every prompt
   gets the `Status` line from the template, set to exactly `not-started`: msg
   reads it.
7. **Name and number each file.** Prompt files live under `docs/prompts/`
   of the project folder
   (create the directory if it doesn't exist) and are named
   `NN-<kebab-slug-of-the-goal>.md`, where `NN` is a zero-padded,
   project-wide sequence number — scan existing filenames for the highest
   `NN` prefix (ignore unnumbered legacy files) and increment by one per new
   prompt. Numbers are permanent: never reuse or renumber an existing file.
8. **Tag multi-prompt runs.** If step 2 produced more than one prompt, add a
   `**Run:**` line below each file's `Status` stating whether it can run in
   parallel with its siblings or must run sequentially, e.g.:
   ```markdown
   **Run:** parallel with 02, 03 — no shared files
   ```
   or
   ```markdown
   **Run:** sequential — depends on 01
   ```
   Base the call on whether the prompts touch overlapping files/state. This
   lets GitButler put independent prompts on separate branches worked in
   parallel, and keep dependent ones sequential on the same stack. Omit this
   line for a single-prompt run.
9. **Write the file(s).** Never overwrite an existing prompt. Tell the user
   the path(s). When a file was written, don't also paste the full contents into
   chat.

## Executing a written prompt

A prompt is `not-started`, `in-progress`, `parked` or `done`. msg moves it from one
to the next, refuses a move that makes no sense and commits the file. So never write
the `Status`, `Executed` or `Note` line of an existing prompt by hand.

Whatever invokes/runs a prompt file (an agent, a skill, or the user pasting
it in) reads its `Status` first:

- `not-started`: run it.
- `in-progress`: an earlier run stopped part way. Say so, and go on from there.
- `done`: say on which day it ran, and ask before you run it again.
- `parked`: say so, with its `Note`, and ask before you run it. On a yes, run
  `msg prompt <NN> not-started` first.

Then:

1. **Run `msg prompt <NN> in-progress`**, unless it is there already.
2. **Before writing any code, create a new branch dedicated to this prompt's
   session.** Check first whether the repo already states its own
   branching/VCS convention (a project CLAUDE.md, a VCS skill like
   GitButler's, or similar) and follow it — naming, tool, everything. Only
   when nothing says otherwise, default to: GitButler (`but`) if it's set up
   in the repo, else a plain `git checkout -b`. Do not skip creating a branch
   regardless of which path applies.
3. Do the work the prompt describes.
4. **Run `msg prompt <NN> done`** once that work is actually done. This is the last
   step of execution, not an afterthought the surrounding conversation can crowd
   out. msg writes the day. Add `--note "<text>"` for what a reader must know,
   such as a part that was left out.

When the run is given up, run `msg prompt <NN> parked --note "<why>"`. Do the same
for a prompt that another one replaces.

## How to talk

Short sentences, plain words. Lead with the point. No recapping what the
user just said, no praise, no filler.

## Commit what you wrote

End by committing, in the home, the documents this skill wrote.

- **When the caller said the run is unattended, do not commit.** The caller
  does.
- **Commit on the branch the home is on.** Never push, and never create a branch
  there.
- **Stage only the paths this skill wrote**: the prompt files under
  `docs/prompts/`, and any table `msg sync` rewrote. Never stage a file it did
  not write. Name the paths in both commands, so other changes in the home stay
  as they are, staged ones included:

  ```sh
  git -C "<project folder>" add -- <paths>
  git -C "<project folder>" commit -m "<type>: summary" -- <paths>
  ```

- **Write the message as `<type>: summary`**, such as `docs: <what was
  recorded>`.
- **Set no name, email or author.** The home's own git settings carry the
  identity.
- **When the commit fails**, print git's message and leave the files as they are.
