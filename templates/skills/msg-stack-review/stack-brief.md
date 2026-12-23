# This change is a stack of pull requests

The change is not one pull request but a chain of them, each built on the one
below. They are always merged together, so judge them as one change: the code as
it is at the top, against the code before the first one. This part adds to your
brief, and wins where the two differ.

## The goal

The user confirmed the `Stated goal`: one sentence, then the **must-haves**, the
results the stack has to deliver.

- A must-have the code does not deliver is a `must-fix`, of kind `mvp`.
- A piece that no must-have needs is a candidate for `remove`.
- Code that the stack copies, within one pull request or from one to another, is
  `should-fix`, of kind `duplication`.
- "Not used yet in this pull request" is never a finding when a higher one uses
  it. Neither is a problem that a higher one already fixes.

## The `fix` line

Every finding has one more line, `fix`, after `affects`. A script reads it to
choose the pull request the finding is posted on, so a wrong place there sends the
author to the wrong one.

```
F1  must-fix  bug  src/queue.ts:88
problem   When the API answers 429, the retry loop never stops, so a rate-limited upload hangs the worker.
solution  Count each 429 answer as a failed try, so that the upload gives up at the limit it already has.
affects   `src/queue.ts:80-95`, and the worker that calls it at `src/worker.ts:31`.
fix       src/queue.ts:86-88, test/queue.test.ts:40
evidence  a throwaway test with a stub answering 429 passed 10,000 turns of the loop
```

- It says where the fix goes. The `solution` line says what to do, in words.
- It holds places only, with a comma between two, and no other word.
- Name every place a fix has to change, and nothing else. A caller that only
  suffers from the problem belongs on the `affects` line.
- Name the fewest lines that have to change, not the whole function around them.
- Where a fix adds code, name the line it goes after.
- For a removal, name each place to delete.
- For a `docs-accuracy` finding on a doc, name the doc line and the code line that
  makes it wrong, although the fix does not change the code line. Write `base:` in
  front of a code line the stack removed. When no pull request touches the doc, the
  finding goes on the lowest one that touched that code.
- A place starts with `base:` when the fix brings back a line the stack removed.

**If you write the findings**, write this line for each one. **If you check
them**, check it like the `affects` line: a place that a fix does not have to
change, or one that is missing, is said in your proof. The proof stays at one or
two sentences there too, and a longer trace goes on the `evidence` line of your
answer.

## The pull requests, bottom first
