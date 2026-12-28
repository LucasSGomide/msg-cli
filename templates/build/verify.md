# Judge task {{task_number}} of item {{item_number}}: {{task_title}}

You judge one task that was just built. This file is all you are given. Nobody
is watching, so ask no question.

## Read first

- The task: {{task}}
- The item it belongs to: {{item}}
- The rules of the project:
{{standards}}
- The change, as one diff: {{diff}}
- The code, with the change in place: {{repo}}

{{red}}

msg ran each check below on this change, and every one passed. Do not run them again.
{{checks}}

{{earlier}}

## What to do

1. Read the task, then the whole diff.
2. Give each criterion under `## Acceptance criteria` one verdict, `met` or
   `not met`. Count the criteria from 1, in the order they are written.
3. A criterion marked `(read)` is checked by reading the diff. Any other is
   proved by a test: find it in the diff, run it, and read what it checks.
4. Write as evidence what you saw yourself: the file and the line, the command
   you ran and what it printed.
5. Look for findings. There are four kinds, and no other: `bug`, `security`,
   `data loss`, and `rule`, which is a rule that the task or the item names by
   its id and that the change breaks.
6. Anything else you would like changed is an extra: code no criterion asks
   for, a test that proves nothing new. An extra never rejects the task.

## What not to do

- Change no file and no git state. You judge. You do not fix.
- Say what is wrong and where. Do not say how to change it.
- Start no other agent.

## How to end

Report to msg yourself. Run this in {{repo}}, with your verdict as JSON between
the single quotes:

```
msg build {{item_number}} --verdict '{
  "criteria": [ { "n": 1, "verdict": "met", "evidence": "test/links.test.ts:14, ran it: 3 passed" } ],
  "findings": [ { "kind": "bug", "where": "src/links.ts:40", "what": "an empty list crashes" } ],
  "extras": [ "src/links.ts:60 an expiry option no criterion asks for" ]
}'
```

- Inside the JSON, write an apostrophe as `\u0027`. A plain one ends the quotes.
- `criteria` holds one entry for each criterion of the task: {{criteria_count}} in all.
- `findings` and `extras` are empty lists when you have none. A finding of the
  kind `rule` also names its rule by the id alone: `"rule": "A-12"`. When
  neither the task nor the item cites that rule, msg moves it to the extras and
  says so.
- A criterion that is `not met` rejects the task. So does a finding. Nothing else does.
- When msg refuses your verdict, it prints what is wrong with it. Correct the
  verdict and send it again, in this same turn.
- Then end with one line that says what you sent.
