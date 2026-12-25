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

## 03 — Register a repository with msg add-repo

- [x] Run `node $REPO/dist/cli.js init acme --git-name Ada --git-email ada@work.example -y` — exits 0 and ends with `next: cd <$MSG_HOMES>/acme && msg add-repo <path>`.
- [x] Make a repository: `mkdir -p $T/code/My_Shop.js/src && cd $T/code/My_Shop.js && git init -q && git config user.name Ada && printf '{"dependencies":{"express":"5"}}' > package.json && touch src/index.js && git add . && git -c user.email=ada@work.example commit -qm first; cd $REPO` — exits 0.
- [x] Run `(cd $MSG_HOMES/acme; node $REPO/dist/cli.js add-repo $T/code/My_Shop.js -y); ls $MSG_HOMES/acme` — prints `error: <$T>/code/My_Shop.js commits as no email, the home acme commits as ada@work.example — register it in a home with that email, or set user.email in the repository`, and lists no file but `home.yml`.
- [x] Run `git -C $T/code/My_Shop.js config user.email ada@me.example; (cd $MSG_HOMES/acme; node $REPO/dist/cli.js add-repo $T/code/My_Shop.js -y); ls $MSG_HOMES/acme` — prints the same line with `commits as ada@me.example`, and lists no file but `home.yml`.
- [x] Run `git -C $T/code/My_Shop.js config user.email ada@work.example; touch $MSG_HOMES/acme/draft.md; git -C $MSG_HOMES/acme add draft.md; (cd $MSG_HOMES/acme; node $REPO/dist/cli.js add-repo $T/code/My_Shop.js/src -y)` — exits 0 and prints `repository <$T>/code/My_Shop.js`, `shape api (inferred)`, `areas Back-end, API stack, Naming`, `sign api: express in package.json`, `rule docs empty`, `created project <$MSG_HOMES>/acme/my-shop-js`, the `created` lines, `recorded <$T>/code/My_Shop.js in .msg-local.json`, `committed chore: add project my-shop-js` and `next: cd <$T>/code/My_Shop.js && msg where`.
- [x] Run `(cd $T/code/My_Shop.js; node $REPO/dist/cli.js where; git status --porcelain)` — prints `<$MSG_HOMES>/acme/my-shop-js` and nothing else.
- [x] Run `git -C $MSG_HOMES/acme show --stat --format='%s %ae %ce'; git -C $MSG_HOMES/acme status --porcelain` — the commit is `chore: add project my-shop-js ada@work.example ada@work.example` and holds only files under `my-shop-js/`; the status prints only `A  draft.md`.
- [x] Run `(cd $MSG_HOMES/acme; node $REPO/dist/cli.js add-repo $T/code/My_Shop.js --name again -y)` — exits 1 with `error: <$T>/code/My_Shop.js is already registered as acme/my-shop-js — run msg where in it to see its folder`.
- [x] Run `(cd $MSG_HOMES/acme; node $REPO/dist/cli.js add-repo)` — exits 2 with `error: add-repo needs a path — msg add-repo <path>`.
- [x] Run `node $REPO/dist/cli.js --help` — the usage has a `msg add-repo <path>` line and `--name <name>` under `Options for add-repo`.

## 04 — Ask whether a repository is new or existing

These steps use the home `acme` that the first step of 03 creates.

- [x] Run `git init -q $T/code/fresh && git -C $T/code/fresh config user.email ada@work.example; (cd $MSG_HOMES/acme; node $REPO/dist/cli.js add-repo $T/code/fresh -y)` — exits 0 and prints `shape docs-only`, `areas Design, Naming` and `rule docs empty`, with no `(inferred)`, `sign` or `signs` line.
- [x] Run `git init -q $T/code/blank && git -C $T/code/blank config user.email ada@work.example; (cd $MSG_HOMES/acme; node $REPO/dist/cli.js add-repo $T/code/blank --new --shape api --no-auth --seed -y)` — exits 0 and prints `shape api`, `areas Back-end, API stack, Naming` and `rule docs seeded with the defaults`.
- [x] Run `for f in architecture-api stack-api naming; do cmp $REPO/templates/docs/$f.md $MSG_HOMES/acme/blank/docs/$f.md; echo $?; done` — prints only `0` lines.
- [x] Run `git init -q $T/code/no && git -C $T/code/no config user.email ada@work.example; (cd $MSG_HOMES/acme; node $REPO/dist/cli.js add-repo $T/code/no --existing --shape api -y)` — exits 2 with `error: --shape, --auth and --seed describe a new project — pass --new, or leave them out`, and `$MSG_HOMES/acme` gains no `no` folder.
- [x] Run the same command with `--new --existing`, `--auth --no-auth`, `--seed --no-seed`, `--shape cli` and `--new --shape docs-only --auth` in place of `--existing --shape api` — each exits 2, with `error: --new and --existing contradict each other`, the same line for the other two pairs, `error: unknown shape 'cli'. Known: api, web, both, docs-only` and `error: --auth and --no-auth mean nothing for the shape docs-only`.
- [x] Run `node $REPO/dist/cli.js --help` — `Options for add-repo` lists `--new, --existing`, `--shape <api|web|both|docs-only>`, `--auth, --no-auth` and `--seed, --no-seed`.

## 05 — Describe projects in the README

These steps use the home `acme` and the project `my-shop-js` that the first step of 03 and its add-repo step create.

- [x] Run `grep -n 'msg add-repo <path> \[--name <name>\]' $REPO/README.md` — prints the `msg add-repo <path>` line of the Commands block, with its options, and exits 0.
- [x] Run `grep -n '^## Homes$\|^## Projects$\|^## The workflow$' $REPO/README.md` — prints the Homes, Projects and The workflow headings, in that order, and exits 0.
- [x] Run `git -C $MSG_HOMES/acme check-ignore .msg-local.json` — prints `.msg-local.json` and exits 0.
- [x] Run `(cd $MSG_HOMES/acme/my-shop-js; node $REPO/dist/cli.js where)` — prints `<$MSG_HOMES>/acme/my-shop-js` and exits 0.
- [x] Run `git -C $T/code/My_Shop.js worktree add -q $T/code/My_Shop-fix; (cd $T/code/My_Shop-fix; node $REPO/dist/cli.js where)` — prints `<$MSG_HOMES>/acme/my-shop-js` and exits 0.

## Teardown

- [x] Run `rm -rf "$T"` — `ls "$T"` then finds no such folder.
