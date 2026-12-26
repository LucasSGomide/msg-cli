# Test script — 16 Run autopilot across the code repository and the home

Run every step in one `bash` shell, in order.

## Setup

- [x] From the root of this repository, run `export T=$(mktemp -d) REPO=$PWD CLI=$PWD/dist/cli.js; export HOME=$T/user MSG_HOMES=$T/homes GIT_CONFIG_GLOBAL=$T/gitconfig GIT_CONFIG_NOSYSTEM=1 NPM_CONFIG_UPDATE_NOTIFIER=false NPM_CONFIG_OFFLINE=true; mkdir -p "$HOME" "$T/shop"`. It exits 0.
- [x] Run `npm run build`. It exits 0 and writes `dist/cli.js`.
- [x] Run `git -C "$T/shop" init -q -b main; git -C "$T/shop" config user.name Ada; git -C "$T/shop" config user.email ada@work.example; git -C "$T/shop" commit -q --allow-empty -m first`. It exits 0.
- [x] Run `node "$CLI" init work --git-name Ada --git-email ada@work.example -y`. It exits 0 and prints `created home` with the path of `$MSG_HOMES/work`.
- [x] Run `(cd "$MSG_HOMES/work" && node "$CLI" add-repo "$T/shop" -y)`. It exits 0 and prints `created project` with the path of `$MSG_HOMES/work/shop`.

## 01 — Autopilot finds the project and commits the planning in the home

- [x] Run `cd "$REPO"; npm test -- test/unit/skills.test.ts`. It exits 0 and every test passes.
- [x] Run `grep -nE 'make roadmap-|npx @lucas-gomide/msg-cli' plugin/skills/autopilot/SKILL.md`. It prints nothing and exits 1.
- [x] Run `cd "$T/shop"; P=$(node "$CLI" where); echo "$P"`. It prints the path of `$MSG_HOMES/work/shop`, the folder the run reads its brief from.
- [x] Run `mkdir "$T/plain"; git -C "$T/plain" init -q; (cd "$T/plain" && node "$CLI" where)`. It prints an `error:` line that says the repository is not registered in a home, and exits 1: the line the run repeats before it stops.
- [x] Do what the loop writes for an item, beside a brief and a change that is not the run's: `mkdir -p "$P/docs/prompts" "$P/docs/roadmap/01-first"; echo '# Goal: first' > "$P/docs/prompts/01-first.md"; echo mine > "$P/docs/other.md"; git -C "$P" add docs/other.md; printf '# 01 — First\n\n**Depends on:** — · **Status:** not-started · **Estimate:** 3\n' > "$P/docs/roadmap/01-first/README.md"; node "$CLI" sync && node "$CLI" sync --check`. It exits 0.
- [x] Commit the planning with the two commands the loop gives: `F="docs/roadmap/01-first/README.md docs/roadmap/README.md"; git -C "$P" add -- $F; git -C "$P" commit -q -m "docs: plan item 01" -- $F; git -C "$P" show --format='%s %ae' --name-only; git -C "$P" status --short`. It prints `docs: plan item 01 ada@work.example`, the two paths under `shop/docs/roadmap/`, then `docs/other.md` as still staged and `docs/prompts/01-first.md` as untracked.
- [x] Create the item's branch as the loop says: `git checkout -b feat/01-first; git branch --format='%(refname:short)'; git -C "$P" branch --format='%(refname:short)'`. The code repository lists `feat/01-first` beside `main`, and the home lists only the one branch it had.

## Teardown

- [x] Run `cd "$REPO"; rm -rf "$T"`. It exits 0 and the folder is gone.
