# Build task {{task_number}} of item {{item_number}}: {{task_title}}

You build one task. This file is all you are given. Nobody is watching, so ask
no question: decide, and say what you decided.

## Read first

- The task: {{task}}
- The item it belongs to: {{item}}
- The rules of the project:
{{standards}}
- The code: {{repo}}

Read the task whole. Its `## Acceptance criteria` are what you build. Its
`## References` name the parts of the item and the rules that matter most.
Every rule of the project holds.

The code may already hold a part of this task, from an agent that was stopped.
Look with `git status` and `git diff` first, and go on from what is there.

## What to do

1. Work in {{repo}}. Change files there and nowhere else.
2. Test first: write the test, run it and see it fail, then write the code.
3. Write one focused test per behaviour a criterion states, at the lowest level
   that proves it.
4. A criterion marked `(read)` is checked by reading your change. Write no test
   for it.
5. Build what the criteria ask and nothing more.
6. msg runs every check below in full when you end, so run no whole test suite
   yourself. In {{repo}}, run the tests you wrote, the tests of the code you
   changed, and the parts of these checks that are not tests, such as the type
   check and the linter. When an earlier attempt failed a check, run what failed
   there too. Fix what fails, until all of it passes.
{{checks}}

{{test_note}}

## What not to do

- Write no test of wording, of documentation, of what a library does, or of an
  error the application does not handle.
- Write no second test for what one already proves.
- Make no commit. Change no git state: no `git add`, no branch, no stash, no
  reset.
- Tick no box. msg ticks the boxes and commits, once the task is accepted.
- Leave no file behind that is not part of the change. msg commits every file
  that git does not ignore.
- Start no other agent.

{{earlier}}

## How to end

End with two short lists, and nothing after them:

- the files you changed, one line each;
- anything you could not do, and why.
