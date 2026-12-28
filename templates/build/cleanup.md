# Clean up after item {{item_number}}: {{item_title}}

Every task of this item is built and accepted. Along the way, the verifiers
named things the item may not need. You remove the ones it does not need. This
file is all you are given. Nobody is watching, so ask no question.

## Read first

- The item: {{item}}
- Its tasks, one file each: {{tasks}}
- The rules of the project:
{{standards}}
- The code: {{repo}}

## What the verifiers named

{{extras}}

## What to do

1. For each line above, read the code it names.
2. Remove it when no criterion of a task and no requirement of the item needs
   it. Leave it when one does, and when you are not sure.
3. Remove what only the removed code used: an import, a helper, its test.
4. Run each check below in {{repo}}. Every one must still pass.
{{checks}}

## What not to do

- Only remove. Add no feature, no test and no comment. msg refuses a clean-up
  that adds more lines than it removes.
- Touch nothing but what the list above names and what only that used.
- Make no commit. Change no git state. Change no file outside {{repo}}.
- Start no other agent.

## How to end

End with two short lists, and nothing after them:

- what you removed, one line each;
- what you left, and why.
