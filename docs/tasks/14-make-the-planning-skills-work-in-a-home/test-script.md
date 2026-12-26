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

## 02 — roadmap-task-breakdown and roadmap-task-review work in a home

- [x] Run `cd "$REPO"; npm test -- test/unit/skills.test.ts`. It exits 0 and every test passes.
- [x] Run `grep -c 'msg where' plugin/skills/roadmap-task-breakdown/SKILL.md plugin/skills/roadmap-task-review/SKILL.md`. Each file is listed with a count above 0.
- [x] Run `grep -nE 'acceptance-criteria-gate|retire-breakdown|single-file|migrate-roadmap|msg init' plugin/skills/roadmap-task-breakdown/SKILL.md plugin/skills/roadmap-task-review/SKILL.md`. It prints nothing and exits 1.
- [x] Do what `roadmap-task-breakdown` writes: `cd "$T/shop"; mkdir "$P/docs/tasks/01-first"; printf '# 01 — First\n\n| #   | Task | Scope | Depends on | Criteria | Status |\n| --- | ---- | ----- | ---------- | -------- | ------ |\n' > "$P/docs/tasks/01-first/README.md"; printf '# 01 — Slice\n\n**Roadmap:** [01](../../roadmap/01-first/README.md) · **Scope:** back-end · **Depends on:** —\n\n## Acceptance criteria\n\n- [ ] `(unit)` one\n- [ ] `(unit)` two\n' > "$P/docs/tasks/01-first/01-slice.md"; node "$CLI" sync && node "$CLI" sync --check`. It exits 0.
- [x] Commit with the two commands the skills give: `F="docs/tasks/01-first/01-slice.md docs/tasks/01-first/README.md docs/tasks/README.md docs/roadmap/README.md"; git -C "$P" add -- $F; git -C "$P" commit -q -m "docs: break down item 01" -- $F; git -C "$P" show --format='%s %ae' --name-only; git -C "$P" status --short` (in `bash`, which splits `$F` into paths). It prints `docs: break down item 01 ada@work.example`, paths under `shop/docs/tasks/`, then `docs/other.md` as still staged and not committed.
- [x] Leave the task half accepted and ask for it: `sed -i 's/- \[ \] `(unit)` one/- [x] `(unit)` one/' "$P/docs/tasks/01-first/01-slice.md"; node "$CLI" status`. It exits 0 and prints `docs/tasks/01-first/01-slice.md  1/2`.

## 03 — roadmap-sync and docs-adapt work in a home

- [x] Run `cd "$REPO"; npm test -- test/unit/skills.test.ts`. It exits 0 and every test passes.
- [x] Run `grep -c 'msg where' plugin/skills/roadmap-sync/SKILL.md plugin/skills/docs-adapt/SKILL.md`. Each file is listed with a count above 0.
- [x] Run `grep -nE 'msg init|add-area|msg uninstall|make roadmap|vendored|retire-breakdown|acceptance-criteria-gate' plugin/skills/roadmap-sync/SKILL.md plugin/skills/docs-adapt/SKILL.md`. It prints nothing and exits 1.
- [x] Make a finished item with its breakdown, and commit it: `cd "$T/shop"; mkdir "$P/docs/roadmap/02-second" "$P/docs/tasks/02-second"; printf '# 02 — Second\n\n**Depends on:** — · **Status:** not-started · **Estimate:** 1\n' > "$P/docs/roadmap/02-second/README.md"; printf '# 02 — Second\n\n| #   | Task | Scope | Depends on | Criteria | Status |\n| --- | ---- | ----- | ---------- | -------- | ------ |\n' > "$P/docs/tasks/02-second/README.md"; printf '# 01 — Slice\n\n**Depends on:** —\n\n## Acceptance criteria\n\n- [x] `(unit)` one\n' > "$P/docs/tasks/02-second/01-slice.md"; node "$CLI" sync; F="docs/roadmap/02-second/README.md docs/roadmap/README.md docs/tasks/02-second docs/tasks/README.md"; git -C "$P" add -- $F; git -C "$P" commit -q -m "docs: item 02" -- $F`. It exits 0.
- [x] Write the marker by hand, as after a merge, and sync: `sed -i 's/\*\*Estimate:\*\* 1/**Estimate:** 1 · **Merged:** 2026-12-26/' "$P/docs/roadmap/02-second/README.md"; node "$CLI" sync`. It prints a `retire` line for `docs/tasks/02-second/`.
- [x] Retire it as `roadmap-sync` says: `printf '\n## As built\n\n- Nothing learned.\n' >> "$P/docs/roadmap/02-second/README.md"; rm -rf "$P/docs/tasks/02-second"; node "$CLI" sync && node "$CLI" sync --check`. It exits 0.
- [x] Commit with the two commands the skill gives: `git -C "$P" add -- $F; git -C "$P" commit -q -m "docs: retire breakdown 02" -- $F; git -C "$P" show --format='%s %ae' --name-status; git -C "$P" status --short`. It prints `docs: retire breakdown 02 ada@work.example`, the two files under `shop/docs/tasks/02-second/` as deleted, and `docs/other.md` is still staged and not committed.

## 04 — api-contracts, sequence-diagrams and wireframes work in a home

- [x] Run `cd "$REPO"; npm test -- test/unit/skills.test.ts`. It exits 0 and every test passes.
- [x] Run `grep -c 'msg where' plugin/skills/{api-contracts,sequence-diagrams,wireframes}/SKILL.md`. Each file is listed with a count above 0.
- [x] Run `grep -niE 'standalone|msg init|add-area|migrate-roadmap|msg uninstall|make roadmap|Makefile|roadmap-sync\.mjs|vendored|npx @lucas' plugin/skills/{api-contracts,sequence-diagrams,wireframes}/SKILL.md`. It prints nothing and exits 1.
- [x] Run the two searches `api-contracts` gives: `cd "$T/shop"; P=$(node "$CLI" where); echo '{"openapi":"3.1.0"}' > openapi.json; mkdir -p "$P/docs/roadmap/03-third"; echo '{}' > "$P/docs/roadmap/03-third/openapi.json"; find . \( -name node_modules -o -name vendor -o -name dist \) -prune -o -iregex '.*\(openapi\|swagger\).*\.\(json\|ya?ml\)' -print; find "$P/docs/roadmap" -name openapi.json`. It prints `./openapi.json`, the description served by the code repository, then the path of `03-third/openapi.json` under `$MSG_HOMES/work/shop`.
- [x] Do what the three skills write and commit each artifact by its path: `printf '# 03 — Third\n\n**Depends on:** — · **Status:** not-started · **Estimate:** 1\n' > "$P/docs/roadmap/03-third/README.md"; printf '# Sequence diagrams\n' > "$P/docs/roadmap/03-third/sequence-diagrams.md"; mkdir "$P/docs/roadmap/03-third/wireframes"; printf '# List\n' > "$P/docs/roadmap/03-third/wireframes/list.md"; echo mine > "$P/docs/mine.md"; git -C "$P" add docs/mine.md; for f in openapi.json sequence-diagrams.md wireframes; do git -C "$P" add -- docs/roadmap/03-third/$f && git -C "$P" commit -q -m "docs: $f for item 03" -- docs/roadmap/03-third/$f; git -C "$P" show --format='%s %ae' --name-only; done; git -C "$P" status --short`. Each of the three commits prints `ada@work.example` and only its own file under `shop/docs/roadmap/03-third/`, and `docs/mine.md` is still staged and not committed.

## 05 — The prompt skills and commit say where they write

- [x] Run `cd "$REPO"; npm test -- test/unit/skills.test.ts`. It exits 0 and every test passes.
- [x] Run `grep -c 'msg where' plugin/skills/{write-prompt,write-prompt-slides}/SKILL.md`. Each file is listed with a count above 0.
- [x] Run `grep -nE 'npx @lucas-gomide/msg-cli|make roadmap-sync|make roadmap-check|msg init|add-area|migrate-roadmap|msg uninstall|Makefile|scripts/roadmap-sync\.mjs|vendored' plugin/skills/{write-prompt,write-prompt-slides,brainstorm,grill-me,commit}/SKILL.md`. It prints nothing and exits 1.
- [x] Do what the two prompt skills write and commit it by its path, beside a change they did not make: `cd "$T/shop"; P=$(node "$CLI" where); echo mine > "$P/docs/held.md"; git -C "$P" add docs/held.md; mkdir -p "$P/docs/prompts"; printf '# Goal: say hello\n\n**Status:** not executed\n**Rating:** —\n' > "$P/docs/prompts/01-say-hello.md"; git -C "$P" add -- docs/prompts/01-say-hello.md; git -C "$P" commit -q -m "docs: prompt 01" -- docs/prompts/01-say-hello.md; git -C "$P" show --format='%s %ae' --name-only; git -C "$P" status --short; git -C "$T/shop" status --short`. It prints `docs: prompt 01 ada@work.example`, `shop/docs/prompts/01-say-hello.md`, then `docs/held.md` as still staged, and nothing for the code repository.

## Teardown

- [x] Run `cd /; rm -rf "$T"`. It exits 0 and the folder is gone.
