## Planning rules

**Two places.** The project folder, in the home, holds the planning docs:
`project.yml`, the roadmap items, their tasks and the standards docs. The code
repository holds the code. A planning doc never goes into it.

**The steps.** An item goes through seven steps, in this order: idea, design,
validate, item, tasks, review, build. `msg next` says which step is due and
which skill does it. `/msg:feature` runs the steps in order. `/msg:idea`,
`/msg:design`, `/msg:item` and `/msg:tasks` each run one part.

**Code records and commits.** `msg done` checks each step before the build,
records it and commits the item and its tasks in the home. So never commit a
step by hand, and never edit `state.json` or the status of an item: msg writes
both. Only a person parks an item, by writing `parked` as its status. When a session
starts, msg deletes an item that has been parked for more than 90 days, with its
tasks. It keeps one that has a built task, that another item depends on, or that has
the highest number.

**The build.** `/msg:build` builds the tasks of an item. msg creates the
branch, runs the checks, ticks the boxes and makes the commits. During a build,
never do one of those by hand.

**After the build.** An item ships when its branch reaches the target branch.
msg sees that by itself, and `msg status` lists the items that still wait.
`/msg:fix` repairs an item that has not shipped, as one more task on its branch.
`/msg:hotfix` repairs what has shipped, as an item of its own with no planning
step. No `msg` command pushes or opens a pull request. `/msg:hotfix` does it only
when the person chooses it.

**Prompts and explorations.** Each is `not-started`, `in-progress`, `parked` or
`done`. msg writes the line and commits it, so never write it by hand. Run a prompt
with the skill `/msg:run-prompt <NN>`. `/msg:run-exploration` takes a number or a
question: it runs the exploration that has the number, and starts a new one with the
question. Use both also when you are asked in plain words, such as "execute prompt
50": the skill moves the state. An exploration changes no code: what it finds feeds
an idea. When a session starts, msg deletes each one that has been `parked` for more
than 30 days, in a commit of the home. It keeps the highest number of each kind, and
what has changes that are not committed.

**Numbers are permanent.** The number of an item or a task is its id. It never
changes, and it is never used again.

**Standards first.** Read the four standards docs before you change anything:
naming, architecture, stack and design. Cite a rule by its id, such as `A-12`.
When two rules disagree, or one no longer matches the code, say so. The person
starts `/msg:improve`, which settles it.

**Branch first.** A build has its branch: msg creates it. For any other code
edit, create a branch in the code repository first, such as `chore/new-linter`.
The guard refuses a code edit while that repository is on its target branch.

**Test first, and few tests.** Write the test before the code that makes it
pass. A test proves a behaviour. Write none for wording, none that repeats
another, and none for an error the application does not handle.

**Tasks are history.** A task file that was built stays. Never delete one.
