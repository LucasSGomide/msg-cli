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

## 02 — Check without the role agents and the installer advice

- [x] Run `mkdir -p $T/p/docs $T/empty && touch $T/p/docs/naming.md && printf 'harnesses: [claude, codex]\nareas:\n  Naming: docs/naming.md\n' > $T/p/project.yml`: it exits 0.
- [x] Run `node dist/cli.js check --root $T/p`, on that project with no role agent files: it exits 0, prints `project.yml is consistent` and `autopilot.claude.` and `autopilot.codex.` lines, and prints no line starting with `  agents.`.
- [x] Run `node dist/cli.js check --root $T/empty`: it exits 1, prints nothing on stdout, and stderr is `error: no project.yml in <T>/empty — run msg check from a folder that holds one, or pass --root <dir>`, with the temporary folder's path for `<T>`.
- [x] Run `rm $T/p/docs/naming.md && node dist/cli.js check --root $T/p`: it exits 1 and prints `areas.Naming -> docs/naming.md  MISSING`.
