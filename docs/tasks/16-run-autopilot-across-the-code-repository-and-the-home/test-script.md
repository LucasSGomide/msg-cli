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

## 02 — Autopilot builds a task across the two repositories

- [x] Run `cd "$REPO"; npm test -- test/unit/skills.test.ts`. It exits 0 and every test passes.
- [x] Run `grep -n 'acceptance hook' plugin/skills/autopilot/SKILL.md`. It prints nothing and exits 1.
- [x] Do what an implementer leaves behind, code in one repository and ticked boxes in the other: `cd "$T/shop"; mkdir -p "$P/docs/tasks/01-first"; echo 'export const a = 1;' > a.js; printf '# 01 — A\n\n**Roadmap:** [01](../../roadmap/01-first/README.md) · **Scope:** back-end · **Depends on:** —\n\n## Acceptance criteria\n\n- [x] it works\n' > "$P/docs/tasks/01-first/01-a.md"; printf '# Test script\n\n## 01 — A\n\n- [x] it runs\n' > "$P/docs/tasks/01-first/test-script.md"; node "$CLI" sync && node "$CLI" sync --check`. It exits 0.
- [x] Make the first commit of the task, in the code repository: `git add -- a.js; git commit -q -m "feat: add a" -- a.js; H=$(git rev-parse --short HEAD); git show --format=%s --name-only; git status --short`. It prints `feat: add a` and `a.js`, and no other line.
- [x] Look for a task with no record in the home, as a resumed run does: `git -C "$P" log --oneline --grep="$H"; git -C "$P" status --short -- docs/tasks`. No commit is printed, and `docs/tasks/01-first/` is listed as untracked.
- [x] Make the second commit, in the home: `F="docs/tasks docs/roadmap"; git -C "$P" add -- $F; git -C "$P" commit -q -m "docs: record task 01/01, code commit $H" -- $F; git -C "$P" log --format=%s --grep="$H"; git -C "$P" show --format= --name-only; git -C "$P" status --short`. It prints the message with the short hash, paths under `shop/docs/tasks/` and `shop/docs/roadmap/` only, then `docs/other.md` as still staged and `docs/prompts/01-first.md` as untracked.
- [x] End the run as `fast-forward` says: `F=docs/prompts/01-first.md; printf '\n**Status:** executed on 2026-12-26\n\n## Run log\n\nRun ended 2026-12-26: fast-forward\n' >> "$P/$F"; git -C "$P" add -- $F; git -C "$P" commit -q -m "docs: record the run" -- $F; git -C "$P" show --format=%s --name-only; git checkout -q main && git merge -q --ff-only feat/01-first; git log -1 --format=%s`. It prints `docs: record the run` with the brief as its one path, then `feat: add a` as the last commit of `main`.

## 03 — The agents and the brief template name the two trees

- [x] Run `cd "$REPO"; npm test -- test/unit/roles.test.ts`. It exits 0 and every test passes.
- [x] Run `grep -L 'project folder' plugin/agents/{implementer,verifier,breakdown-reviewer,cleaner}.md; grep -L 'no commit' plugin/agents/*.md; grep -L 'run folder' plugin/agents/review-agent.md`. It prints no file name.
- [x] Run `grep -c 'msg:autopilot docs/prompts/NN-slug.md' plugin/skills/autopilot/brief-template.md; grep -A1 'checked in the code repository' plugin/skills/autopilot/brief-template.md`. It prints `1`, then the first two lines of the hint, which name the code repository and the project folder.

## 04 — The README describes a run across the two repositories

- [x] Run `cd "$REPO"; npm test -- test/unit/docs.test.ts`. It exits 0 and every test passes.
- [x] Run `grep -nE 'acceptance hook|one working tree' README.md`. It prints nothing and exits 1.
- [x] Run `sed -n '/^## Unattended runs/,/^## Code review/p' README.md | grep -E 'project folder|Nothing is pushed|commit in the home that fails|both repositories|in the home\.'`. It prints the lines that say where the brief and its path are, that nothing is pushed, that "Resuming" reads both repositories and stops on a failed commit in the home, and that both endings commit the brief there.

## Teardown

- [x] Run `cd "$REPO"; rm -rf "$T"`. It exits 0 and the folder is gone.
