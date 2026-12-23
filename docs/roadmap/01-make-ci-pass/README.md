# 01 — Make CI pass

**Depends on:** — · **Status:** done · **Estimate:** 2 · **Merged:** 2026-12-23

## Context

This project is a command-line tool that installs a planning workflow into other projects. Its code lives on GitHub, and GitHub runs a series of automatic checks every time someone pushes a change. That series is called continuous integration, or CI for short. It installs the project from scratch on two versions of Node, the program that runs JavaScript outside a browser, and then looks at formatting, types, the build, the tests, the planning documents and the package that would be published. When every step succeeds, the push is marked green. When one step fails, the rest are skipped and the push is marked red.

Today every push is red. The cause is not broken code. The very first check asks a formatting tool whether each file in the project is laid out in its style, and it finds 23 files that are not. None of them is source code. Twenty are prompts, which are instructions that a person or a skill wrote for an assistant. The other three are the log of requirements, the file that describes the project to its planning tools, and the instructions file that assistants read when they open the project. All of them are written by this tool itself or by the skills it installs, and nobody runs a formatter over them afterwards.

Because that first check fails, nothing after it runs. The tests have not run on GitHub for a long time, and the maintainer cannot see it, because the result looks the same whether the tests would pass or not. A signal that is always red says nothing. If a push really broke something tomorrow, it would be hidden behind the same red mark as all the others.

This item makes the signal mean something again. The formatting check will stop looking at those four places, and it will keep looking at everything else, so the source, the tests and the main documentation page stay under the same rule as before. The files are left as they are and not reformatted. That matters for one of them in particular. The instructions file holds a section that this tool installs, and a later piece of work has to recognise that section by comparing it with the versions the tool has released. A formatter would change its layout, and the comparison would then take it for something the owner had edited.

There is a second, smaller problem that shows up once the tests do run. Part of the tool is a set of small scripts, called hooks, that stop an assistant from editing code before it has made a branch. A hook remembers that a branch was made by leaving an empty marker file in the computer's temporary folder. The tests for these hooks always use the same name for that marker. When two copies of the test suite run at the same time on one machine, one copy can delete or create the marker while the other is looking at it, and a test then fails for no real reason. Giving every run its own name removes the problem. Another test file in the project already does this, so the solution is known to work here.

Last, there are the checks that the unattended mode of this tool runs by itself between one task and the next. They are listed in the project's description file. Today that list has a narrower formatting check than the one CI uses: it looks at the source and the tests only. That difference is how a change can pass every local check and still turn CI red. The list will use the same command as CI, so what passes on the machine passes on GitHub too.

Nobody who uses the tool will notice any of this. The person who gains is the maintainer, who can trust the colour of a push again, and the work that follows this item, which can be checked properly from its first commit.

## Technical Details

### Back-end

`.prettierignore` gains four entries: `docs/prompts/`, `docs/requirements.md`, `project.yml` and `CLAUDE.md`. A comment above them gives the reason, in the style of the comments already in the file: skills and `msg init` write these files, and Prettier would rewrite the msg section of `CLAUDE.md`, which has to stay recognisable as unedited. None of the four is reformatted. No other entry is added, so `src/`, `test/` and `README.md` stay checked.

`test/integration/hooks.test.ts` stops using the fixed session name `hooks-test`. It makes one name for each run of the file from a part that is unique to that run, as `test/integration/address-review.test.ts:53` does with the end of its temporary folder's name. The clean-up in `afterEach` and the test that writes the flag both build the flag's path from that name, so no fixed name is left in the file.

`project.yml` changes one entry of `autopilot` → `checks`: `npx prettier --check src test` becomes `npm run format:check`. The other three entries and their order stay the same.

`.github/workflows/ci.yml` does not change. Every one of its steps is proved in a fresh clone in a temporary folder, once on Node 20 and once on Node 22, because the real CI runs only after a push.

This item names nothing new, so it has no rule of `docs/naming.md` to follow; that document holds no rule yet. The commit and branch conventions of `CLAUDE.md` apply.

### Front-end

None. The item touches no screen and no output of the CLI.

### Technical References

- None. The brief asked for no research.

## As built

- `make roadmap-sync` failed on the first breakdown, because the placeholder line of `templates/project/tasks-README.md` differs from the one the engine looks for. `docs/tasks/README.md` was corrected by hand and the template was not touched, so a fresh install still has this bug.
- `git clone` copies commits only, so proving uncommitted work in a fresh clone means copying the changed files into it first.

## Blockers

- None.
