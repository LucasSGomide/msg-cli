# 01 — Make CI pass: test script

Run every command from the repository root, in one shell.

## Setup

- [x] `source ~/.nvm/nvm.sh && nvm ls 20 && nvm ls 22` exits 0 and lists an installed version of each
- [x] `npm ci` exits 0

## 01 — Green CI in a fresh clone

- [x] `npx vitest run test/integration/hooks.test.ts & a=$!; npx vitest run test/integration/hooks.test.ts & b=$!; wait $a && wait $b && echo both-passed` prints `both-passed`
- [x] `npm run format:check` exits 0 and prints `All matched files use Prettier code style!`
- [x] `clone=$(mktemp -d) && git clone -q . "$clone" && git ls-files -mo --exclude-standard | xargs -r -I{} cp --parents {} "$clone"` exits 0, leaving in `$clone` a clone that holds the uncommitted changes too
- [x] `(cd "$clone" && source ~/.nvm/nvm.sh && nvm use 20 && npm ci && npm run format:check && npm run typecheck && npm run build && npm test && make roadmap-check && npm pack --dry-run); echo $?` ends with `0`
- [x] the same command with `nvm use 22` in place of `nvm use 20` ends with `0`

## Teardown

- [x] `rm -rf "$clone"` exits 0, and `ls "$clone"` then reports no such file or directory
