# Goal: <what this run builds, in one line>

**Status:** not executed
**Rating:** —
**Focus:** <MVP | full scope>

## Context

<Two to five sentences: what the application is, who it is for, and what this
run adds to it. Name the kind of application — web, desktop, command line, an
API, a front end over an existing API — and the stack.>

Run with `/msg:autopilot docs/prompts/NN-slug.md`.

## Scope

<An ordered list. The run takes the items in this order, one roadmap item each.
Every behaviour the interview skills would ask about is decided here, so the
run never has to guess. In a repository with no application code yet, item 1
is the foundation. With an MVP focus the list holds the must-haves and the
extras the user picked, and nothing else.>

1. **Foundation** — <the framework scaffold, the test runner, and the commands
   that become `autopilot` → `checks` in `project.yml`>.
2. **<Feature name>** — module: <module>. <What it does, in plain words.>
   - **Who and why** — <the user and the need>.
   - **Behaviour** — <each rule decided: inputs, outputs, limits>.
   - **Screens** — <entry, flow, and what empty, loading, error and
     filtered-to-nothing say; omit for a feature with no screen>.
   - **Errors** — <what fails and what the user or caller sees>.
   - **Already planned as** — <roadmap item number, only when it is>.

## Where things stand

Checked <YYYY-MM-DD>:

- <A fact the run relies on, as it was checked in the code repository and in
  the project folder: what exists, what does not, which rule docs are stubs,
  which check commands exist yet.>

## Guardrails

Passed to every agent of the run word for word, never summarised.

- <A limit of this project, in prose, with one line of why.>

## Fixed answers

What the interview skills are answered with, in the user's place.

- **Research** — <run it for: …, or skip it>.
- **Front-end reference** — <a URL, or none>.
- **<A question the run would otherwise ask>** — <the answer>.

## Ending

<`leave-branches` or `fast-forward`, and the target branch. Leave this section
empty to use `autopilot` → `ending` in `project.yml`.> Checks that need a person
go <to the report | into the task files>.

## Nice to haves

<Only with an MVP focus; a full-scope brief leaves this section out. What was
offered and not picked, in the order it was offered: least effort first, and at
the same effort, most value first. This run builds none of it. Once the run has
ended, `/msg:autopilot` on this brief offers the list again.>

1. **<Name>** — <what it is, in one line>.
   - **Effort:** <small | medium | large> — <what it takes to add>.
   - **Value:** <high | medium | low> — <what the application and its users
     gain>.

## Not in this run

- <Something a reader might expect here that is deliberately left out, and is
  not on offer as a nice-to-have.>
