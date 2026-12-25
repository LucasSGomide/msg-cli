# 07 — Test script

Every step runs in one shell, started at the repository root.

## Setup

- [x] Run `export REPO=$PWD T=$(mktemp -d); export HOME=$T/user MSG_HOMES=$T/homes GIT_CONFIG_GLOBAL=$T/gitconfig GIT_CONFIG_NOSYSTEM=1; mkdir -p "$HOME"; echo "$MSG_HOMES"` — prints `homes` inside a new temporary folder.
- [x] Run `npm run build` — exits 0.

## 01 — Find the current project and print it with msg where

- [x] Write a home that records a repository: `mkdir -p $MSG_HOMES/work/web/docs $MSG_HOMES/work/notes $T/code/web/src && printf 'name: work\n' > $MSG_HOMES/work/home.yml && touch $MSG_HOMES/work/web/project.yml && git init -q $MSG_HOMES/work && git init -q $T/code/web && printf '{"projects":{"web":{"path":"%s"}}}\n' $T/code/web > $MSG_HOMES/work/.msg-local.json` — exits 0.
- [x] Run `(cd $MSG_HOMES/work/web/docs; node $REPO/dist/cli.js where)` — prints `<$MSG_HOMES>/work/web` and exits 0.
- [x] Run `(cd $MSG_HOMES/work; node $REPO/dist/cli.js where)`, then the same in `$MSG_HOMES/work/notes` — each exits 1 with `error: <the folder> is not inside a project of the home <$MSG_HOMES>/work — cd into one of its project folders, or register a repository with msg add-repo <path>`.
- [x] Run `(cd $T/code/web/src; node $REPO/dist/cli.js where)` — prints `<$MSG_HOMES>/work/web` and exits 0.
- [x] Run `ln -s $T/code/web $T/link; (cd $T/link; node $REPO/dist/cli.js where)` — prints `<$MSG_HOMES>/work/web` and exits 0.
- [x] Run `git -C $T/code/web -c user.name=Ada -c user.email=ada@work.example commit -q --allow-empty -m first && git -C $T/code/web worktree add -q $T/code/web-fix; (cd $T/code/web-fix; node $REPO/dist/cli.js where)` — prints `<$MSG_HOMES>/work/web` and exits 0.
- [x] Run `(cd $T; node $REPO/dist/cli.js where)` — exits 1 with `error: <$T> is not in a git repository — cd into a registered repository, or into a project folder of a home`.
- [x] Run `git init -q $T/code/other; (cd $T/code/other; node $REPO/dist/cli.js where)` — exits 1 with `error: <$T>/code/other is not registered in a home — cd into a home and run msg add-repo <$T>/code/other`.
- [x] Run `node $REPO/dist/cli.js where --root $T/code/web` — prints `<$MSG_HOMES>/work/web` and exits 0.
- [x] Run `node $REPO/dist/cli.js where --root $T/gone` — exits 1 with `error: <$T>/gone does not exist — pass --root an existing folder`.
- [x] Record the repository in a second home: `mkdir -p $MSG_HOMES/mine/site && printf 'name: mine\n' > $MSG_HOMES/mine/home.yml && touch $MSG_HOMES/mine/site/project.yml && printf '{"projects":{"site":{"path":"%s"}}}\n' $T/code/web > $MSG_HOMES/mine/.msg-local.json; node $REPO/dist/cli.js where --root $T/code/web` — exits 1 with `error: <$T>/code/web is registered in two homes, as mine/site and work/web — remove it from the .msg-local.json of one`.
- [x] Run `printf '{"projects":{"site":{"path":"%s"}}}\n' $T/code/gone > $MSG_HOMES/mine/.msg-local.json; node $REPO/dist/cli.js where --root $T/code/web` — prints `<$MSG_HOMES>/work/web` and exits 0.
- [x] Run `rm $MSG_HOMES/work/web/project.yml; node $REPO/dist/cli.js where --root $T/code/web; touch $MSG_HOMES/work/web/project.yml` — prints `error: <$MSG_HOMES>/work/web holds no project.yml — restore the folder, or remove web from <$MSG_HOMES>/work/.msg-local.json`.
- [x] Run `git init -q --separate-git-dir $T/store $T/code/separate && mkdir $T/code/separate/src $MSG_HOMES/mine/separate && touch $MSG_HOMES/mine/separate/project.yml && printf '{"projects":{"separate":{"path":"%s"}}}\n' $T/code/separate > $MSG_HOMES/mine/.msg-local.json; node $REPO/dist/cli.js where --root $T/code/separate/src` — prints `<$MSG_HOMES>/mine/separate` and exits 0.
- [x] Run `node $REPO/dist/cli.js --help` — the usage has a `msg where [--root <dir>]` line.

## 02 — Infer the shape and areas of a repository

- [x] Run `npx vitest run test/unit/core.test.ts -t inferProject` — exits 0 and every test that runs passes: each builds a repository in a temporary folder and reads its shape, auth, signs and skipped files.
- [x] Run `grep -rn detectShape $REPO/src $REPO/test` — prints nothing and exits 1.

## Teardown

- [x] Run `rm -rf "$T"` — `ls "$T"` then finds no such folder.
