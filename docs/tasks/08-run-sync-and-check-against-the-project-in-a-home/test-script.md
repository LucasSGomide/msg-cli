# 08 — Test script

Every step runs in one shell, started at the repository root.

## Setup

- [x] Run `export REPO=$PWD T=$(mktemp -d); export HOME=$T/user MSG_HOMES=$T/homes GIT_CONFIG_GLOBAL=$T/gitconfig GIT_CONFIG_NOSYSTEM=1; mkdir -p "$HOME"; echo "$MSG_HOMES"` — prints `homes` inside a new temporary folder.
- [x] Run `npm run build` — exits 0.

## 01 — Run the sync engine with msg sync

- [x] Make a home with a registered repository: `node $REPO/dist/cli.js init acme --git-name Ada --git-email ada@work.example -y && git init -q $T/code/shop && git -C $T/code/shop config user.name Ada && git -C $T/code/shop config user.email ada@work.example && git -C $T/code/shop commit -q --allow-empty -m first && (cd $MSG_HOMES/acme; node $REPO/dist/cli.js add-repo $T/code/shop -y)` — exits 0 and ends with `next: cd <$T>/code/shop && msg where`.
- [x] Add a roadmap item to the project and commit it: `mkdir -p $MSG_HOMES/acme/shop/docs/roadmap/01-first && printf '# 01 — First\n\n**Depends on:** — · **Estimate:** 3 · **Status:** not-started\n' > $MSG_HOMES/acme/shop/docs/roadmap/01-first/README.md && git -C $MSG_HOMES/acme add . && git -C $MSG_HOMES/acme commit -qm item` — exits 0.
- [x] Run `(cd $T/code/shop; node $REPO/dist/cli.js sync --check); git -C $MSG_HOMES/acme status --porcelain` — prints `stale   docs/roadmap/README.md`, then `1 file(s) stale, 0 problem(s).` on standard error, exits 1, and the status prints nothing.
- [x] Run `(cd $T/code/shop; node $REPO/dist/cli.js sync)` — prints `wrote   docs/roadmap/README.md` and exits 0.
- [x] Run `git -C $MSG_HOMES/acme status --porcelain; git -C $MSG_HOMES/acme log -1 --format=%s; git -C $T/code/shop status --porcelain` — prints ` M shop/docs/roadmap/README.md` and `item`, and nothing for the repository.
- [x] Run `(cd $T/code/shop; node $REPO/dist/cli.js sync; node $REPO/dist/cli.js sync --check)` — prints `nothing to do — every table already matches the docs`, then `roadmap tables are up to date`, and exits 0.
- [x] Run `git -C $MSG_HOMES/acme checkout -q shop/docs/roadmap/README.md; git -C $T/code/shop worktree add -q $T/code/shop-fix; (cd $T/code/shop-fix; node $REPO/dist/cli.js sync)` — prints `wrote   docs/roadmap/README.md` and exits 0.
- [x] Run `git -C $MSG_HOMES/acme checkout -q shop/docs/roadmap/README.md; (cd $MSG_HOMES/acme/shop/docs; node $REPO/dist/cli.js sync)` — prints `wrote   docs/roadmap/README.md` and exits 0.
- [x] Run `git -C $MSG_HOMES/acme checkout -q shop/docs/roadmap/README.md; (cd $T; node $REPO/dist/cli.js sync --root $T/code/shop)` — prints `wrote   docs/roadmap/README.md` and exits 0.
- [x] Run `mv $MSG_HOMES/acme/shop/docs/naming.md $T/naming.md; node $REPO/dist/cli.js sync --root $T/code/shop; echo $?; mv $T/naming.md $MSG_HOMES/acme/shop/docs/naming.md` — prints `problem project.yml areas.Naming -> docs/naming.md points at nothing`, then `1`.
- [x] Run `mv $MSG_HOMES/acme/shop/docs/roadmap $T/roadmap; node $REPO/dist/cli.js sync --root $T/code/shop; echo $?; mv $T/roadmap $MSG_HOMES/acme/shop/docs/roadmap` — prints `error: docs/roadmap/ does not exist — run ...`, then `2`.
- [x] Run `git init -q $T/code/other; (cd $T/code/other; node $REPO/dist/cli.js sync)` — exits 1 with `error: <$T>/code/other is not registered in a home — cd into a home and run msg add-repo <$T>/code/other`.
- [x] Run `node $REPO/dist/cli.js sync --root $T/gone` — exits 1 with `error: <$T>/gone does not exist — pass --root an existing folder`.
- [x] Run `node $REPO/dist/cli.js --help` — the usage has a `msg sync [--check] [--root <dir>]` line.

## 02 — Run msg check on the current project

Uses the home, the repository and the worktree made in the steps of 01.

- [x] Run `(cd $T/code/shop; node $REPO/dist/cli.js check)` — prints `msg_version`, then each path under `structure`, `areas` and `requirementsFile` marked `ok`, then the autopilot settings, ends with `project.yml is consistent` and exits 0.
- [x] Run `(cd $T/code/shop; node $REPO/dist/cli.js check) > $T/report; (cd $T/code/shop-fix; node $REPO/dist/cli.js check) | diff $T/report -` — prints nothing and exits 0.
- [x] Run `(cd $MSG_HOMES/acme/shop/docs; node $REPO/dist/cli.js check) | diff $T/report -` — prints nothing and exits 0.
- [x] Run `(cd $T; node $REPO/dist/cli.js check --root $T/code/shop) | diff $T/report -` — prints nothing and exits 0.
- [x] Run `mv $MSG_HOMES/acme/shop/docs/naming.md $T/naming.md; (cd $T/code/shop; node $REPO/dist/cli.js check); echo $?; mv $T/naming.md $MSG_HOMES/acme/shop/docs/naming.md` — prints `areas.Naming -> docs/naming.md  MISSING` in the report, `1 path(s) in project.yml point at nothing.`, then `1`.
- [x] Run `mkdir $T/loose && cp $MSG_HOMES/acme/shop/project.yml $T/loose && (cd $T/loose; node $REPO/dist/cli.js check)` — exits 1 with `error: <$T>/loose is not in a git repository — cd into a registered repository, or into a project folder of a home`, and prints no report.
- [x] Run `(cd $T; node $REPO/dist/cli.js --help)` — the `msg check [--root <dir>]` line says it reports on the `project.yml` of the project the working folder belongs to.

## 03 — Describe sync and check in the README

- [x] Run `grep -nF 'make roadmap-sync' "$REPO/README.md"; echo $?` — prints `1` and no line before it.
- [x] Run `grep -nF 'msg sync [--check] [--root <dir>]' "$REPO/README.md"; echo $?` — prints the Commands line `msg sync [--check] [--root <dir>]` and the paragraph line that starts with it, then `0`.

## Teardown

- [x] Run `rm -rf "$T"` — `ls "$T"` then finds no such folder.
