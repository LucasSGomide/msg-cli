---
name: pre-roadmap
description: Turn a raw feature idea into recorded user needs and functional requirements — brainstorm, close gaps, optionally research, then write requirements. Use before /msg:roadmap-plan-item, when there's a feature name but nothing shaped like requirements yet.
---

# Pre-roadmap: idea to requirements

The phase before `/msg:roadmap-plan-item`. Takes a feature name, ends with rows
in the requirements log. Runs in the main thread, not a subagent — every step
but the research one is a live interview.

**Find the project folder first.** The planning documents are in a home, a git
repository of the user's own, and not in the code repository. The session
context names the project folder on its `Project folder:` line. When the context
does not hold it, run `msg where`, which prints it. When `msg where` refuses,
stop, repeat its error line and write nothing.

`project.yml` and every planning path this skill names are inside the project
folder. "The repository" means the code repository, where code, a `package.json`
or a served API description is read.

**Then read `project.yml`.** If the project folder has no `project.yml`, stop and
say so. If `project.yml` has no `requirementsFile` key, stop and say that key is
missing — don't guess a path.

## Argument

Takes a feature name: `/msg:pre-roadmap <feature name>`. Bare invocation asks
for the feature name before anything else.

## Modules and features

A **module** is the umbrella a feature belongs to — e.g. "Admin Management"
holds the "Read Users", "Edit Users", and "Delete Users" features. `UN`/`FR`
numbering is scoped to the **module**, not the feature: the first feature
recorded under a module starts at `UN.1`, and every later feature added under
that same module continues the count instead of restarting. Two different
modules never share a number sequence.

## MVP focus

An MVP is the smallest version of the feature that still does its job. Building
it first keeps the work small enough to review. The rest can be added in a
later session.

**Ask first, once.** Before step 1, ask "Do you want to focus on MVP?" with one
`AskUserQuestion` call: yes, marked recommended, or no. Do not ask it when the
caller told you the answer in so many words, or when the user already answered
it earlier in this conversation. Then tell `/msg:brainstorm` and
`/msg:grill-me` the answer in so many words, so neither asks again. The user
must not be asked three times.

**With no**, nothing in this section applies. Record the full feature, as
always.

**With yes:**

- **The interview sorts before it asks.** Both skills split the feature in two.
  A must is something without which the feature does not do its job for the
  person it is for. Everything else is nice to have. Every question they ask
  recommends the MVP option, and each hands back what was set aside. Your own
  questions follow the same rule: the recommended option is the one that keeps
  the scope smallest and still does the job, and its label says
  `(Recommended — MVP option)`.
- **Offer the extras once**, after step 3 and before step 4. Never earlier: an
  extra offered in the middle of the interview reopens a scope that is not
  settled yet.
  - List what the two skills set aside, and add suggestions of your own. If the
    requirements file already lists nice-to-haves for this feature, they come
    first, in the order the file holds them.
  - Give each one a line that says what it is, an **Effort** line — `small`,
    `medium` or `large`, and what it takes to add — and a **Value** line —
    `high`, `medium` or `low`, and what the application and its users gain.
  - Order the list: least effort first, and at the same effort, most value
    first.
  - Show the whole list, numbered, and ask once whether the scope is enough or
    the user wants to add to it. "The scope is enough" is the recommended
    option, and the MVP option. The user picks any of them, or none. Grill
    what is picked, as a must.
- **Record only the must-haves** in step 5, and the extras the user picked. A
  nice-to-have gets no row, and no must-have is left out to keep the table
  short.
- **Keep what was not picked**, under a `## Nice to haves` heading at the end
  of the requirements file, below the table. Add the heading if the file has
  none, and write the entries in the order they were offered:

  ```markdown
  ## Nice to haves

  - **<Feature> — <name>** — <what it is, in one line>.
    - **Effort:** small — <what it takes to add>.
    - **Value:** high — <what the application and its users gain>.
  ```

  Never drop one: this list is what a later session on the feature is offered.
  An entry leaves the list only when the user picks it and it becomes rows.

## Flow

1. **Determine the module.** Read the requirements file (if it exists) and
   check whether an existing `Module` value fits this feature. Ask the user
   with one `AskUserQuestion` call: reuse the matching existing module
   (recommended, when one plausibly fits), or name a new one. Never assume —
   confirm even an obvious match.
2. **Brainstorm.** Invoke `/msg:brainstorm` for the feature idea. Let it run at
   its own stated defaults (`high` effort, `med` verbosity) — don't override.
3. **Close gaps.** Invoke `/msg:grill-me` at `high` effort / `med` verbosity,
   stated explicitly, to walk whatever branches the brainstorm surfaced. Stop
   once the project view for this feature is settled.
4. **Offer research.** One `AskUserQuestion` call: research common
   frameworks/libraries, best practices, and pitfalls for this kind of
   feature, or skip straight to requirements. Mark a recommended option, but
   never default to yes without the user picking it — this step is genuinely
   optional.
   - If yes: spawn a subagent (Task tool) scoped to this one research pass —
     it uses `WebSearch`/`WebFetch`, has no back-and-forth with the user, and
     reports back a summary. It is not a reusable researcher; don't build it
     as one. Tell it to report only the findings that will actually be
     applied to this feature, each with a one-or-two-line explanation of what
     it means here, in direct, concise terms. Not a bibliography, not a list
     of links, not a survey of everything found.
     That summary has a destination: it is the raw material for the roadmap
     item's `### Technical References` section, which `/msg:roadmap-plan-item`
     writes in the next phase. Keep it in the settled project view so it
     survives to step 6.
   - If no: continue straight to step 5.
5. **Write requirements.** This is the last step — no separate requirements
   skill. Refine the settled project view (plus research findings, if any)
   into user needs and functional requirements, and append them to the file
   named by `requirementsFile` in `project.yml` (default
   `docs/requirements.md`), following its table:

   | Module | Feature | User Need Code | User Need Details | Functional Requirement Code | Functional Requirement Details | Addition Date |
   | ------ | ------- | --------------- | ------------------ | ---------------------------- | -------------------------------- | -------------- |

   - **Module** — the module settled in step 1, exactly as it already appears
     in the table when reused.
   - **Feature** — the feature name, exactly as given (or settled during the
     brainstorm), used later for `/msg:roadmap-plan-item`'s gate-check lookup.
   - **User Need Code** — `UN.<n>`, scoped to the module (see above). Find the
     highest existing `UN.<n>` for this module in the table and continue from
     there; if the module is new, start at `UN.1`.
   - **Functional Requirement Code** — `FR.<un-number>.<sequence>`, nested
     under its user need. One need can have several requirements; a
     requirement names exactly one need.
   - **Addition Date** — today, `YYYY-MM-DD`.
   - One row per need or requirement. Never renumber or rewrite an existing
     row for another feature or module — this file only grows.
6. **Hand off.** Commit first, as "Commit what you wrote" below says. Then
   tell the user the feature now has requirements recorded and
   that `/msg:roadmap-plan-item` is the next step. If research ran, say so and
   name what it found, so the user can hand those findings to plan-item —
   they land in that skill's `### Technical References` section. Do not invoke
   `/msg:roadmap-plan-item` — the user decides when to move on.

## When run unattended

This section applies only when the caller says in so many words that the run is
unattended, as `/msg:autopilot` does. Never infer it from anything else: a skill
that guessed it would stop asking a person who is sitting right there.

Unattended, nothing above changes except how questions are answered:

- **Answer each of your own questions** from the brief the caller names, then
  from the repository, then with the simplest option. Never wait for an answer;
  nobody is there to give one.
- **Write each answer to the run log** — the `## Run log` section of that brief —
  as a decision taken in the user's place: the question, the answer, and where
  it came from (brief, repository, or simplest option). The user reads it after
  the run, so it is the only place they can overrule you.
- **Focus** — read it from the brief's `**Focus:**` line, and never ask. A
  brief with no such line is full scope. With `MVP`, three things change. Rows
  go only to what the brief's scope entry holds, never to anything under the
  brief's `## Nice to haves`. No extras are offered and no `## Nice to haves`
  is written here, because the brief already keeps that list. And "the simplest
  option" is the smallest option that still meets the must-haves.
- **Module** — the module the brief names for this feature; else an existing
  module that plainly fits; else a new module named after the feature.
- **Brainstorm and grill** — do not run them as interviews. The brief's scope
  entry for this feature is the settled project view, filled out from the
  repository. Where it leaves a gap, take the simplest option and log it.
- **Research** — run it only when the brief asks for it for this feature.
  Otherwise skip it, and log that it was skipped.
- **Hand off** — return to the caller instead of stopping. The caller runs
  `/msg:roadmap-plan-item` next.

## How to talk

Short sentences, plain words. Lead with the point. No recap of what the user
just said.

## Commit what you wrote

End by committing, in the home, the documents this skill wrote.

- **When the caller said the run is unattended, do not commit.** The caller
  does.
- **Commit on the branch the home is on.** Never push, and never create a branch
  there.
- **Stage only the paths this skill wrote**: the requirements file, and nothing
  else. Never stage a file it did not write. Name the paths in both commands, so
  other changes in the home stay as they are, staged ones included:

  ```sh
  git -C "<project folder>" add -- <paths>
  git -C "<project folder>" commit -m "<type>: summary" -- <paths>
  ```

- **Write the message as `<type>: summary`**, such as `docs: <what was
  recorded>`.
- **Set no name, email or author.** The home's own git settings carry the
  identity.
- **When the commit fails**, print git's message and leave the files as they are.
