# Test script — 03 update the msg sections in shared files

Run every command from the root of this repository unless a step says otherwise.

## Setup

- [x] `npm install` — exits 0
- [x] `COPY=$(mktemp -d) && cp -r src test templates package.json tsconfig.json vitest.config.ts .prettierrc.json "$COPY"/ && ln -s "$PWD/node_modules" "$COPY/node_modules"` — exits 0; the steps that edit a template do it in this copy

## Teardown

- [x] `rm -rf "$COPY"` — exits 0

## 01 — Record the released sections

- [x] `npx vitest run test/unit/released.test.ts` — exits 0 and every test passes
- [x] `cksum src/core/releasedVersions.json`, then `npm run record-versions`, then `cksum` again — the command exits 0 and both checksums are the same
- [x] `npm run format:check` — exits 0
- [x] in `$COPY`, run `sed -i 's/fail on a stale table/fail on an old table/' templates/project/Makefile.block && npx vitest run test/unit/released.test.ts` — exits 1, and a failure says `Makefile is not recorded: run npm run record-versions`

## 02 — Replace the sections

- [x] `npx vitest run test/unit/blocks.test.ts test/integration/update.test.ts` — exits 0 and every test passes
- [x] `npm run build && PROJECT=$(mktemp -d) && node dist/cli.js init --root "$PROJECT" --shape docs-only --no-seed -y` — exits 0
- [x] ``sed 's/{{areas}}/- **Naming** — `docs\/naming.md`\n\nMy own rule./' test/fixtures/released/claude-block.md > "$PROJECT/CLAUDE.md" && rm "$PROJECT/Makefile"`` — exits 0; the project now has an old section with a rule of its owner, and no `Makefile`
- [x] `node dist/cli.js update --root "$PROJECT" --dry-run` — exits 0 and prints `updated CLAUDE.md`, `kept    Makefile — no msg section here — run msg init to add it` and `dry run — nothing was written`; `grep -c 'Unattended runs' "$PROJECT/CLAUDE.md"` prints 0
- [x] `node dist/cli.js update --root "$PROJECT"` — exits 0 and prints the same lines without the dry run one; `grep 'My own rule.\|Unattended runs' "$PROJECT/CLAUDE.md"` prints both lines, and `"$PROJECT/Makefile"` does not exist
- [x] `node dist/cli.js update --root "$PROJECT"` again — exits 0 and ends with `nothing to do — the project is already up to date`
- [x] `sed -i 's/Numbers are permanent/Numbers are lasting/' "$PROJECT/CLAUDE.md" && node dist/cli.js update --root "$PROJECT"` — exits 0 and prints `kept    CLAUDE.md — you changed the msg section`; `grep 'Numbers are lasting' "$PROJECT/CLAUDE.md"` still finds the line
- [x] `rm -rf "$PROJECT"` — exits 0

## 03 — Describe msg update in the README

- [x] `grep -n '^msg update \[--dry-run\] \[--root \.\]$' README.md` — exits 0 and prints the line, between `msg add-area` and `msg uninstall` in the command block
- [x] `grep -n 'msg update' README.md` — exits 0 and prints the command line, the paragraph under "Commands", the branch guard sentence and the sentence after "Re-running `init`"
- [x] `grep -n 'delete `branch-guard-pre.sh`' README.md` — exits 1 and prints nothing
- [x] `npm run format:check` — exits 0
