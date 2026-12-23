# Test script — 02 Update the files msg installed

Run every command from the root of a clone of msg-cli that has its full git history.

## Setup

- [x] Run `npm ci`. It exits 0.

## Teardown

- [x] Run `git status --short src/core/releasedVersions.json` after the steps below. It shows the same as before them, so no step left the record changed.

## 01 — Record of released versions

- [x] Run `npx vitest run test/unit/released.test.ts`. It exits 0 and every test passes.
- [x] Copy `src/core/releasedVersions.json` to a temporary file, then run `npm run record-versions`. It exits 0, and `cmp` of the record with the copy prints nothing.
- [x] Delete the last hash listed for `scripts/roadmap-sync.mjs` in the record, then run `npx vitest run test/unit/released.test.ts`. It fails with `scripts/roadmap-sync.mjs is not recorded: run npm run record-versions`.
- [x] Run `npm run record-versions` again. It exits 0, and `cmp` of the record with the copy prints nothing.
