# 04 — Pick the SSH alias of a home

**Roadmap:** [06](../../roadmap/06-create-a-home-with-msg-init/README.md) · **Scope:** back-end · **Depends on:** 03

**Tier:** heavy — it decides which account a home pushes with, and a wrong rewrite rule sends work to the wrong one

## Context

This project is a command-line tool called msg. It creates homes: git repositories of the developer's own for their planning documents, each tied to one git identity. The command that creates a home already records the name and email address to commit with. That covers who a commit says it is from. It does not yet cover which account a push uses.

On a machine with two accounts for the same hosting service, a private one and one from an employer, git cannot tell from an address which account to use, because both accounts connect to the same server. The usual answer is in the settings of SSH, the program git connects with. There the developer gives each account a short name of their own, and says which server and which key it stands for. An address that uses the short name in place of the server's name then goes through that account.

This slice lets a home have such a short name, which the tool calls its alias. When a home is created, the command lists the short names it finds in the SSH settings and lets the developer pick one, or none. Away from a terminal the developer names it with an option, and the default is none. The alias is written into the home's settings file. The command also adds one rule to the home's own git settings. The rule makes git rewrite an ordinary address of the hosting service, the kind a website shows to copy, into the same address through the alias. A developer can then paste the ordinary address and still push with the right account. The guard that runs before each push already reads the alias from the settings file and stops a push that would not go through it.

When a home with an alias is set up again on a second machine, the same rule is applied there. If that machine's SSH settings do not have the short name, or the short name does not say which server it stands for, the command refuses and says what to add.

It is its own slice because reading the SSH settings is a piece of its own, and a home works without an alias.

## Technical details

- **Back-end** — a new `src/core/sshConfig.ts` reads `.ssh/config` under `os.homedir()`. A missing file gives no entry. Keywords are read without regard to case. It lists the `Host` lines that hold one name with none of `*`, `?` and `!`, in file order, and gives the first `HostName` of such an entry's block. A block ends at the next `Host` or `Match` line. `Include` lines are not followed.
- **Back-end** — `src/cli.ts` gains the option `ssh-host`, and `src/commands/init.ts` the value: `--ssh-host <alias|none>`, default `none`. On a terminal and without `-y` it is asked when no flag gave it, as a list of the entries of the SSH config plus `none`, with `none` first; the question is a new function in `src/prompts.ts`.
- **Back-end** — an alias other than `none` must be an entry of the SSH config with a `HostName`. Otherwise `init` refuses, exit `1`, before it writes anything: `error: no Host <alias> in ~/.ssh/config — add it, or pass --ssh-host none`, or `error: Host <alias> in ~/.ssh/config has no HostName — add one, or pass --ssh-host none`.
- **Back-end** — with an alias, `home.yml` gets `sshHost: <alias>` under `git:`, and the home's own git settings get `url.git@<alias>:.insteadOf` set to `git@<HostName>:`, replacing an older value. The output gains a line for it. Without an alias neither is written.
- **Back-end** — an adopted home takes the alias from its `home.yml`; `--ssh-host` is not read. The same two refusals apply, and the rule is set as above.
- **Back-end** — `src/usage.ts` gains `--ssh-host <alias|none>` in the option block of `init`.
- **Back-end** — every test points `HOME`, `MSG_HOMES` and `GIT_CONFIG_GLOBAL` at folders and files it creates under the system temporary folder and sets `GIT_CONFIG_NOSYSTEM=1`; none reads the real SSH config or git identity, and none contacts a network. The SSH config of a test is a file it writes under its temporary `HOME`.

## Acceptance criteria

- [ ] `(unit)` the reader lists the `Host` entries that are one plain name, in file order, and leaves out an entry with a wildcard, a negation or several names; a missing file gives none; `host` and `HOST` read like `Host`
- [ ] `(unit)` the `HostName` of an alias is the first one in its block, a block ends at the next `Host` or `Match` line, and an `Include` line is not followed
- [ ] `(integration)` `msg init work --ssh-host <alias> …` writes `sshHost: <alias>` into `home.yml`, and in the new home `git ls-remote --get-url git@<HostName>:owner/repo.git` prints `git@<alias>:owner/repo.git`
- [ ] `(integration)` with `--ssh-host none`, and with no such flag off a terminal, `home.yml` has no `sshHost` line and the home has no rewrite rule
- [ ] `(integration)` an alias that is not in the SSH config, and one whose entry has no `HostName`, each return `1` with their `error:` line, and no home folder is created
- [ ] `(integration)` adopting a home whose `home.yml` names an alias sets the rewrite rule from this machine's SSH config in place of an older value, whatever `--ssh-host` says, and returns `1` with nothing set when the alias is not there or has no `HostName`
- [ ] `(unit)` on a terminal and without `-y`, the alias is asked as a list that holds `none` first and then each entry of the SSH config
- [ ] `(read)` the usage text names `--ssh-host <alias|none>`

## References

- [Roadmap item](../../roadmap/06-create-a-home-with-msg-init/README.md) — the full picture

## Implement with

No project skill covers this; work directly from this file.
