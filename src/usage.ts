export const USAGE = `msg — check a project's planning docs

Usage
  msg check [--root <dir>]      report on the project.yml of the project the working
                                folder belongs to; --root stands in for that folder
  msg init <name>               create a home, a git repository for planning docs, or
                                set up one that was cloned
  msg set-remote <address>      set the remote of the home you are in, an SSH address
  msg add-repo <path>           create a project for a git repository in the home you
                                are in, and write nothing into the repository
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

Options for add-repo
  --name <name>         the name of the project
                        (defaults to the name of the repository's folder)
  --new, --existing     whether the repository is new
                        (defaults to existing when it has a commit, else new)
  --shape <api|web|both|docs-only>
                        the shape of a new project
                        (defaults to what its code shows)
  --auth, --no-auth     whether a new project has sign-in (defaults to --auth)
  --seed, --no-seed     whether a new project's rule docs start from the defaults
                        msg ships (defaults to --no-seed)
  -y, --yes             ask nothing and take the defaults

  -h, --help      show this
  -v, --version   print the version
`;
