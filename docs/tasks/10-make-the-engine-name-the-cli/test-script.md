# 10 — Make the engine name the CLI: test script

## Setup

- [x] From the msg repository run `npm ci` if `node_modules` is missing, then `npm run build` — exits 0; then `export CLI=$PWD/dist/cli.js`
- [x] Point every user setting at a temporary folder: `export R=$(mktemp -d) && export HOME=$R/user MSG_HOMES=$R/homes GIT_CONFIG_GLOBAL=$R/gitconfig GIT_CONFIG_NOSYSTEM=1 NPM_CONFIG_UPDATE_NOTIFIER=false NPM_CONFIG_OFFLINE=true` — exits 0
- [x] Make a code repository: `git init -q $R/shop && git -C $R/shop config user.name Ada && git -C $R/shop config user.email ada@work.example && git -C $R/shop commit -q --allow-empty -m first` — exits 0
- [x] Make a home and register it: `cd $R && node $CLI init work --git-name Ada --git-email ada@work.example -y`, then `cd $MSG_HOMES/work && node $CLI add-repo $R/shop -y`, then `cd $R/shop && export P=$MSG_HOMES/work/shop` — both commands exit 0

## 02 — Share the engine's checkbox reading with msg status

- [x] In the project just created, make a hand-run script with two ticked boxes, one open box and one plain line: `mkdir -p $P/docs/tasks/01-demo && printf -- '- [x] first\n  - [X] second\n- [ ] third\n- plain line\n' > $P/docs/tasks/01-demo/test-script.md && cd $P && node $CLI status` — exits 0 and prints `docs/tasks/01-demo/test-script.md  1 open`
- [x] `rm -rf $P/docs/tasks/01-demo && node $CLI status` — exits 0 with `nothing half done in shop`

## Teardown

- [x] `rm -rf $R` — the temporary folder is gone; open a new shell to get your own `HOME` back

## 01 — Engine messages and the no-breakdown line

- [x] In the project just created, `node $CLI sync --check` — exits 0 with `roadmap tables are up to date`
- [x] `grep "No breakdown" $P/docs/tasks/README.md` — prints ``_No breakdown is open. Create one with `/msg:roadmap-task-breakdown NN`._``
- [x] Put the older words back: ``sed -i 's|^_No breakdown is open\..*|_No breakdown is open. Create one with the `msg-roadmap-task-breakdown` skill._|' $P/docs/tasks/README.md``, then `node $CLI sync --check` — exits 1, reports `stale   docs/tasks/README.md` and ends ``Run `msg sync`.``
- [x] `node $CLI sync`, then `node $CLI sync --check` — the first writes `docs/tasks/README.md` with the line of the second step, the second exits 0
- [x] `printf '# 01 — Old\n\n**Depends on:** — · **Estimate:** 1 · **Status:** not-started\n' > $P/docs/roadmap/01-old.md && node $CLI sync --check` — exits 1 with `docs/roadmap/01-old.md: a roadmap item is a folder now — move it to 01-old/README.md`
- [x] `rm $P/docs/roadmap/01-old.md && mv $P/docs/roadmap $R/aside && node $CLI sync --check` — exits 2 with `error: docs/roadmap/ does not exist — create the folder or correct structure.roadmap in project.yml`
- [x] `mv $R/aside $P/docs/roadmap && node $CLI sync --check` — exits 0
