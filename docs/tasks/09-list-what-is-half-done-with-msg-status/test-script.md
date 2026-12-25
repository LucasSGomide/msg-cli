# 09 — Test script

Every step runs in one shell, started at the repository root.

## Setup

- [x] Run `export REPO=$PWD T=$(mktemp -d); export HOME=$T/user MSG_HOMES=$T/homes GIT_CONFIG_GLOBAL=$T/gitconfig GIT_CONFIG_NOSYSTEM=1; mkdir -p "$HOME"; echo "$MSG_HOMES"` — prints `homes` inside a new temporary folder.
- [x] Run `npm run build` — exits 0.
- [x] Run `cd "$T"` — every later command starts outside the repository.

## 01 — List what is half done in the current project

- [x] Make a home with a registered repository: `node $REPO/dist/cli.js init acme --git-name Ada --git-email ada@work.example -y && git init -q $T/code/shop && git -C $T/code/shop config user.name Ada && git -C $T/code/shop config user.email ada@work.example && git -C $T/code/shop commit -q --allow-empty -m first && (cd $MSG_HOMES/acme; node $REPO/dist/cli.js add-repo $T/code/shop -y); export P=$MSG_HOMES/acme/shop` — ends with `next: cd <$T>/code/shop && msg where`.
- [x] Run `(cd $T/code/shop; node $REPO/dist/cli.js status)` — prints `nothing half done in shop` and exits 0.
- [x] Add an item with a half-done task, a task not started and a script with two open steps: `mkdir -p $P/docs/roadmap/01-first $P/docs/tasks/01-first && printf '# 01 — First\n\n**Depends on:** — · **Estimate:** 3 · **Status:** not-started\n' > $P/docs/roadmap/01-first/README.md && printf '# 01 — Half\n\n**Scope:** back-end\n\n- [ ] above the heading\n\n## Acceptance criteria\n\n- [x] a\n- [x] b\n- [x] c\n- [ ] d\n- [ ] e\n' > $P/docs/tasks/01-first/01-half.md && printf '# 02 — Untouched\n\n**Scope:** back-end\n\n## Acceptance criteria\n\n- [ ] a\n' > $P/docs/tasks/01-first/02-untouched.md && printf '## Setup\n\n- [x] a\n- [ ] b\n- [ ] c\n' > $P/docs/tasks/01-first/test-script.md` — exits 0.
- [x] Run `(cd $T/code/shop; node $REPO/dist/cli.js status)` — prints `docs/tasks/01-first/01-half.md  3/5`, then `docs/tasks/01-first/test-script.md  2 open`, and exits 0.
- [x] Run `(cd $T/code/shop; node $REPO/dist/cli.js status) > $T/report; git -C $T/code/shop worktree add -q $T/code/shop-fix; (cd $T/code/shop-fix; node $REPO/dist/cli.js status) | diff $T/report -` — prints nothing and exits 0.
- [x] Run `(cd $P/docs; node $REPO/dist/cli.js status) | diff $T/report -` — prints nothing and exits 0.
- [x] Run `node $REPO/dist/cli.js status --root $T/code/shop | diff $T/report -` — prints nothing and exits 0.
- [x] Run `sed -i 's/Status:\*\* not-started/Status:** paused/' $P/docs/roadmap/01-first/README.md; (cd $T/code/shop; node $REPO/dist/cli.js status)` — prints `cannot read the docs — 01-first: status 'paused' not one of not-started, in-progress, parked, done` and exits 0.
- [x] Run `git init -q $T/code/other; (cd $T/code/other; node $REPO/dist/cli.js status)` — exits 1 with `error: <$T>/code/other is not registered in a home — cd into a home and run msg add-repo <$T>/code/other`.
- [x] Run `node $REPO/dist/cli.js --help` — the usage has a `msg status [--root <dir>]` line that says it lists what is half done.

## 02 — List what is half done in every project with --all

- [x] Run `node $REPO/dist/cli.js status --all` — prints `acme/shop`, then `  cannot read the docs — 01-first: status 'paused' not one of not-started, in-progress, parked, done`, and exits 0.
- [x] Run `sed -i 's/Status:\*\* paused/Status:** not-started/' $P/docs/roadmap/01-first/README.md; node $REPO/dist/cli.js status --all` — prints `acme/shop`, then `  docs/tasks/01-first/01-half.md  3/5`, then `  docs/tasks/01-first/test-script.md  2 open`, and exits 0.
- [x] Add a second home with a project: `node $REPO/dist/cli.js init play --git-name Ada --git-email ada@work.example -y && git init -q $T/code/blog && git -C $T/code/blog config user.name Ada && git -C $T/code/blog config user.email ada@work.example && git -C $T/code/blog commit -q --allow-empty -m first && (cd $MSG_HOMES/play; node $REPO/dist/cli.js add-repo $T/code/blog -y)` — ends with `next: cd <$T>/code/blog && msg where`.
- [x] Run `node $REPO/dist/cli.js status --all | tee $T/all` — prints the three lines for `acme/shop`, then `play/blog`, then `  nothing half done`.
- [x] Run `rm -rf $T/code/shop $T/code/shop-fix; node $REPO/dist/cli.js status --all --root $T/gone | diff $T/all -` — prints nothing and exits 0.
- [x] Run `MSG_HOMES=$T/none node $REPO/dist/cli.js status --all` — prints `no project in <$T>/none — register a repository with msg add-repo <path>` and exits 0.
- [x] Run `node $REPO/dist/cli.js --help` — the usage has a `msg status [--all] [--root <dir>]` line, and says that `--all` covers every project of every home.

## 03 — Describe msg status in the README

- [x] Run `sed -n '/^```sh/,/^```$/p' "$REPO/README.md" | grep -F 'msg status [--all] [--root <dir>]'` — prints `msg status [--all] [--root <dir>]` and exits 0.
- [x] Run `sed -n '/^## Projects/,/^## The workflow/p' "$REPO/README.md" | grep -F 'lists what is half done in the current'` — prints the line that begins the paragraph on `msg status` under Projects, and exits 0.
- [x] Run `sed -n '/^## Projects/,/^## The workflow/p' "$REPO/README.md" | grep -F 'home/project'` — prints the line that says `--all` puts each project under a `home/project` heading, and exits 0.

## Teardown

- [x] Run `cd "$REPO"; rm -rf "$T"` — `ls "$T"` then finds no such folder.
