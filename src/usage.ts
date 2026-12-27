export const USAGE = `msg — check a project's planning docs

Usage
  msg check [--root <dir>]      report on the project.yml of the project the working
                                folder belongs to; --root stands in for that folder
  msg init <name>               create a home, a git repository for planning docs, or
                                set up one that was cloned
  msg set-remote <address>      set the remote of the home you are in, an SSH address
  msg link <path>               register a git repository that exists as a project of
                                the home you are in, and write nothing into the
                                repository; on a second machine, attach the repository
                                to the project the home already holds
  msg new <path>                start a new project in the home you are in, and create
                                what is missing: the folder, the git repository and
                                its first commit
  msg homes                     list the homes on this machine and their projects
  msg where [--root <dir>]      print the folder of the project you are in, from its
                                repository or from its home
  msg context [--short] [--root <dir>]
                                print, as Markdown, the name of that project, where it,
                                its home and its repository are, where each planning
                                doc is, and the commands that work on it; it ends with
                                the planning rules, which --short leaves out
  msg context --hook <event> [--root <dir>]
                                print what a Claude Code hook hands on: that text as
                                one line of JSON, for the event SessionStart, or
                                SubagentStart, which gets the short form
  msg sync [--check] [--root <dir>]
                                recompute the tables and statuses of that project;
                                --check only reports what is stale, writing nothing
  msg status [--quiet] [--all] [--root <dir>]
                                list what is half done in that project: each task file
                                with some boxes ticked and some not, and each
                                test-script.md with open steps; --all covers every
                                project of every home; --quiet prints only the lines
                                of what is half done, nothing otherwise, and always
                                exits 0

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
                        opinionated starts on msg's standards; empty starts on
                        four empty standards docs (defaults to opinionated)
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

  -h, --help      show this
  -v, --version   print the version
`;
