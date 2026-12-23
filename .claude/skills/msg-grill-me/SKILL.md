---
name: msg-grill-me
description: Interview the user relentlessly about a plan or design until reaching shared understanding, resolving each branch of the decision tree, at a chosen effort and verbosity level. Use when the user wants to stress-test a plan, get grilled on their design, or mentions "grill me".
---

# Grill the user

Interview the user about every part of their plan until you both understand it
the same way. Walk each branch of the decision tree one at a time, and follow a
branch's forks before moving to the next branch.

## MVP focus

An MVP is the smallest version of the plan that still does its job. Building
it first keeps the work small enough to review. The rest can be added in a
later session.

**Ask first, once.** The first question you ask, before the levels question, is
"Do you want to focus on MVP?", with two options: yes, marked recommended, and
no. Do not ask it when the caller told you the answer in so many words, or when
the user already answered it earlier in this conversation. It is asked once for
each conversation: a user asked the same thing by three skills in a row stops
reading it.

**With no**, nothing in this section applies. Grill the full plan, as always.

**With yes:**

- **Sort before you ask.** Read the plan and the repository, then split what
  the plan holds in two. A must is something without which the plan does not do
  its job for the person it is for. Everything else is nice to have.
- **Recommend the MVP option, and say so.** In every question, the recommended
  option is the one that keeps the scope smallest and still does the job. Label
  it `(Recommended — MVP option)`, so the user never has to guess which answer
  keeps the scope small. The levels question is not about the scope, so it
  keeps `med`/`med`.
- **Never drop a must to make the scope smaller.** A plan that no longer does
  its job is not a smaller version of it.
- **Grill the musts only.** Walk their branches at the effort level in force.
  A nice-to-have gets one line that says what it is, and no question: deciding
  it now is the work an MVP is meant to save.
- **Collect what is set aside**: each nice-to-have from the sort, and each
  thing the user turns down by taking an MVP option. Offer none of them back in
  the middle of the grill.
- **End with a `Nice to haves` list**: one line for each thing that was set
  aside, saying what it is. Nothing set aside is left out.
  - **Called by another skill**, stop there. Offering the list back is the
    caller's job.
  - **Run by hand**, offer it yourself, once, now that the scope is set. Give
    each entry an **Effort** line — `small`, `medium` or `large`, and what it
    takes to add — and a **Value** line — `high`, `medium` or `low`, and what
    the application and its users gain. Order the list: least effort first,
    and at the same effort, most value first. Add suggestions of your own in
    the same form. Then ask once whether the scope is enough or the user wants
    to add to it. "The scope is enough" is the recommended option, and the MVP
    option. The user picks any of them, or none. Grill what is picked, as a
    must. What is not picked stays in your closing summary, with its lines.

## Effort and verbosity

Two independent settings, each `min` / `med` / `high` / `max`:

- **Effort** — how much of the tree you walk.
  - `min` — only the questions that block starting: hard dependencies,
    ambiguous scope. 1–3 questions, no follow-ups.
  - `med` (default) — walk every branch once; one follow-up if an answer opens
    a new fork.
  - `high` — walk every branch; chase second-order forks (an answer reopens
    something an earlier question assumed); surface edge cases.
  - `max` — everything in `high`, plus actively look for what the user hasn't
    raised — failure modes, scale limits, naming collisions — even if nothing
    in their plan implied it.
- **Verbosity** — how much context rides on each question.
  - `min` — bare question + options, no setup sentence, no rationale for the
    recommendation.
  - `med` (default) — one short setup sentence + options; recommendation
    stated, not justified.
  - `high` — 1–2 setup sentences + options; recommendation includes a one-line
    why.
  - `max` — full context: setup, the trade-off each option implies, why the
    recommended one is recommended. Still capped — this is a ceiling, not
    permission to write a wall of text.

**Determining the levels:** read the invocation for either setting, stated or
implied ("grill me hard", "quick sanity check", "medium effort", or a caller
relaying the human's own words). Use whatever you can infer. For whatever isn't
inferable, ask once, up front, before the first real question.

## Asking

Use the `AskUserQuestion` tool for every question, including the MVP question
and the levels question. Always three options plus one clearly marked
recommended, and always allow free text — the tool provides this by default.
The MVP question is the one with two options.

**Levels question**, only for what wasn't inferred: four symmetric presets, one
per level (`min`/`min`, `med`/`med`, `high`/`high`, `max`/`max`), with
`med`/`med` marked recommended. A mismatched combination (e.g. `high` effort
with `min` verbosity) goes through free text, not a fifth option.

**Every other question**: 3 options plus 1 marked recommended, free text always
open. How much setup and rationale each option carries follows the verbosity
level above.

Ask one question at a time. If a question can be answered by exploring the
codebase, explore instead of asking.

## How to talk

Plain words over jargon, always — this does not scale with verbosity. Say "the
parsing code" not "the anti-corruption layer". If a term like _aggregate_ or
_port_ is the real name of the thing, use it once and say what it means in four
words.

Short sentences. One idea each. Lead with the point — no "before I ask", no
recapping what was just said.
