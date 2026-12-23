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

## 02 — Update a full install

Run these steps in one shell. They work on a temporary project, `$D`, and the last step removes it.

- [x] Run `npm run build`. It exits 0.
- [x] Run `npx vitest run test/integration/update.test.ts`. It exits 0 and every test passes.
- [x] Run `D=$(mktemp -d)`, then `node dist/cli.js init --root "$D" --harness claude,codex --shape docs-only --no-seed`. It exits 0.
- [x] Make the project old, then copy it. The commands exit 0:

  ```sh
  cp test/fixtures/released/branch-guard-pre.sh "$D/.claude/hooks/branch-guard-pre.sh"
  cp test/fixtures/released/roadmap-sync.mjs "$D/scripts/roadmap-sync.mjs"
  echo '# mine' >> "$D/.codex/hooks/branch-guard-post.sh"
  rm "$D/.claude/agents/msg-cleaner.md"
  echo '{ "model": "opus" }' > "$D/.claude/settings.json"
  cp -r "$D" "$D.before"
  ```

- [x] Run `node dist/cli.js update --root "$D" --dry-run`. It exits 0. It lists the engine, the Claude hook and `.claude/settings.json` as `updated`, `.claude/agents/msg-cleaner.md` as `created` and the Codex hook as `kept`, and ends with `dry run — nothing was written`. `diff -r "$D" "$D.before"` prints nothing.
- [x] Run `node dist/cli.js update --root "$D"`. It exits 0 and prints the same file lines.
- [x] Run `cmp "$D/scripts/roadmap-sync.mjs" templates/scripts/roadmap-sync.mjs`. It prints nothing. `test -x "$D/.claude/hooks/branch-guard-pre.sh"` exits 0, `tail -1 "$D/.codex/hooks/branch-guard-post.sh"` prints `# mine`, and `.claude/settings.json` holds both `"model": "opus"` and the hook entries.
- [x] Run `node dist/cli.js update --root "$D"` again. It exits 0, lists only the kept hook, and prints `nothing to do — the project is already up to date`.
- [x] Run `sed -i 's/^harnesses:.*/harnesses: [cursor]/' "$D/project.yml"`, then `node dist/cli.js update --root "$D"`. It exits 1 and prints `error: project.yml records unknown harnesses 'cursor'. Known: claude, codex`.
- [x] Run `rm -r "$D" "$D.before"`. It exits 0.

## 03 — Bring the manifest up to date

Run these steps in one shell. They work on a temporary project, `$D`, and the last step removes it. `<version>` is what `node dist/cli.js --version` prints.

- [x] Run `npm run build`. It exits 0.
- [x] Run `npx vitest run test/unit/core.test.ts test/integration/update.test.ts`. It exits 0 and every test passes.
- [x] Run `D=$(mktemp -d)`, then `node dist/cli.js init --root "$D" --harness claude,codex --shape docs-only --no-seed`. It exits 0.
- [x] Make the manifest old, then copy it. The commands exit 0:

  ```sh
  sed -i 's/^msg_version:.*/msg_version: 0.1.0  # mine/; /^requirementsFile:/d' "$D/project.yml"
  rm "$D/docs/requirements.md"
  cp "$D/project.yml" "$D.yml"
  ```

- [x] Run `node dist/cli.js update --root "$D" --dry-run`. It exits 0 and prints `updated project.yml`, `0.1.0 → <version>` and `dry run — nothing was written`. `cmp "$D/project.yml" "$D.yml"` prints nothing.
- [x] Run `node dist/cli.js update --root "$D"`. It exits 0 and its last line is `0.1.0 → <version>`. `diff "$D.yml" "$D/project.yml"` shows only the new version, with `# mine` still behind it, and the added `requirementsFile:` line. `test -e "$D/docs/requirements.md"` exits 1.
- [x] Run `node dist/cli.js update --root "$D"` again. It exits 0 and prints only `nothing to do — the project is already up to date`.
- [x] Run `sed -i '/^msg_version:/d' "$D/project.yml"`, then `node dist/cli.js update --root "$D" --dry-run`. Its version line is `unknown → <version>`.
- [x] Run `sed -i 's/^harnesses:/msg_version: 999.0.0\n&/' "$D/project.yml"`, then `cp "$D/project.yml" "$D.yml"`, then `node dist/cli.js update --root "$D"`. It exits 1 with an error that ends `update msg first`, and `cmp "$D/project.yml" "$D.yml"` prints nothing.
- [x] Run `sed -i 's/^msg_version:.*/msg_version: 0.1.0/' "$D/project.yml"`, then `cp "$D/project.yml" "$D.yml"`, `rm -r "$D/scripts"`, `touch "$D/scripts"` and `node dist/cli.js update --root "$D"`. It fails with `EEXIST`, and `cmp "$D/project.yml" "$D.yml"` prints nothing.
- [x] Run `rm "$D/scripts"`, then `node dist/cli.js update --root "$D"`, `echo '# mine' >> "$D/.claude/hooks/branch-guard-pre.sh"` and `node dist/cli.js uninstall --root "$D" --yes`. The last exits 0. `test -e "$D/scripts/roadmap-sync.mjs"` exits 1, and `tail -1 "$D/.claude/hooks/branch-guard-pre.sh"` prints `# mine`.
- [x] Run `rm -r "$D" "$D.yml"`. It exits 0.

## 04 — Refresh a skills-only install

Run these steps in one shell. They work on temporary folders, `$D` and `$E`, and the last step removes them.

- [x] Run `npm run build`. It exits 0.
- [x] Run `npx vitest run test/integration/update.test.ts`. It exits 0 and every test passes.
- [x] Install one skill for each assistant, then copy the folder. The commands exit 0:

  ```sh
  D=$(mktemp -d); E=$(mktemp -d)
  node dist/cli.js init --root "$D" --shape skills-only --harness claude --skills msg-commit --no-gitignore
  node dist/cli.js init --root "$D" --shape skills-only --harness codex --skills msg-code-review --no-gitignore
  cp -r "$D" "$D.current"
  ```

- [x] Make the skills old, then copy the folder. The commands exit 0:

  ```sh
  echo 'old' > "$D/.claude/skills/msg-commit/SKILL.md"
  rm "$D/.agents/skills/msg-code-review/review.mjs"
  cp -r "$D" "$D.before"
  ```

- [x] Run `node dist/cli.js update --root "$D" --dry-run`. It exits 0, lists `.claude/skills/msg-commit/SKILL.md` as `updated` and `.agents/skills/msg-code-review/review.mjs` as `created`, has no version line, and ends with `dry run — nothing was written`. `diff -r "$D" "$D.before"` prints nothing.
- [x] Run `node dist/cli.js update --root "$D"`. It exits 0 and prints the same two file lines. `diff -r "$D" "$D.current"` prints nothing.
- [x] Run `node dist/cli.js update --root "$D"` again. It exits 0 and prints only `nothing to do — the project is already up to date`.
- [x] Run `node dist/cli.js update --root "$E"`. It exits 1 and prints `error: nothing here was installed by msg — run msg init`. `ls -A "$E"` prints nothing.
- [x] Run `rm -r "$D" "$D.current" "$D.before" "$E"`. It exits 0.
