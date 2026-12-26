# Test script — item 14

Run every step in one shell, in order.

## Setup

- [x] From the root of this repository, run `npm run build`. It exits 0 and writes `dist/cli.js`.
- [x] Run `export T=$(mktemp -d) REPO=$PWD CLI=$PWD/dist/cli.js; export HOME=$T/user MSG_HOMES=$T/homes GIT_CONFIG_GLOBAL=$T/gitconfig GIT_CONFIG_NOSYSTEM=1 NPM_CONFIG_UPDATE_NOTIFIER=false NPM_CONFIG_OFFLINE=true; mkdir -p "$HOME" "$T/shop"`. It exits 0.
- [x] Run `git -C "$T/shop" init -q; git -C "$T/shop" config user.name Ada; git -C "$T/shop" config user.email ada@work.example; git -C "$T/shop" commit -q --allow-empty -m first`. It exits 0.
- [x] Run `node "$CLI" init work --git-name Ada --git-email ada@work.example -y`. It exits 0 and prints `created home` with the path of `$MSG_HOMES/work`.
- [x] Run `(cd "$MSG_HOMES/work" && node "$CLI" add-repo "$T/shop" -y)`. It exits 0 and prints `created project` with the path of `$MSG_HOMES/work/shop`.

## 01 — pre-roadmap and roadmap-plan-item work in a home

- [x] Run `cd "$REPO"; npm test -- test/unit/skills.test.ts`. It exits 0 and every test passes.
- [x] Run `grep -c 'msg where' plugin/skills/pre-roadmap/SKILL.md plugin/skills/roadmap-plan-item/SKILL.md`. Each file is listed with a count above 0.
- [x] Run `cd "$T/shop"; P=$(node "$CLI" where); echo "$P"`. It prints the path of `$MSG_HOMES/work/shop`, the folder both skills read and write in.
- [x] Run `mkdir "$T/plain"; git -C "$T/plain" init -q; (cd "$T/plain" && node "$CLI" where)`. It prints an `error:` line that says the repository is not registered in a home, and exits 1: the line both skills repeat before they stop.
- [x] Do what `roadmap-plan-item` writes, beside a change it did not make: `mkdir "$P/docs/roadmap/01-first"; printf '# 01 — First\n\n**Depends on:** — · **Status:** not-started · **Estimate:** 3\n' > "$P/docs/roadmap/01-first/README.md"; echo mine > "$P/docs/other.md"; git -C "$P" add docs/other.md; node "$CLI" sync && node "$CLI" sync --check`. It exits 0, and `grep First "$P/docs/roadmap/README.md"` prints a table row.
- [x] Commit with the two commands the skills give: `git -C "$P" add -- docs/roadmap/01-first/README.md docs/roadmap/README.md; git -C "$P" commit -q -m "docs: plan item 01" -- docs/roadmap/01-first/README.md docs/roadmap/README.md; git -C "$P" show --format='%s %ae' --name-only; git -C "$P" status --short`. It prints `docs: plan item 01 ada@work.example`, the two paths under `shop/docs/roadmap/`, then `docs/other.md` as still staged and not committed.

## Teardown

- [x] Run `cd /; rm -rf "$T"`. It exits 0 and the folder is gone.
