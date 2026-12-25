# 05 — Test script

## Setup

- [x] From the repository root, with `node_modules` installed, run `T=$(mktemp -d) && mkdir $T/home $T/homes && touch $T/gitconfig && export HOME=$T/home MSG_HOMES=$T/homes GIT_CONFIG_GLOBAL=$T/gitconfig`: it exits 0.
- [x] Run `npm run build`: it exits 0.

## Teardown

- [x] Run `rm -rf $T`, then close the shell: the temporary folder is gone.

## 01 — Template tests read the templates directly

- [x] Run `npx vitest run test/unit/skills.test.ts test/unit/roles.test.ts test/unit/docs.test.ts test/unit/review-script.test.ts`: it exits 0 and every test passes.
- [x] Run `npx vitest run test/integration/pack.test.ts test/integration/address-review.test.ts test/integration/stack-review.test.ts`: it exits 0 and every test passes.
- [x] Run `grep -nE "src/core/(harness|roles|description|scaffold)" test/unit/{skills,roles,docs,review-script}.test.ts test/integration/{pack,address-review,stack-review}.test.ts`: it prints nothing and exits 1.
