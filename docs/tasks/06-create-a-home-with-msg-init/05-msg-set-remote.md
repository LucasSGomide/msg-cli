# 05 — Attach a remote with msg set-remote

**Roadmap:** [06](../../roadmap/06-create-a-home-with-msg-init/README.md) · **Scope:** back-end · **Depends on:** 04

**Tier:** heavy — it is the check that keeps a home from getting a remote its account does not belong to

## Context

This project is a command-line tool called msg. It creates homes: git repositories of the developer's own for their planning documents, each tied to one git identity and, optionally, to a named shortcut in the settings of SSH that selects the account to push with. A home starts out as a repository that exists on one machine only. To keep a copy elsewhere, or to work from a second machine, it needs the address of a remote copy.

This slice adds the command that sets that address. The developer runs it from anywhere inside a home and gives it the address. The command stores it as the home's remote, adding it when the home had none and replacing it when it had one. It keeps the address exactly as it was typed. It then prints what changed: the old address when there was one, the new one, and the address a push will really go to. That last line matters in a home with a shortcut, because git rewrites an ordinary address of the hosting service into one that goes through the shortcut, and the developer should see that it does.

The command is strict about the kind of address. It accepts only the two forms that connect through SSH. An address of the kind a browser uses is refused with one line that says which form to use, because such an address would push with whatever account the machine has stored, and not with the home's. In a home with a shortcut, the server named in the address must be the shortcut or the server it stands for. Anything else would push somewhere the home's account does not belong, so it is refused as well. One of the two accepted forms is not covered by the rewrite, and the guard that runs before a push would stop it. The command says so when that is the case and names the form that works.

The command never connects to anything. It only changes the home's own git settings and reads them back.

The command that creates a home takes the same address as an option, or asks for it on a terminal, where leaving it empty means the home stays local. It then runs the same steps as its last act.

It is its own slice because a home is complete without a remote copy.

## Technical details

- **Back-end** — a new `src/commands/set-remote.ts`, and the `set-remote` case in `src/cli.ts`. The home is `findCurrentHome` of the working folder. The address is the first positional and must match `git@<host>:<path>` or `ssh://git@<host>/<path>`; a trailing `.git` is allowed and not required.
- **Back-end** — wrong arguments, exit `2`: `error: use the SSH address, git@host:owner/repo` for any other form, and `error: set-remote needs an address — msg set-remote git@host:owner/repo` with none.
- **Back-end** — refusals, exit `1`: `error: not inside a home — cd into one of the homes that msg homes lists`; and, in a home whose `home.yml` names an alias, for a host that is neither the alias nor its `HostName` in the SSH config, `error: <host> is neither the SSH alias <alias> nor its HostName <HostName> — use git@<alias>:<path>`. In such a home the command needs the alias's `HostName`: when the alias is not in this machine's SSH config, or its entry has no `HostName`, it refuses whatever the address, with `error: no Host <alias> in ~/.ssh/config — add it and run msg init <name> again` or `error: Host <alias> in ~/.ssh/config has no HostName — add one and run msg init <name> again`.
- **Back-end** — it runs `git remote add origin <address>`, or `git remote set-url origin <address>` when `origin` exists, with the address as typed. It prints `origin was <old address>` when it replaced one, with the address as git stored it (`git config --get remote.origin.url`; `git remote get-url` gives it after the rewrite rule), then `origin is <address>`, then `pushes go to <address>` with what `git ls-remote --get-url origin` prints. Nothing it runs opens a connection.
- **Back-end** — in a home with an alias, when that last address does not start with `git@<alias>:`, it adds the line `the pre-push check will refuse this address — use git@<alias>:<path>`.
- **Back-end** — `src/commands/init.ts` gains `--remote <address>`, default local only, and `src/cli.ts` the option `remote`. For a new home, on a terminal and without `-y` it is asked when no flag gave it, as a text that may stay empty; the question is a new function in `src/prompts.ts`. An adopted home is asked nothing, and without `--remote` its `origin` stays as it is. An address `set-remote` would refuse stops `init` before it writes anything. Otherwise the steps above run last, for a new and for an adopted home, and their lines come before the `next:` line.
- **Back-end** — `src/usage.ts` gains the line for `msg set-remote <address>` and `--remote <address>` in the option block of `init`.
- **Back-end** — every test points `HOME`, `MSG_HOMES` and `GIT_CONFIG_GLOBAL` at folders and files it creates under the system temporary folder and sets `GIT_CONFIG_NOSYSTEM=1`; none reads the real SSH config or git identity, and none contacts a network.

## Acceptance criteria

- [x] `(integration)` in a home with no remote, `msg set-remote git@example.com:owner/repo.git` stores exactly that address as `origin` and prints `origin is …` and `pushes go to …`; run from a subfolder of the home it does the same
- [x] `(integration)` in a home that has a remote it replaces the address and prints `origin was <old address>` first, with the old address as it was stored even when a rewrite rule covers it
- [x] `(integration)` `git@host:owner/repo`, `git@host:owner/repo.git` and `ssh://git@host/owner/repo` are accepted; `https://host/owner/repo`, a local path and `host:owner/repo` each return `2` with `error: use the SSH address, git@host:owner/repo`, and no address returns `2` with its line
- [x] `(integration)` outside every home it returns `1` with `error: not inside a home — cd into one of the homes that msg homes lists`
- [x] `(integration)` in a home with an alias, an address on the alias's `HostName` is stored as typed and `pushes go to` shows it through `git@<alias>:`; an address on the alias is accepted; another host returns `1` with the line that names the alias and its `HostName`, and `origin` is unchanged; when the alias is not in the SSH config, or has no `HostName`, it returns `1` with the line that names it
- [x] `(integration)` in a home with an alias, the `ssh://` form is stored and the output adds `the pre-push check will refuse this address — use git@<alias>:<path>`
- [x] `(integration)` `msg init <name> --remote <address> …` creates the home with that `origin` and prints the `origin is` and `pushes go to` lines before the `next:` line, and does the same for an adopted home; with an address `set-remote` would refuse it returns the same error and exit code and creates no folder
- [x] `(unit)` on a terminal and without `-y`, the remote is asked when no flag gave it, and an empty answer leaves the home local only; adopting a home does not ask
- [x] `(read)` the usage text lists `msg set-remote <address>` and `--remote <address>`

## References

- [Roadmap item](../../roadmap/06-create-a-home-with-msg-init/README.md) — the full picture

## Implement with

No project skill covers this; work directly from this file.
