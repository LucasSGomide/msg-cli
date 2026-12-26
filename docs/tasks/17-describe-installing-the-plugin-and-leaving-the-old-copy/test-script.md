# Test script — 17 Describe installing the plugin and leaving the old copy

Run every step in one `bash` shell, in order.

## Setup

- [x] From the root of this repository, run `export T=$(mktemp -d) REPO=$PWD; export HOME=$T/user MSG_HOMES=$T/homes GIT_CONFIG_GLOBAL=$T/gitconfig GIT_CONFIG_NOSYSTEM=1 NPM_CONFIG_UPDATE_NOTIFIER=false NPM_CONFIG_OFFLINE=true; mkdir -p "$HOME"`. It exits 0.

## 01 — The README says how to install the plugin

- [x] Run `cd "$REPO"; grep -nE '^## (Install|Let sessions write in the homes|Commands)$' README.md`. It prints the three headings in the order `Install`, `Let sessions write in the homes`, `Commands`.
- [x] Run `sed -n '/^## Install$/,/^## Let sessions/p' README.md | grep -E 'jq|npm install|make install-local'`. It prints the line that names `jq`, `git` and `node`, the lines `npm install` and `make install-local` of the commands, and the line about an update.
- [x] Run `sed -n '/^## Install$/,/^## Let sessions/p' README.md | grep -E '^claude plugin'`. It prints `claude plugin validate plugin/`, then `claude plugin marketplace add <path of this checkout>`, then `claude plugin install msg@msg-cli`. Do not run them here.
- [x] Run `sed -n '/^## Install$/,/^## Let sessions/p' README.md | grep -A1 'loads in place'`. It prints the two lines that say the plugin loads in place and that `git pull` and `make install-local` update it.
- [x] Run `sed -n '/^## Let sessions/,/^## Commands$/p' README.md | grep -E 'settings\.json|additionalDirectories|MSG_HOMES'`. It prints the line with `~/.claude/settings.json`, the line `"additionalDirectories": ["~/msg"]` and the line about `MSG_HOMES`.

## 02 — The README says what a session gets and lists the skills and agents

- [x] Run `cd "$REPO"; grep -nE '^## (What a session gets|The session context|The workflow|The skills and agents|Unattended runs)$' README.md`. It prints `What a session gets`, `The session context`, `The workflow`, `The skills and agents` and `Unattended runs`, in that order.
- [x] Run `sed -n '/^## What a session gets$/,/^## The session context$/p' README.md`. It names the context at the start of a session and of a sub-agent, the branch guard and the end-of-session notice, each as a link, and says that a repository that is not registered only has the skills and agents listed.
- [x] Run `diff <(ls plugin/skills) <(sed -n 's/^| `\/msg:\([a-z-]*\)`.*/\1/p' README.md)`. It prints nothing and exits 0.
- [x] Run `diff <(ls plugin/agents | sed 's/\.md$//') <(sed -n '/^## The skills and agents$/,/^## Unattended runs$/s/^| `msg:\([a-z-]*\)`.*/\1/p' README.md)`. It prints nothing and exits 0.
- [x] Run `grep -nE -A1 'old names|come with the$' README.md`. It prints the sentence that the old names `/msg-<name>` and `msg-<name>` belong to the old copy, and the sentence that the four role agents come with the plugin.

## 03 — The README says how to move a repository off the old copy

- [x] Run `cd "$REPO"; grep -nE '^## (Moving a repository off the old copy|Development)$' README.md`. It prints `Moving a repository off the old copy`, then `Development`.
- [x] Run `npm run build && msg() { node "$REPO/dist/cli.js" "$@"; }; git config --global user.name t && git config --global user.email t@example.invalid`. It exits 0.
- [x] Run `git init -q "$T/old" && mkdir "$T/old/docs" && echo '# Naming' > "$T/old/docs/naming.md" && printf 'areas:\n  Naming: docs/naming.md\n\nautopilot:\n  ending: leave-branches\n' > "$T/old/project.yml"`. It exits 0: a repository with planning documents of its own.
- [x] Run `msg init mine -y && cd "$MSG_HOMES/mine" && msg add-repo "$T/old"` (steps 1 and 2 of the README). It prints `created project` with the folder `$MSG_HOMES/mine/old`.
- [x] Run `cp -a "$T/old/docs/." "$MSG_HOMES/mine/old/docs/" && cp "$T/old/project.yml" "$MSG_HOMES/mine/old/project.yml"` (steps 3 and 4; the old manifest of this repository holds only the two blocks, so the file is copied whole). It exits 0.
- [x] Run `cd "$MSG_HOMES/mine/old" && { msg sync --check || msg sync; } && git add . && git commit -m "docs: move the planning documents" -- .` (steps 5 and 6). It exits 0, and `git status --short` then prints nothing.
- [x] Run `cd "$REPO"; sed -n '/^## Moving a repository/,/^## Development$/p' README.md | grep -E '\.claude|scripts/|msg-roadmap|\.agents|project\.yml`$|never committed'`. It prints the lines of step 7 that name what to remove and the markers of the msg blocks, and the line about an old copy that was never committed.

## Teardown

- [x] Run `cd "$REPO"; rm -rf "$T"`. It exits 0 and the folder is gone.
