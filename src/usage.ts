export const USAGE = `msg — check a project's planning docs

Usage
  msg check [--json] [--root <dir>]
                                check the whole project the working folder belongs to;
                                it reports on its project.yml, each path it names, and
                                what msg build runs with; it lists a rule id that two
                                rules of the standards docs have, and one that a
                                standards doc, an open item or an open task cites and
                                no rule has; it lists a prompt and an exploration whose
                                status is not one of the states msg prompt takes; it
                                checks the items and the tasks too, such as a
                                dependency that does not exist, a number used twice, a
                                task folder with no item and a status that the tasks do
                                not give; it exits 1 on a problem, and 0 on a note;
                                --json prints only { "problems": [...], "notes": [...]
                                }; --root stands in for that folder
  msg init <name> [--gh-account <login>]
                                create a home, a git repository for planning docs, or
                                set up one that was cloned; --gh-account names the
                                GitHub account of its projects, also in a home that
                                exists, and commits it there
  msg set-remote <address>      set the remote of the home you are in, an SSH address
  msg link <path>               register a git repository that exists as a project of
                                the home you are in, and write nothing into the
                                repository; on a second machine, attach the repository
                                to the project the home already holds
  msg new <path>                start a new project in the home you are in, and create
                                what is missing: the folder, the git repository and
                                its first commit
  msg guide                     open a cheat sheet in the browser: which command to use
                                when, the steps of a feature, where things are kept,
                                and what to do when something stops
  msg dashboard [--port <number>] [--origin <address>]
                                serve a page that shows each home on this machine, its
                                projects, what is open in them and their planning
                                docs; it prints the address, http://127.0.0.1:4321,
                                opens no browser, and runs until it is stopped; the
                                page changes nothing in a home; --port picks another
                                port, and 0 takes a free one; --origin names one more
                                address the page may be opened at, such as
                                https://laptop.example.ts.net, for another device that
                                a private network lets reach this machine
  msg homes                     list the homes on this machine and their projects
  msg gh <pr|api> [...]         run gh pr or gh api as the GitHub account of the home
                                the working folder belongs to, whichever account gh
                                has active; it passes every argument on, and exits as
                                gh did; with no account in the home it is plain gh
  msg where [--root <dir>]      print the folder of the project you are in, from its
                                repository or from its home
  msg context [--short] [--root <dir>]
                                print, as Markdown, the name of that project, where it,
                                its home and its repository are, where each planning
                                doc is, each open item with the step that is due, and
                                the commands that work on it; it ends with the planning
                                rules; --short leaves out the open items and the rules
  msg context --hook <event> [--root <dir>]
                                print what a Claude Code hook hands on: that text as
                                one line of JSON, for the event SessionStart, or
                                SubagentStart, which gets the short form
  msg guard [--root <dir>] <file>...
                                exit 1 when a file is code and that project's
                                repository is on its target branch; a hook asks it
  msg sync [--root <dir>]       write the status of each item of that project again,
                                as the boxes of its tasks give it
  msg status [--quiet | --json | --all] [--root <dir>]
                                list what is open in that project: each item with a
                                step still due, with that step and the command that
                                does it; an item in its build with the task it is at,
                                and with the reason when the build is stopped; an item
                                msg keeps no state for is listed by its task files
                                with some boxes ticked and some not; the items that
                                are built and wait to ship share one line; an open
                                improve run is the last line, and --json leaves it out;
                                --all covers every project of every home; --quiet
                                prints nothing when nothing is open, and always exits
                                0; --json prints the open items as an array of what
                                msg next --json prints
  msg item new "<title>" [--root <dir>]
                                open a roadmap item of that project, with the next
                                number: its document with empty sections, and its
                                state; the item is committed in the home
  msg task new <NN> "<title>" [--root <dir>]
                                add a task file to item NN, for the session to fill
                                in, once the step item is recorded; commits nothing
  msg next [NN] [--json] [--root <dir>]
                                print the step that is due for item NN and the command
                                that does it; with no number, for the one open item,
                                or one line for each when several are open; an item
                                in its build is at a task, and a stopped build gives
                                its reason; a build waits until each item it depends
                                on has shipped; an item that is built waits to ship,
                                or has shipped, and with no number it is printed only
                                when no item has a step due; --json prints it as
                                JSON, with absolute paths, with the state of the item
                                from its header under state, with where the build
                                stands under build, and with waits or shipped under
                                ship; with no number, an open improve run is one more
                                line, which --json leaves out, because it is no item
  msg done <NN> <step> [--root <dir>]
                                check a step of item NN and record it: idea, design,
                                validate, item, tasks or review, in that order; it
                                lists the problems of a step that is not ready, else
                                commits the item in the home
  msg build <NN> [--json] [--root <dir>]
                                print the one action that is due in the build of
                                item NN: the agent to spawn and its prompt, why the
                                build is stopped, or the report once it is done; the
                                first call starts the item's branch from the target
                                branch; it starts no agent, and asking again prints
                                the same action; --json prints the action as JSON
  msg build <NN> --done <implement|verify|cleanup> [--json] [--root <dir>]
                                report that the agent of that action has ended: msg
                                checks the change, decides, and prints what is due
  msg build <NN> --verdict ['<json>'|<file>|-] [--root <dir>]
                                hand msg the verdict of a verifier as JSON: in
                                quotes, from a file or from standard input; it lists
                                what is wrong with a verdict it refuses
  msg build <NN> --retry [--json] [--root <dir>]
                                give a task that failed its three attempts three more
  msg fix new <NN> "<title>" [--root <dir>]
                                open a fix of item NN, which was built and has not
                                shipped: one more task of the item, of the kind fix,
                                for the session to fill in; commits nothing
  msg fix ready <NN> [--root <dir>]
                                check that fix, commit it in the home, and print what
                                msg build NN prints: it is built on the item's branch
  msg hotfix new "<title>" [--root <dir>]
                                open a repair of what has shipped: an item of the
                                kind hotfix with one task, for the session to fill
                                in; it has no planning step; the project must name
                                build.test and build.checks
  msg hotfix ready <NN> [--root <dir>]
                                check that hotfix, record its problem, start its
                                branch from the target branch, and print what
                                msg build NN prints
  msg ship <NN> [--anyway | --merge] [--root <dir>]
                                record that item NN has shipped, once the target
                                branch holds what was built, here or on origin as
                                last fetched; msg next and msg status see that by
                                themselves, so it is needed only for the record
  msg prompt [--json] [--root <dir>]
                                list the prompts of that project that are still to
                                run, each with its next step, /msg:run-prompt <NN>,
                                and the numbers of the parked ones; --json prints
                                every prompt as an array of number, title, doc,
                                state and do
  msg prompt <NN> <state> [--note "<text>"] [--root <dir>]
                                move prompt NN to a state and commit it in the home:
                                in-progress when its run starts, done when it ended,
                                parked to set it aside, and not-started to take it up
                                again; one that stays parked is deleted after 30 days,
                                when a session starts; done adds the day to its
                                Executed line, and it can go back to in-progress, to
                                run once more; it refuses every other move
  msg exploration [--json] [--root <dir>]
  msg exploration <NN> <state> [--note "<text>"] [--root <dir>]
                                the same for the explorations, whose next step is
                                /msg:run-exploration <NN>
  msg exploration new "<title>" [--question "<text>"] [--root <dir>]
                                make an exploration with the next number and commit
                                it in the home
  msg improve start [--root <dir>]
                                open a run that improves the documents of that
                                project: writes docs/improve.md, where each finding is
                                a box to tick, and prints its path; it refuses while a
                                run is open, and to give one up, delete that file
  msg improve done [--root <dir>]
                                close that run once each finding is ticked, or ends
                                with (left: <reason>), and msg check passes; it
                                commits, in the home, project.yml, the rule docs and
                                each file a ticked finding names, and lists what else
                                changed in the project and stays as it is

Options for init
  --git-name <name>     the name the home commits with
  --git-email <email>   the email the home commits with
                        (both default to what git reports in the current folder)
  --ssh-host <alias|none>
                        the Host of ~/.ssh/config the home pushes through
                        (defaults to none)
  --remote <address>    the SSH address of the home's remote, git@host:owner/repo
                        (defaults to local only)
  -y, --yes             ask nothing and take the defaults

Options for link
  --name <name>         the name of the project
                        (defaults to the name of the repository's folder)
  --target <branch>     the branch work lands on
                        (defaults to the branch origin/HEAD points at, else the
                        current branch, else main)
  -y, --yes             ask nothing and take the defaults

Options for new
  --name <name>         the name of the project
                        (defaults to the name of the folder)
  --start <opinionated|empty>
                        opinionated starts on msg's standards, opens item 01,
                        which builds the repository to them, and names the
                        commands msg build runs; empty starts on four empty
                        standards docs, no item and no command
                        (defaults to opinionated)
  --parts <api|web|both>
                        what the project is (defaults to both)
  --auth, --no-auth     whether it has sign-in (defaults to --auth)
  --database <neon|dynamodb|none>
                        its database; a web project has none (defaults to neon)
  --region <region>     the AWS region of an opinionated start
                        (defaults to us-east-1)
  --stages <a,b>        the stages of an opinionated start
                        (defaults to dev,production)
  -y, --yes             ask nothing and take the defaults

Options for item new
  --kind <feature|setup>
                        what the item is (defaults to feature); msg hotfix new
                        opens a hotfix
  --depends-on <NN,NN>  the items it waits for

Options for task new
  --tier <light|standard|heavy>
                        how much model the task needs (defaults to standard)
  --kind <code|docs|fix>
                        what the task is (defaults to code)
  --depends-on <MM,MM>  the tasks of the same item it waits for

Options for fix new
  --tier <light|standard|heavy>
                        how much model the fix needs (defaults to standard)

Options for ship
  --anyway              record it though msg does not see it: a squash merge may
                        leave no trace msg can see
  --merge               a hotfix only: merge its branch into the target branch
                        first, with a merge commit; pushes nothing

Options for prompt and exploration
  --note "<text>"       a remark, added to the Note line of the document

Options for exploration new
  --question "<text>"   the question of the exploration, - to read it from
                        standard input

Options for done
  --none "<reason>"     design: the item has no screen, and why; without it the
                        design is the design.html of the item's folder
  --artifact <url>      design: where a person sees it, such as its canvas sheet
  --by "<name>"         validate: who validated the design
                        (defaults to the name the home commits with)
  --unattended          validate: nobody did, the run had nobody watching
  --summary "<text>"    review: what the review found, which review requires

  -h, --help      show this
  -v, --version   print the version
`;
