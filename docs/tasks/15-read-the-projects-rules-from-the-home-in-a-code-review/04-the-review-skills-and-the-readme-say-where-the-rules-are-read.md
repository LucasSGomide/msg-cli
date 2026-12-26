# 04 — The review skills and the README say where the rules are read

**Roadmap:** [15](../../roadmap/15-read-the-projects-rules-from-the-home-in-a-code-review/README.md) · **Scope:** back-end · **Depends on:** 03

**Tier:** standard — a few sentences in four documents, each of which a reader acts on

**Kind:** documentation — plugin/skills/code-review/SKILL.md, plugin/skills/stack-review/SKILL.md, plugin/skills/address-review/SKILL.md, README.md

## Context

msg ships three skills for the AI coding assistant Claude Code that deal with reviews. A skill is a file of instructions the assistant follows. One reviews a branch or a pull request, one reviews a stack of pull requests as one change, and one answers the comments a review left. All three drive the same script, and all three mention the project's manifest, a file called `project.yml` that lists the commands that check the code.

The planning documents of a project, the manifest included, no longer live in the code repository. They live in a home, a git repository of the developer's own, with one folder for each code repository, called the project folder. The earlier slices of this item made the script read the manifest from there. The three skills still speak of `project.yml` as if it lay beside the code, so an assistant that follows them looks for it in the wrong place. This slice corrects those sentences.

One more sentence is wrong for the same reason. The skill that reviews a branch can be told the target branch, the branch the work is headed for, and says the assistant finds it in an instruction file msg used to write into the repository. msg no longer writes that file. The sentence now says when the option is needed: when the work targets another branch than the default one of the remote, as the user or the project's own instructions say. The other two skills review pull requests, whose target GitHub already names, and get no such sentence.

The README has a part on the code review, written for a developer who decides whether to use it. It gains what that reader has to know: the rules and the checks of a project are read from its project folder, the review still runs for a repository msg does not know, and the report then says in one line that no msg project was found.

It is a documentation slice: no code changes, and one small test holds the words the rule depends on.

## Technical details

- **Back-end** — `plugin/skills/code-review/SKILL.md`, the `--target` option: pass it when the work targets another branch than the remote's default, as the user or the project's instructions say. It no longer names `CLAUDE.md`. The sentence that introduces the options says to take a value from the user or from `CLAUDE.md`; it covers `--target` too, so it says "the project's instructions" instead. What the file says of `CLAUDE.md` for `--check` and `--setup` stays.
- **Back-end** — the same file, the `--check` option and the sentence on the models under `autopilot`: `project.yml` is the one in the project folder.
- **Back-end** — `plugin/skills/stack-review/SKILL.md` and `plugin/skills/address-review/SKILL.md`: where each names `project.yml`, it says the one in the project folder. `address-review` adds that `msg where` prints that folder, because it tells the assistant to read the checks itself. Neither gains a `--target`.
- **Back-end** — `README.md`, the part "Code review": the project's rules and checks are read from the project folder `msg where` prints; with no project the review still runs; the report then holds the line `No msg project was found` with the reason.
- **Back-end** — `test/unit/skills.test.ts` gains one test: each of the three skills holds the words `project folder` beside `project.yml`.

## Acceptance criteria

- [ ] `(read)` `code-review` says to pass `--target` when the work targets another branch than the remote's default, and names no `CLAUDE.md` for it
- [ ] `(read)` each of the three skills says `project.yml` is in the project folder, and `address-review` names `msg where`
- [ ] `(read)` the README's "Code review" part says the rules and checks come from the project folder, that the review runs with no project, and names the line `No msg project was found`
- [ ] `(unit)` each of the three skills names the project folder beside `project.yml`

## References

- [Roadmap item](../../roadmap/15-read-the-projects-rules-from-the-home-in-a-code-review/README.md) — the full picture
- `docs/naming.md` — the one rule doc; it holds no rule yet

## Implement with

No project skill covers this; work directly from this file.
