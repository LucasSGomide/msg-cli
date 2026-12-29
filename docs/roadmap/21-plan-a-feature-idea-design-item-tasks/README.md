# 21 — Plan a feature: idea, design, item, tasks

**Depends on:** 20 · **Status:** done · **Estimate:** 5 · **Merged:** 2026-12-29

## Context

msg had ten skills for planning: brainstorm, grill, pre-roadmap, plan-item, API contracts, sequence diagrams, wireframes, task breakdown, breakdown review and sync. Each carried its own interview and its own idea of what came next. The two largest were too long to survive a compaction whole.

This item replaces them with five short skills over the steps item 20 put in code. `/msg:idea` interviews and writes the user needs and requirements. `/msg:design` writes a static page of the screens and asks the person to validate it. `/msg:item` works out the rules and the work from the validated design. `/msg:tasks` writes the tasks and has a fresh agent review them. `/msg:feature` runs them in order, from an idea to tasks ready to build.

Each step runs alone or inside the flow, and behaves the same, because both end in the same `msg done`. Any of them can stop and be picked up in another session: what a later session needs is in the item's files.

## Technical Details

### Back-end

A skill holds the conversation and the writing. Code holds the order, the checks and the commits. So no skill decides what is next, judges its own output, or commits.

A design replaces a wireframe. It is `design.html` in the item's folder: one static page, built only from the tokens and components of the project's design doc, never interactive. When the session has a tool that publishes artifacts, the page is also published, private, and its link is recorded in the item.

A skill asks one question at a time, with a recommended answer, and only what a person must decide. With nobody to answer it takes the recommended answer and records it as a ruling.

The API contract and the sequence diagrams are no longer generated: no later step read them. A new route is named in the item's Work section.

### Front-end

None.

## Acceptance

- [x] `/msg:idea`, run alone in a real session, writes user needs and requirements that pass the idea gate, and the step is recorded.
- [x] `/msg:design`, in a project with a web app, writes a design page that passes the design gate and records the validation as unattended when nobody answers.
- [x] `/msg:item` writes Rules that cite ids from the project's standards docs and passes the item gate.
- [x] `/msg:tasks` writes tasks that pass the tasks gate, and the review step is recorded after the reviewer agent ran.
- [x] `/msg:feature`, stopped after one step, goes on from the next step in a new session.
- [x] The ten old planning skills are gone, and nothing in the plugin names them.

## Blockers

None.
