# Test script — 15 Read the project's rules from the home in a code review

Run every step in one `bash` shell, in order.

## Setup

- [x] From the root of this repository, run `export T=$(mktemp -d) REPO=$PWD; export HOME=$T/user MSG_HOMES=$T/homes GIT_CONFIG_GLOBAL=$T/gitconfig GIT_CONFIG_NOSYSTEM=1 NPM_CONFIG_UPDATE_NOTIFIER=false NPM_CONFIG_OFFLINE=true REVIEW=$REPO/plugin/skills/code-review/review.mjs; mkdir -p "$HOME" "$T/bin" "$T/shop" "$T/out"`. It exits 0.
- [x] Run `npm run build`. It exits 0 and writes `dist/cli.js`.
- [x] Put this build's `msg` first on the `PATH`: `printf '#!/bin/sh\nexec node "%s/dist/cli.js" "$@"\n' "$REPO" > "$T/bin/msg"; chmod +x "$T/bin/msg"; export PATH="$T/bin:$PATH"; command -v msg`. It prints the path of `$T/bin/msg`.
- [x] Run `git -C "$T/shop" init -q -b main; git -C "$T/shop" config user.name Ada; git -C "$T/shop" config user.email ada@work.example; echo one > "$T/shop/a.txt"; echo 'areas:' > "$T/shop/project.yml"; echo '# How to help' > "$T/shop/CONTRIBUTING.md"; echo '{"scripts":{"test":"echo from-package"}}' > "$T/shop/package.json"; git -C "$T/shop" add -A; git -C "$T/shop" commit -q -m first`. It exits 0.
- [x] Make the change to review: `git -C "$T/shop" switch -q -c feat/04-retry; mkdir "$T/shop/src"; echo two > "$T/shop/src/b.txt"; echo 'Be kind.' > "$T/shop/src/CLAUDE.md"; git -C "$T/shop" add -A; git -C "$T/shop" commit -q -m "feat: retry"`. It exits 0.

## 01 — Read the manifest and the planning files from the project folder

- [x] Run `cd "$REPO"; npm test -- test/integration/code-review.test.ts test/integration/stack-review.test.ts test/unit/review-script.test.ts`. It exits 0 and every test passes.
- [x] Prepare a review before the repository is registered: `cd "$T/shop"; node "$REVIEW" prepare feat/04-retry --target main --out "$T/out" > "$T/none.txt"; grep Checks "$T/none.txt"; grep CONTRIBUTING "$(awk '/^Run folder/{print $3; exit}' "$T/none.txt")/context.md"`. It prints `npm run test: exit 0` as the check, then `code/CONTRIBUTING.md` as `project conventions`.
- [x] Read the reason in the record: `grep noProject "$(awk '/^Record/{print $2; exit}' "$T/none.txt")/record.json"`. It says that the repository is not registered in a home.
- [x] Register the repository: `msg init work --git-name Ada --git-email ada@work.example -y; (cd "$MSG_HOMES/work" && msg add-repo "$T/shop" -y); P=$(msg where); echo "$P"`. The last line is the path of `$MSG_HOMES/work/shop`.
- [x] Write the project's files: `printf 'areas:\n  Naming: docs/naming.md\n  Keys: .env\n\nautopilot:\n  checks: ["echo from-home"]\n' > "$P/project.yml"; mkdir -p "$P/docs/tasks/04-retry" "$P/docs/roadmap/04-retry" "$P/docs/prompts"; echo '# Naming' > "$P/docs/naming.md"; echo KEY=1 > "$P/.env"; echo '# Limit' > "$P/docs/tasks/04-retry/01-limit.md"; echo '# Retry' > "$P/docs/roadmap/04-retry/README.md"; echo '- task · 04/01 · light · light · abc' > "$P/docs/prompts/09-run.md"`. It exits 0.
- [x] Prepare the review again: `node "$REVIEW" prepare feat/04-retry --target main --out "$T/out" > "$T/home.txt"; echo $?; grep Checks "$T/home.txt"`. It prints `0`, then `echo from-home: exit 0` as the check.
- [x] List what was copied: `R=$(awk '/^Run folder/{print $3; exit}' "$T/home.txt"); (cd "$R" && find rules -type f | sort); grep -E '^- .(code|rules)/[a-zA-Z]' "$R/context.md"`. It prints `rules/docs/naming.md`, `rules/docs/prompts/09-run.md`, `rules/docs/roadmap/04-retry/README.md` and `rules/docs/tasks/04-retry/01-limit.md`, and no `.env`; then the same four with their labels beside `code/src/CLAUDE.md` as `project instructions`.
- [x] Run `git -C "$T/shop" status --short`. It prints nothing.

## Teardown

- [x] Run `cd /; rm -rf "$T"`. It exits 0 and the folder is gone.
