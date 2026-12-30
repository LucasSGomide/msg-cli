# Goal: Give every document that gets executed the same states, kept by msg, and bring the existing homes to them

**Status:** not executed
**Rating:** —

## Context

msg keeps a status for roadmap items and derives one for their tasks. The other documents
that get executed have nothing of the kind, so nobody can list what is still to run. The
owner lost sight of prompts that way.

**How it is today (0.5.0).**

- **Roadmap items** are `planning`, `not-started`, `in-progress`, `parked` or `done`:
  `STATUSES` in `templates/scripts/roadmap-sync.mjs`. msg moves an item out of `planning`
  and derives the rest from its tasks. Only `parked` is written by hand.
- **Prompts** have a `**Status:**` line that is free text. The skills `write-prompt` and
  `write-prompt-slides` write `not executed`, and ask the session that runs the prompt to
  write `executed on <date>`. No `msg` command reads the line, `project.yml` does not name
  the folder `docs/prompts/`, and the README there says that nothing in it is tracked.
- **Explorations** are the nearest thing msg has to a spike. They have a `**Verdict:**`, such
  as `viable, not yet spiked`, and by their README no status.
- **Ditched ideas** are never executed. They need no state.

**What the owner decided.**

- The states are the words roadmap items already have: `not-started`, `in-progress`,
  `parked` and `done`. No new word. `planning` stays an extra first state of items only.
- They are one state machine, defined once in msg and used by every kind of document that
  gets executed, so that a later kind can take it over.
- `parked` is how a person sets aside what they will not run now. What was superseded is
  `parked` too.
- The `**Rating:**` of a prompt goes away: from both skills, with the question they ask at
  the end of a run, and from the prompts that exist.

**What it should do.**

1. The `**Status:**` of a prompt is exactly one of the four words, so that a program can
   read it from the header. The date it ran, and a remark such as "superseded by prompt 18",
   get a place of their own.
2. msg knows which moves between the states are allowed, and refuses the others with a
   sentence that says why. The skills move a prompt through msg and no longer write the
   line themselves.
3. `msg check` reports a document whose state is missing or is no known word.
4. The existing homes are brought to the new states, as described below.

**The homes.** `msg homes` lists them and their projects. On 2026-12-30 there were 63
prompts in four projects: 44 executed, 18 not executed and one superseded. Turn them over
like this:

| Status now | State after |
| --- | --- |
| `not executed`, also with a remark after it | `not-started` |
| `executed on <date>` or `executed <date>`, also with a remark | `done` |
| `superseded by prompt 18, never executed` | `parked` |

Then show the owner every prompt that is `not-started`, by project, and ask which ones to
park. Several are weeks old and may no longer be wanted.

**Settle with the owner before building**, one question at a time, each with your
recommendation:

- which moves are allowed, such as from `parked` back to `not-started`, and what happens
  when a `done` prompt is run again;
- how an exploration gets its state beside its verdict, and which state each verdict of
  today becomes.

**Who waits for it.** The owner's Msg homes app will list the prompts that are
`not-started`, read from the project folders of a home. Its roadmap item is blocked until
the homes are updated.

## Constraints

1. Keep every date and remark a prompt's status holds today. Only the rating is dropped.
2. Do not change how the status of a roadmap item is derived, or the shape of what
   `msg status --json` and `msg next --json` print. The Msg homes app reads the first one as
   a list of items.
3. Update the homes only once the `msg` on the `PATH` and the installed plugin both know the
   new states. If projects run on a separate stable copy of msg by then, that means after a
   release.
4. Never lose work in a home. Either one can hold uncommitted changes and commits that were
   not pushed. Commit only the files this run changed, by their names, and push nothing.
   Never reset, stash or clean a home.
5. Prompt 48 picks the prompts to move by the status `not executed`, and renames
   the homes. If it has not run yet, correct its words. If it has, the homes have other names
   than today.
6. This repository is public. Put no name of another project, no email and no path of
   the owner's machine in it, fixtures and commit messages included.
7. Follow `CLAUDE.md` for branches, commits and landing. Another branch may be in progress:
   do not mix this change with it.

## Output

- The change with its tests, both skills, the templates and the README.
- The updated homes, each with its own commit.
- A proof on this machine: `msg check` passes in every project of every home, no prompt has a
  `**Rating:**` line or an old status, and `msg status --all` lists the same open items as
  before.
