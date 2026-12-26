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

## Teardown

- [x] Run `cd "$REPO"; rm -rf "$T"`. It exits 0 and the folder is gone.
