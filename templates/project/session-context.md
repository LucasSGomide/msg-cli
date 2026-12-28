## Planning rules

**Two places.** The project folder, in the home, holds the planning docs:
`project.yml`, the roadmap items, their tasks and the standards docs. The code
repository holds the code. A planning doc never goes into it.

**The steps.** An item goes through seven steps, in this order: idea, design,
validate, item, tasks, review, build. `msg next` says which step is due and
which skill does it. `/msg:feature` runs the steps in order. `/msg:idea`,
`/msg:design`, `/msg:item` and `/msg:tasks` each run one part.

**Code records and commits.** `msg done` checks each step before the build,
records it and commits the item and its tasks in the home. So never commit one
of those steps by hand, and never edit `state.json` or a table: msg writes
both.

**The build.** `/msg:build` builds the tasks of an item. msg creates the
branch, runs the checks, ticks the boxes and makes the commits. During a build,
never do one of those by hand.

**Numbers are permanent.** The number of an item or a task is its id. It never
changes, and it is never used again.

**Standards first.** Read the four standards docs before you change anything:
naming, architecture, stack and design. Cite a rule by its id, such as `A-12`.

**Branch first.** A build has its branch: msg creates it. For any other code
edit, create a branch in the code repository first, such as `fix/04-profiles`.
The guard refuses a code edit while that repository is on its target branch.

**Test first, and few tests.** Write the test before the code that makes it
pass. A test proves a behaviour. Write none for wording, none that repeats
another, and none for an error the application does not handle.

**Tasks are history.** A task file stays after its item is built. Never delete
one.
