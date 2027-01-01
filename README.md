# msg

msg helps you build software with Claude Code, one step at a time. You bring an
idea. msg takes it through a plan, a design, a set of small tasks and the build,
and keeps a record of all of it.

It has two parts:

- **The command line, `msg`.** It keeps the state of every piece of work, checks
  each step, runs your project's checks and makes the commits.
- **A Claude Code plugin.** It brings skills and agents. A skill is a command you
  type in Claude Code, such as `/msg:feature`, and it talks the work through with
  you. An agent is a helper that a skill starts. Agents write and judge the code.

The two share the work in one way everywhere: **the model writes, and code
decides.** A command knows which step comes next, whether a task is accepted, and
how often it is tried again. No model has to remember it. So you can stop at any
point. A new session, which is a new conversation with Claude Code, goes on from
there.

Your planning documents never go into your code repository. They are kept in a
repository of their own, called a [home](#2-create-a-home).

When you only want to know which command to use, run `msg guide`. It opens a cheat
sheet in your browser: the steps of a feature, a command for each situation, and what
to do when something stops.

## Contents

1. [Install](#1-install)
2. [Create a home](#2-create-a-home)
3. [Start a project](#3-start-a-project)
4. [The four standards docs](#4-the-four-standards-docs)
5. [From an idea to built code](#5-from-an-idea-to-built-code)
6. [Fix what is wrong](#6-fix-what-is-wrong)
7. [Stop, and pick up again](#7-stop-and-pick-up-again)
8. [Keep the documents true](#8-keep-the-documents-true)
9. [Review and commit](#9-review-and-commit)
10. [Move to this version](#10-move-to-this-version)
11. [Reference](#reference)

## 1. Install

You need `git`, `jq`, `bash` and Node.js 20.19 or later on your `PATH`. The plugin's
scripts do nothing without them, and mostly say nothing about it.

Build the command line from this checkout, and put `msg` on your `PATH`:

```sh
npm install         # once, in a fresh checkout
make install-local
```

Then install the plugin. The first command checks its files. Run it first: a
plugin that cannot load fails without a word.

```sh
claude plugin validate plugin/
claude plugin marketplace add <path of this checkout>
claude plugin install msg@msg-cli
```

Last, let Claude Code write in the folder of your homes, which is outside your
code. Add this to `~/.claude/settings.json`, once. If the file already has these
keys, add the folder to them.

```json
{
  "permissions": {
    "additionalDirectories": ["~/msg"]
  }
}
```

`~/msg` is where homes are kept unless you set `MSG_HOMES` to another folder.

To update, run `git pull` and `make install-local`. A new session has the new
version.

## 2. Create a home

A home is a git repository for your plans. One home can hold many projects. It
has one git identity, so personal plans and work plans never mix.

```sh
msg init personal
```

It asks for the name and the email the home commits with. It also asks for a remote,
if you have one, and for an SSH alias. You need the alias only when you push with
more than one account: it is the `Host` name of that account in `~/.ssh/config`. The
home is created at `~/msg/personal`.

When you are signed in to `gh` with more than one GitHub account, name the one the
projects of the home belong to:

```sh
msg init personal --gh-account <login>
```

This works for a home you already have, too. The skills then run `gh` as that account
through `msg gh`, whichever account `gh` has active. For `git` the account comes from
the address of `origin`, so `msg link` and `msg check` tell you when that address may
use another one, and print the command that corrects it.

Before each push from a home, msg checks that every commit has the home's email
and that the push goes through its alias. It refuses the push when one does not.

On a second machine, clone the home into the folder of the homes, under the same
name, and run `msg init <name>` again. That puts back the settings git does not copy.
Then, in the home, run `msg link <path>` for each repository.

## 3. Start a project

Run these from inside the home: `cd ~/msg/personal`.

**You have a repository.** Link it:

```sh
msg link ~/dev/shop
```

msg writes nothing into the repository. It creates a folder for the project in the
home, with four empty [standards docs](#4-the-four-standards-docs). Then set two keys
under `build` in the project's [`project.yml`](#projectyml): `checks`, the commands that
check your code, and `test`, the command that runs a test file. [The build](#the-build)
needs the first, and a hotfix needs both.

**You start from nothing.** Create the project:

```sh
msg new ~/dev/shop
```

msg asks how to start:

- **Opinionated** gives you standards that are ready to use, for TypeScript on AWS
  with SST. The database is Postgres on Neon, DynamoDB or none.
- **Empty** gives you the same four documents with nothing decided in them. Set
  `checks` and `test` yourself, as for a repository you link.

Both ask what the project is (an API, a web app or both), whether people sign in, and
which database it has.

An opinionated start writes standards, and no code. It also opens the first
[roadmap item](#what-gets-written), number 01: "Build the working repository".
Building it gives you the repository the standards describe. So your first two
commands in a session are:

```
/msg:tasks 01
/msg:build 01
```

The DynamoDB standards come from the documentation of the tools. No project has
been built on them yet, and the stack doc says so.

## 4. The four standards docs

Every project has four documents in `docs/`, and only four. Each one covers the
whole project.

| Document          | What it decides                                                                                           |
| ----------------- | --------------------------------------------------------------------------------------------------------- |
| `naming.md`       | What things are called: files, code, tables, routes, branches.                                            |
| `architecture.md` | How the code is organised: layers, what may depend on what, errors, who is calling, and how it is tested. |
| `stack.md`        | Which tools the project uses, the settings that are easy to get wrong, and what runs in the cloud.        |
| `design.md`       | How screens look: colours, type, spacing, components and words.                                           |

Every rule has a number, such as `A-12`. Plans, tasks and reviews name a rule by
that number. A number is never used twice, so it always means the same rule.

Read them, and change what does not fit your project. What you change by hand, here
or in `project.yml`, you commit in the home yourself. Write a rule when a decision
comes back a second time, not before.

`msg check` tells you when a number is used twice, or when a plan names a rule that
does not exist.

## 5. From an idea to built code

Start a session in your code repository and say what you want:

```
/msg:feature Let a customer pay with a gift card
```

It goes through seven steps. When one is finished, msg checks the result, records it
and commits it in the home.

| Step       | What happens                                                                                          | Skill         |
| ---------- | ----------------------------------------------------------------------------------------------------- | ------------- |
| `idea`     | You are asked about the problem, who has it and what must be true. One question at a time.            | `/msg:idea`   |
| `design`   | You get a picture of each screen, as one web page. It shows the components, and nothing on it works.  | `/msg:design` |
| `validate` | You look at the design and say yes, or say what to change.                                            | `/msg:design` |
| `item`     | The rules that apply and the work to do are worked out from the design. You are asked about the gaps. | `/msg:item`   |
| `tasks`    | The work is cut into small tasks.                                                                     | `/msg:tasks`  |
| `review`   | An agent that did not write the tasks reads them against the plan, and corrects them.                 | `/msg:tasks`  |
| `build`    | The tasks are built, one at a time.                                                                   | `/msg:build`  |

`/msg:feature` does nothing of its own: it asks msg which step is due, and runs its
skill. So you can also run one step by itself, and it does the same thing.

An item with no screen skips the design, and the item says why. In a project with no
web app, every item does. `msg link` guesses that from the code. When it is wrong,
correct `parts` in `project.yml` to `web`, `api` or `both`.

### What gets written

One **roadmap item** for each feature, in `docs/roadmap/NN-name/` of the project
folder:

- `README.md` is the plan: problem, user needs, requirements, design, rules, work,
  and the decisions that were taken.
- `design.html` is the design. When the project has a design canvas, the feature
  is drawn there on its own sheet, the plan links to it, and this file is its copy.
- `state.json` says which steps are done. Only msg writes it.

And one **task** file for each small change, in `docs/tasks/NN-name/`. A task has
three sections: its context, its acceptance criteria, and its references. An
acceptance criterion is a box to tick: one thing that must be true at the end. Tasks
stay after they are built. They are the history of how the work was done.

### The header of an item

The plan of an item starts with one line under its title:

```
**Kind:** feature · **Depends on:** — · **Status:** planning
```

- **Kind** is `feature`, `setup`, which builds what the project needs before its
  features, or `hotfix`, which repairs what has shipped.
- **Depends on** holds the numbers of the items it waits for, or `—` for none.
- **Status** is `planning`, `not-started`, `in-progress`, `parked` or `done`.

msg writes `planning`, `not-started`, `in-progress` and `done`. An item is `planning`
until its planning steps are done, and a hotfix never is. From then on the status
follows the boxes of its tasks. `done` means built, not shipped.

Only you write `parked`, to set an item aside. To take the item up again, write
`not-started`, or `planning` when its planning steps are not all done, and run
`msg sync`. Commit what you change by hand in the home.

An item that has been parked for more than 90 days is deleted, with its tasks, when a
session starts in its project. msg keeps it when one of its tasks is built, when another
item depends on it, while it has the highest number, and while it has changes you did not
commit in the home.

### The build

`/msg:build 03` builds the tasks of item 03. For each task:

1. msg creates the item's branch, once, from the branch your work lands on.
2. An agent writes the change, test first.
3. **msg proves the test.** It sets the change aside, keeps the new tests and runs
   them: they must fail. Then it puts the change back, and they must pass.
4. **msg runs your checks**, the ones under `build` in `project.yml`.
5. Another agent judges the change against each acceptance criterion. It may reject
   for five reasons only: a criterion that is not met, a bug, a security problem,
   lost data, or a broken rule that the task or the plan names.
6. msg ticks the boxes and makes the commits.

A task that is rejected is tried again. It gets three attempts in all, and each one is
told what went wrong before. After the third, the build stops and tells you why. When
that is settled, run `msg build 03 --retry`, which gives the task three more attempts,
and then `/msg:build 03`.

An agent that judges a task also names what nobody needed. When there is any, one more
agent takes it out after the last task. The report ends with what is left for you, such
as a first deploy.

The build never pushes, never opens a pull request and never merges. The branch is
yours.

When an item needs another one first, its plan says so. Its build starts once the
other has reached the branch your work lands on.

## 6. Fix what is wrong

**You built a feature, and something in it is wrong.** The branch is still there:

```
/msg:fix 03 The total is wrong when two gift cards are used
```

The session makes the problem happen, finds the cause, and tells you what it would
change. When you agree, it adds a fix task to the item and builds it on the same
branch.

**Something is broken in what already shipped:**

```
/msg:hotfix Customers cannot pay since this morning
```

This one starts a `hotfix/` branch from the branch your work lands on. At the end
it asks you what to do with it: merge it now, open a pull request, or leave it.

Both come with a test that fails without the repair. msg proves it with the `test`
command of `project.yml`, and opens no hotfix without one. When the repair is really a
new feature, both stop and say so.

When the branch of an item has reached the branch your work lands on, msg sees it,
and the item is no longer listed as open. After a merge on the remote, run `git fetch`
first. When the branch was merged as one single commit (a squash merge), msg may miss
it: then run `msg ship 03 --anyway`.

## 7. Stop, and pick up again

You can close a session at any time. To see what is open:

```sh
msg status
```

It lists each open item, the step that is due, and the command that does it. A new
session is told the same when it starts. Run that command, or `/msg:feature 03`,
and the work goes on where it stopped. A step that was recorded is not done again.

`msg status --all` covers every project of every home.

To see it in a browser:

```sh
msg dashboard
```

It serves a page at `http://127.0.0.1:4321`, on 127.0.0.1 only, that shows every home,
one at a time. It prints the address, and with `--origin` the one you gave too, opens no
browser, and runs until you stop it. `--port <number>` picks another port.

- The drop-down at the top chooses the home. The home is in the address of the page, as
  `?home=<name>`, so a reload keeps it, and two tabs can show two homes.
- The page opens on "Home". It shows the version of msg, the git name, email and GitHub
  account of the home, and each project with how many items, prompts and explorations
  are open. Above it is the git status of the home: the files with uncommitted changes
  and, with a remote, the commits to push and to pull, and when it was last fetched.
- The dashboard of a project lists its open items, prompts and explorations, each with
  its status, and its next step when it has one. An item is open while a step of it is
  due, and once built while it waits to ship. A prompt or an exploration is open while it
  is not started, in progress or parked.
- The list at the left has every planning document of each project, and a search. A
  document opens formatted, with its tick boxes, links and diagrams. A design opens as
  it is drawn.
- "Copy path" copies where a document is, and the button beside a next step copies the
  command. On a Wayland desktop a copy on the local page needs `wl-copy`, from the
  package `wl-clipboard`.

The page only reads: it changes no file, commit or local branch of a home. "Refresh"
reads the home again, and fetches it from its remote first, when it has one. Nothing
else on the page reaches a remote.

### Open it from another device

`--origin <address>` names one more address that the page may be opened at, such as
`https://laptop.example.ts.net`, for another device that reaches this computer over a
private network. The address is `http` or `https`, a host and, when it needs one, a
port, with no path. msg still listens on 127.0.0.1 only, so something on the computer,
such as the proxy of that network, has to pass the requests on to it.

On a page opened at that address, a web link opens in a new tab of the browser that
shows it, and a copy goes to the clipboard of that device. A browser allows such a copy
only over `https`. The local page works as it does without `--origin`.

**Never make the page public**, as `tailscale funnel` would. There is no sign-in: whoever
can reach the address can read every home on the computer. With Tailscale, that is each
device of your private network, until its access rules say otherwise.

To reach the page through [Tailscale](https://tailscale.com):

1. On the DNS page of its admin console, turn on MagicDNS, and then HTTPS certificates.
   The certificate puts the name of the computer and of its network in a public log, so
   change a name that says too much before.
2. Run `tailscale serve --bg 4321`, with the port of the dashboard. It prints the
   address.
3. Run `msg dashboard --origin <that address>`, and open the address on the other device.

`tailscale serve --https=443 off` stops serving it. Do not use `tailscale serve reset`,
which clears everything that is served. Until you stop it, the address stays on when msg
is stopped, and after a restart of the computer.

On Linux these `tailscale serve` commands need `sudo`, or run
`sudo tailscale set --operator=$USER` once. This holds although the docs of Tailscale say
that a port needs no root.

## 8. Keep the documents true

Documents grow, and code moves on. When you want to clean up, run:

```
/msg:improve
```

Only you can start it. It reads the documents and the code, and writes down what it
finds: a rule said twice, two rules that disagree, a rule about something that is
gone, a document and the code that say different things. It corrects by itself what
changes no meaning, and asks you about the rest. It never changes code.

## 9. Review and commit

These skills work in any repository, also in one msg does not know. For a pull
request they need `gh`, the GitHub command line, signed in.

- `/msg:commit` makes ordered commits out of what you changed, after it shows you
  the plan.
- `/msg:code-review` reviews a branch or a pull request with agents that did not
  write it. One looks for problems, and another tries to prove each one wrong. You
  only hear about what is left. On a pull request it posts them as one review.
- `/msg:stack-review` does the same for a stack: pull requests that are built one on
  top of the other. It reviews them as one change.
- `/msg:address-review` goes through the comments on your own pull request with you,
  fixes what you accept, pushes the fixes, and answers each one.

Two more are for prompts:

- `/msg:write-prompt` turns what you want into a clear one and keeps it in your project
  folder.
- `/msg:run-prompt 07` does the work prompt 07 describes. It goes on with a run that
  stopped part way, and asks before it runs a prompt that is parked or done.

A prompt is `not-started`, `in-progress`, `parked` or `done`, and msg keeps that.
`/msg:run-prompt` moves it along. You only need two commands yourself:

- `msg prompt` lists the prompts that are still to run.
- `msg prompt 07 parked --note "superseded by 09"` sets one aside. `not-started`
  instead of `parked` takes it up again.

An exploration, which is research that changes no code, has the same four states:
`msg exploration` does for it what `msg prompt` does for a prompt.

- `/msg:run-exploration Which payment provider takes gift cards?` writes your question
  down as a new exploration, does the research, and writes what it found and its verdict
  in that document. Say that it is for later, and it only writes the question down.
- `/msg:run-exploration 02` does the research of exploration 02, which is written
  already. It goes on with a run that stopped part way, and asks before it runs an
  exploration that is parked or done.

A prompt or an exploration that has been parked for more than 30 days is deleted when a
session starts in its project. msg keeps one while it has the highest number of its kind,
so that no number is given out twice, and one with changes you did not commit in the home.
An item goes after 90 days, and [more is kept](#the-header-of-an-item).

## 10. Move to this version

### You have a home

Run `msg init <name>` with its name once more. That installs the current checks. Add
`--gh-account <login>` when you use more than one GitHub account.

`msg check` now reports each prompt and exploration whose status is not one of the four
states. It reports problems of items and tasks too, such as a dependency that does not
exist, or a status that the tasks do not give. Give each prompt and exploration its
state by hand, once:

- **A prompt** that says `not executed` becomes `**Status:** not-started`. One that says
  `executed on <date>` becomes `**Status:** done`, with `**Executed:** <date>` on the
  line below. Put a remark on a line of its own, `**Note:** <remark>`, and delete the
  `**Rating:**` line.
- **An exploration** gets `· **Status:** done` at the end of the line that holds its
  verdict, or `not-started` when nobody did the research yet.

msg now deletes a prompt or an exploration that has been
[parked for more than 30 days](#9-review-and-commit), and an item that has been
[parked for more than 90 days](#the-header-of-an-item), unless it has a built task,
another item depends on it, or it has the highest number. What is parked already counts
from the day the home recorded it, so it may go when the next session starts. To keep one,
move it to `not-started` before that: `msg prompt 07 not-started`, or by hand in the header
of an item.

### Your project has table files

Earlier versions wrote a `README.md` with tables in the folders of the roadmap, the
tasks, the explorations and the ditched ideas, and in each task folder. msg ignores
these files now, so you can remove them:

- `docs/roadmap/README.md`
- `docs/tasks/README.md`, and `docs/tasks/NN-name/README.md`
- `docs/explorations/README.md`
- `docs/ditched/README.md`

First save what you wrote in them by hand, such as the text above the tables. Then,
in the project folder, remove them and commit that in the home:

```sh
git rm -qf --ignore-unmatch -- docs/roadmap/README.md docs/tasks/README.md \
  ':(glob)docs/tasks/[0-9]*-*/README.md' docs/explorations/README.md docs/ditched/README.md
git commit -m "chore: remove the old table files"
```

The `README.md` in `docs/roadmap/NN-name/` is the plan of an item: it stays. So does
one in `docs/prompts/`, which msg did not write.

### You have a project in a home

A project made with `msg add-repo` opens as it is. To bring it up to date:

1. In the project folder, run `msg sync`. It writes the status of each item again, as
   the boxes of its tasks give it.
2. In `project.yml`, add the line `target: main`, with the branch your work lands
   on. When the file has an `autopilot` block, replace it with a
   [`build` block](#projectyml).
3. Commit it all in the home:
   `git add . && git commit -m "chore: move to the new msg" -- .`
4. Start a session in the code repository and run `/msg:improve`. It turns the old
   rule documents, one for each topic, into the four standards docs. It asks you
   before it drops anything.

Items you planned before keep their documents, and `msg status` still lists the
tasks that are half done. But they have no `state.json`, so msg cannot build them.
Finish one by hand, or open a new item for what is left of it.

### msg is copied into your repository

Version `0.2.0` and earlier copied msg into the repository, plans included. To move
such a repository to a home:

1. [Create a home](#2-create-a-home), or pick one that `msg homes` lists.
2. In the home, run `msg link <repository>`. It prints the project folder.
3. Copy your plans over: `cp -a <repository>/docs/. <project folder>/docs/`
4. In the project folder's `project.yml`, put the `areas` block of the repository's
   `project.yml` in the place of the `standards` block.
5. Follow [the steps above](#you-have-a-project-in-a-home).
6. Take the old copy out of the repository. Delete what is listed here, and nothing
   of your own:
   - `.claude/skills/msg-*`, `.claude/agents/msg-*`, and the `msg-*` folders under
     `.agents/skills/`
   - in `.claude/hooks/`: `branch-guard-pre.sh`, `branch-guard-post.sh`,
     `acceptance-criteria-gate.sh` and `retire-breakdown-post.sh`, and their entries
     in `.claude/settings.json`
   - if you used Codex: `.codex/agents/msg-*`, the same four scripts in
     `.codex/hooks/` and their entries in `.codex/hooks.json`, and the msg block of
     `AGENTS.md`
   - `scripts/roadmap-sync.mjs` and `project.yml`
   - the msg blocks of the `Makefile` and of `.gitignore`, from the line
     `# --- msg-roadmap:start` to the line `# --- msg-roadmap:end`, and any step of
     your CI that runs `make roadmap-check`
   - the msg block of `CLAUDE.md`, from `<!-- msg-roadmap:start -->` to
     `<!-- msg-roadmap:end -->`
   - in `docs/`: the folders `roadmap`, `tasks`, `explorations`, `ditched` and
     `prompts`, the file `requirements.md`, and the rule documents that `areas` named

## Reference

### Commands

`msg --help` describes every option.

| Command                                                | What it does                                                                           |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| `msg init <name>`                                      | Creates a home, or sets one up again after you cloned it.                              |
| `msg set-remote <address>`                             | Sets the remote of the home you are in.                                                |
| `msg homes`                                            | Lists the homes on this machine and their projects.                                    |
| `msg new <path>`                                       | Starts a new project.                                                                  |
| `msg link <path>`                                      | Makes a project for a repository that exists.                                          |
| `msg guide`                                            | Opens a cheat sheet in the browser: which command to use, and when.                    |
| `msg dashboard [--port <number>] [--origin <address>]` | Serves a page that shows every home, until you stop it.                                |
| `msg status [--all]`                                   | Lists what is open.                                                                    |
| `msg next [NN]`                                        | Says which step is due, and what to run.                                               |
| `msg item new "<title>"`                               | Opens a roadmap item.                                                                  |
| `msg task new <NN> "<title>"`                          | Adds a task to an item.                                                                |
| `msg done <NN> <step>`                                 | Checks a step, records it and commits it.                                              |
| `msg build <NN>`                                       | Says what the build needs next. `--retry` gives a failed task three more attempts.     |
| `msg fix new`, `msg fix ready`                         | Open a fix on an item that was built, and start its build.                             |
| `msg hotfix new`, `msg hotfix ready`                   | Open a hotfix, and start its build.                                                    |
| `msg ship <NN>`                                        | Records that an item reached the branch your work lands on. `--merge` merges a hotfix. |
| `msg check`                                            | Checks the whole project: `project.yml`, the rules, items, tasks and prompts.          |
| `msg prompt [<NN> <state>]`                            | Lists prompts to run, each with its next step, or moves one. `--json` lists all.       |
| `msg exploration [<NN> <state>]`                       | Does the same for explorations, also with `--json`.                                    |
| `msg exploration new "<title>"`                        | Opens an exploration.                                                                  |
| `msg improve start`, `msg improve done`                | Open and close a run of `/msg:improve`.                                                |
| `msg sync`                                             | Writes the statuses of your items again, as the boxes of their tasks give them.        |
| `msg gh pr`, `msg gh api`                              | Run `gh` as the GitHub account of the home.                                            |
| `msg where`, `msg context`                             | Print the project folder, and what a session is told.                                  |
| `msg guard <file>...`                                  | Says whether a file may be edited now. The plugin asks it.                             |

You type the first five yourself, to set things up. After that you will mostly type
`msg status`. The skills run most of the others.

A command exits with `0` when it worked, `1` when it refused, and `2` when it was
called in a wrong way. A refusal ends with one line that starts with `error:`. Lines
marked `problem` above it say what to correct.

### `project.yml`

Every project folder has one. msg writes it, and you may change it.

```yaml
target: main # the branch your work lands on

project:
  parts: both # api, web, both or none
  auth: yes # whether people sign in
  database: neon # neon, dynamodb or none

structure:
  roadmap: docs/roadmap/
  tasks: docs/tasks/

standards:
  naming: docs/naming.md
  architecture: docs/architecture.md
  stack: docs/stack.md
  design: docs/design.md

build:
  checks: npm run lint, npm test # must pass before a task is accepted
  test: npx vitest run # runs the test files it is given
  light: haiku # the model for each size of task
  standard: sonnet
  heavy: opus
```

- Separate the checks with commas. A comma inside quotes is part of the command.
  Without checks, msg refuses to build.
- `test` gets the paths of the test files added at its end. Without it, msg cannot
  prove that a new test fails first. It says so in the report, and it refuses every
  hotfix.
- Each task says how much model it needs: `light`, `standard` or `heavy`. The first
  two attempts use that size, and the third uses the next one up. Leave a size out,
  and msg uses the model shown here.

### What a session gets

The plugin works in every session. In a repository msg does not know, it stays
silent.

- **At the start**, a session is told the project, its folders, its open items and
  the planning rules. An agent is told only the project and its folders. When a session
  starts, msg also deletes the prompts and explorations of the project that have been
  parked for more than 30 days, and the items that have been parked for more than 90. It
  keeps an item that has a built task, that another item depends on, or that has the
  highest number. All of it is one commit of the home, which msg does not push.
  The session names what was deleted, and you see the same message. To bring all of it
  back, run the command the message ends with, `git -C <home> revert <commit>`. To bring
  back one document, run `git -C <home> checkout <commit>~1 -- <path>`, where `<path>`
  is its file from the root of the home, such as `shop/docs/prompts/08-gift-cards.md`,
  and commit it. An item is two folders, one in `docs/roadmap/` and one in `docs/tasks/`.
- **When Claude edits code**, msg looks at the branch first. It refuses the edit while
  your repository is on the branch your work lands on. Code is every file in a folder
  named `src`, `lib`, `app`, `test` or `tests`, and files such as `package.json`. Every
  other file can always be edited.
- **At the end**, it prints what is still open.

### Agents

| Agent                    | What it does                                                    |
| ------------------------ | --------------------------------------------------------------- |
| `msg:breakdown-reviewer` | Reads the tasks of an item against its plan, and corrects them. |
| `msg:implementer`        | Builds one task, test first.                                    |
| `msg:verifier`           | Judges one task. It changes nothing.                            |
| `msg:cleaner`            | Takes out what an item did not need. It adds nothing.           |
| `msg:review-agent`       | Does one step of a code review.                                 |

## Development

```sh
npm install
npm run check   # types, format, build and tests: what a release has to pass
```

- `src/` is the command line, in TypeScript. `plugin/` is the plugin, as Claude Code
  loads it. `templates/` holds what msg writes into a project, and the engine that
  computes the statuses.
- `npm test` starts no agent and uses no network.
- `proofs/` holds scripts that start real sessions, to prove what the tests cannot.
  See [its README](proofs/README.md).

You only need the rest of this section when you change msg and also use it. The
install at the top runs `msg` and the plugin from your checkout, so each edit and each
build would reach every project at once. With a release, your projects run a **stable
copy** instead, and the checkout is only for development.

### Make a release

The stable copy is a second clone of this repository, at the tag of a release. It is
kept in `~/.local/share/msg-cli`, unless you set `MSG_STABLE` to another folder. The
`msg` command and the plugin both come from it, so they are always the same version.

Install msg as [described above](#1-install) first. The version is the one in
`package.json`. When it is released already, raise it and commit that on `main`. Then
run:

```sh
make release
```

It runs the checks, builds the version beside the stable copy, tags it, and puts it in
place. The first release also creates the stable copy, and moves `msg` and the plugin
from your checkout to it. When a step fails, everything stays on the version you had.
Nothing is pushed: the last line is the command that pushes the tag.

- It refuses when the checkout is not on `main`, has changes that are not committed,
  or has a version that is released already.
- It updates the plugin in every configuration folder of Claude Code that has it:
  `~/.claude`, each `~/.claude-<name>`, and the one in `CLAUDE_CONFIG_DIR`.
- There is one stable copy, whatever Node version you use. With a version manager such
  as `nvm`, each Node version that has `msg` runs that same copy.
- Start a new session after a release. One that is open gets the new `msg` at once, and
  can still have the skills it started with.
- `make install-local` refuses from then on. To go back to one checkout for everything,
  delete the stable copy, run `make install-local`, and add the marketplace again.

### Go back to an earlier release

```sh
make stable VERSION=0.5.0
```

It works from any branch and any Node version, and goes forward in the same way. Without
a version, it names the ones there are. After you install a new Node version, run it with
the version you already have: that puts `msg` in the new one.

### Try a change

`msg-dev` is `msg` as your checkout built it. It works on homes of its own, in
`~/.cache/msg-dev`, which you can delete at any time.

```sh
make install-dev   # once: puts msg-dev and msg-dev-session on your PATH
npm run build      # after each change of src/
msg-dev init trial
```

To try the plugin too, start a development session in any repository:

```sh
msg-dev-session
```

It is Claude Code with the plugin of your checkout, and `msg` in it is `msg-dev`. The
stable plugin is not loaded, and neither are your own settings. It takes the same
options as `claude`.

Both refuse to work in a real home, and say so. In a development session, Claude cannot
edit a file there either. A program that Claude runs could still write there, so read
what it asks you to allow.

## License

MIT
