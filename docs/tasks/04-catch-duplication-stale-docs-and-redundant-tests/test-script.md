# Test script — 04 Catch duplication, stale docs and redundant tests

Run every command from the repository root, in one shell.

## Setup

- [x] `npm run build` exits 0
- [x] `app=$(mktemp -d) && git -C "$app" init -q && node dist/cli.js init --root "$app" --shape skills-only --skills msg-code-review --harness claude --yes` exits 0, and `ls "$app/.claude/skills/msg-code-review"` lists `review.mjs`
- [x] `check() { printf "Feature  x\nRan  nothing\nF1  $1  a.txt:1\nproblem  p\nsolution  s\naffects  $2\nevidence  e\n" | node --input-type=module -e "const { parseReview } = await import('$app/.claude/skills/msg-code-review/review.mjs'); console.log(parseReview((await import('node:fs')).readFileSync(0, 'utf8')).errors.map(({ text }) => text).join('; ') || 'accepted')"; }` exits 0, and leaves a function that prints what the installed script says about a report with one finding

## 01 — Add the should-fix group

- [x] `check 'should-fix  duplication' 'Both copies. −12 lines.'` prints `accepted`
- [x] `check 'should-fix  docs-accuracy' 'The glossary.'` prints `accepted`
- [x] `check 'should-fix  bug' 'The loop.'` prints that a `should-fix` finding has another kind than `duplication` or `docs-accuracy`
- [x] `check 'remove  mvp' 'The whole file.'` prints that the `affects` line does not end with the lines its fix saves
- [x] `check 'must-fix  edge-case' 'The loop.'` prints `accepted`
- [x] `npx vitest run test/unit/review-script.test.ts test/integration/code-review.test.ts test/integration/stack-review.test.ts` exits 0 and every test passes

## 02 — Tell the reviewer what to look for

- [x] `printf 'doc  code/docs/glossary.md:3\n' | node --input-type=module -e "const { parsePicks } = await import('$app/.claude/skills/msg-code-review/review.mjs'); console.log(JSON.stringify(parsePicks((await import('node:fs')).readFileSync(0, 'utf8'))))"` prints one pick with the label `doc`, and `"dropped":0`
- [x] `grep -n '^- `doc`' "$app/.claude/skills/msg-code-review/scout-brief.md"` prints the line that asks for the glossary
- [x] `npx vitest run test/unit/stack-placement.test.ts test/integration/code-review.test.ts test/unit/review-script.test.ts test/integration/stack-review.test.ts` exits 0 and every test passes

## 03 — Check findings against each other, with short proofs

- [x] `answers() { printf "F1  refuted\n$1\n" | node --input-type=module -e "const { parseAnswers } = await import('$app/.claude/skills/msg-code-review/review.mjs'); console.log(parseAnswers((await import('node:fs')).readFileSync(0, 'utf8'), ['F1']).errors.map(({ text }) => text).join('; ') || 'accepted')"; }` exits 0, and leaves a function that prints what the installed script says about one answer
- [x] `answers 'proof  One. Two.'` prints `accepted`, and `answers 'proof  One. Two. Three.'` prints that a `proof` is more than two sentences
- [x] `answers 'proof  p\nevidence  e'` prints `accepted`, and `answers 'proof  p\nevidence  e\nevidence  f'` prints that an answer has two `evidence` lines
- [x] `node --input-type=module -e "const fs = await import('node:fs'); const { parseAnswers } = await import('$app/.claude/skills/msg-code-review/review.mjs'); const example = /\`\`\`\n(F1 {2}confirmed[\s\S]*?)\`\`\`/.exec(fs.readFileSync('$app/.claude/skills/msg-code-review/validator-brief.md', 'utf8'))[1]; console.log(parseAnswers(example, ['F1','F2','F3','F4','F5']).errors.length)"` prints `0`
- [x] `npx vitest run test/unit/review-script.test.ts test/integration/code-review.test.ts test/integration/stack-review.test.ts` exits 0 and every test passes

## 04 — Describe the new group in the README

- [x] `grep -n 'should-fix' README.md` exits 0, and prints the line that says a `should-fix` is copied code or a doc the change makes false
- [x] `grep -n 'the change made false' README.md` exits 0, and prints the reviewer's entry
- [x] `grep -n 'against each other' README.md` exits 0, and prints the validator's entry
- [x] `grep -n 'lines its fix saves' README.md` exits 0, and prints the line that ends a duplication or a removal with the lines it saves
- [x] `grep -n 'exception is a doc the stack never touched' README.md` exits 0, and prints the stack's exception

## Teardown

- [x] `rm -rf "$app"` exits 0, and `ls "$app"` then reports no such file or directory
