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
