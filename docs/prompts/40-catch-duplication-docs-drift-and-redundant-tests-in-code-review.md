# Goal: Make msg-code-review and msg-stack-review catch duplication, stale docs and redundant tests, with a new should-fix group

**Status:** executed on 2026-12-23
**Rating:** —

## Context

On the sustell-fp stack #1383–#1385, two reviews ran on the same code. Ours,
`msg-stack-review`, posted one finding: a test gap in an emptiness check, which
was accepted. A colleague's review, made with his own `code-review` skill
(https://github.com/igorlau/dotagents/tree/main/skills/code-review), posted 18
findings, and the author accepted 15 of them. Almost none of those 15 could have
come from our skill, because our reviewer brief reports only `must-fix` and
`remove`, and says that what fits neither "is not reported".

What his review caught and ours did not:

- **Copies inside the diff.** Three stage DTO classes that are the same class
  with the names changed (about −90 lines). A fourth copy of the same private
  `_hasValue` method, spread over four value objects. A mapper that declares
  again a type the value object already exports (−17 lines). A mapper that picks
  each row's fields on the way in and out, although the value object already
  does it (−25 lines). An integration test block copied whole, setup included
  (about −45 lines). Our brief only asks about "a copy of logic the repository
  already has", not about copies the diff itself makes.
- **Redundant tests.** Three mapper tests that other tests already prove, and a
  guard test whose name claims more than it checks.
- **Stale docs and false descriptions.** A glossary that still listed only three
  species, a glossary entry missing the new feeding terms, a wrapper file missing
  the note a README rule requires for an edit made only in FP, and two pull
  request descriptions that claimed something the code does not do.
- **Missing validation tests.** No test failed when the validators of two DTO
  fields were removed.

His comments also carried short, concrete proof, such as "with
`farms.fish.stocking.AverageWeight` in the config, all 1777 engine tests still
pass", and gave the line count each removal saves. Ours already posts the
validator's `proof` under Additional Context, but our proofs run long.

Three of his findings were declined, and they show where the new checks must
stop:

- **C7, a type-safety finding** about a future variant that could return
  source ids with no location. No variant can do that today, so the fix would
  refactor four species for a case that cannot happen.
- **C17, "this parameterised test repeats one case three times"**. Each row goes
  through its own entry in a variant map, so each row proves a different piece
  of wiring.
- **C14, a blank feed row that is dropped on save**. Every species does the same,
  through the shared engine, so it is the existing convention.

Addressing the findings also showed that two of them clashed. One removal
(C12) would have deleted the only test that covered a branch added by another
accepted fix (C9). Nothing in our validator looks at findings against each
other.

The goal is to take what was useful from his skill into ours, in our own words
and shape: the reviewer looks for these things, the validator tries to refute
them, and they are posted in the format of prompt 37.

## Constraints

1. Add a third group, `should-fix`, beside `must-fix` and `remove`. It holds
   two things and nothing else:
   - duplication: a class, a function, a type or a test block that the diff
     copies, from the diff or from the repository, where one shared piece would
     do;
   - docs and description accuracy: a doc that the change makes state a wrong
     fact (a glossary, a README, a rule doc's required note), and a claim in the
     pull request description or a commit message that the code does not do.
   What fits none of the three groups is still not reported: readability,
   naming, a design question, a nice to have.
2. A redundant test goes in `remove`, as `test-remove` findings do today. A thin
   wrapper also goes in `remove`: a function, a class or a layer with one caller
   that only passes its arguments on to the code below. Deleting it and calling
   the inner code directly loses nothing.
3. Extend the kinds with `duplication`, `docs-accuracy`, `type-safety` and
   `edge-case`. Add no severity: the group already says how much a finding
   weighs. A `type-safety` or `edge-case` finding is reported only with an
   input that can really happen and the wrong result it gives, as for `bug`. A
   loose type that no current caller can misuse is not a finding (C7).
4. Every `duplication`, `remove` and wrapper finding states, last on its
   `affects` line, the lines its fix saves, as `remove` findings do today
   (`−106 lines`).
5. Before reporting a parameterised test or a repeated case as redundant, the
   reviewer checks whether each row goes through its own wiring: a map entry, a
   route, a variant. If it does, each row proves something different, and the
   test is not redundant (C17).
6. A finding that matches what the code already does for every sibling, such
   as the other species or the other concepts, is the existing convention. It is
   not a finding, unless a rule doc says otherwise (C14).
7. The validator checks the findings against each other too. When the fix of
   one changes the premise of another, as a removal that drops the only test of
   a branch another fix adds, it says so in both proofs and corrects the
   `solution` line of the one that would break.
8. A docs finding whose line is outside the diff goes in the body of the
   review, as findings outside the diff do today. In a stack, it goes on the
   lowest pull request that makes the doc wrong.
9. The scout picks the docs a docs-accuracy check needs: the glossary or
   domain terms file the project names, and the README and rule docs of each
   folder the diff touches.
10. Keep posting `proof` under Additional Context, and hold it to one or two
    sentences that name the change made in the copy and what the tests did,
    with their count. The longer trace stays in `evidence`, which is never
    posted.
11. Write every new rule in our own words, in the plain style of the briefs.
    Do not copy text from his skill.
12. Change both skills together. `reviewer-brief.md` and `validator-brief.md`
    are shared, and so is the comment layout in `commentBody` in
    `templates/skills/msg-code-review/review.mjs`. Update `stack-brief.md`, the
    round checks in `review.mjs` (the accepted groups and kinds, the line count),
    the terminal report, the post order (must-fix, should-fix, remove), the
    README, and every example the new group touches. Add tests in `test/` for
    each check that changes.
13. The number of agents, the tiers and the placement of findings in a stack
    stay as they are.

## Output

Changes to `templates/skills/msg-code-review/`, `templates/skills/msg-stack-review/`,
their tests, and the README, on one session branch, following `CLAUDE.md`.

## Run log

Started 2026-12-23 on `main`.

- decision · focus → full scope, the brief has no Focus line (skill default)
- decision · guardrails → the brief has no Guardrails section, so its Constraints are passed word for word in their place (simplest)
- decision · 04 pre-roadmap · module → "Code review", new; research → skipped, the brief asks for none (simplest)
- decision · 04 plan-item · outcome → one roadmap item, depends on nothing, estimate 8; no contracts, diagrams or wireframes (brief; the estimate is the simplest option)
- decision · 04 plan-item · reviewer says `should-fix`, validator says `remove`, or the other way round → confirmed, under the reviewer's group: both say it has to change (simplest)
- decision · 04 plan-item · `should-fix` takes only the kinds `duplication` and `docs-accuracy`, and those kinds take only `should-fix`; the script checks it (brief, constraint 1)
- decision · 04 plan-item · the validator's answer gains an optional `evidence` line for the long trace, and the script refuses a proof of more than two sentences (brief, constraint 10)
- decision · 04 plan-item · constraint 8 needs one exception to "placement stays as it is": a docs finding on lines the stack never touched goes on the lowest pull request that touched a `fix` place; today it could land higher up (brief)
- decision · 04 plan-item · a validator on outside input that no test covers counts as a `test-gap`; the Context names this miss, no constraint does (brief)
- decision · 04 plan-item · planning is committed on the item's branch, not landed on `main`: this session changes code (CLAUDE.md)
- decision · 04 breakdown · four tasks, each alone, in order (simplest: 01, 02 and 03 edit the same briefs and script):
  01 add the should-fix group · heavy · deps — · 02 tell the reviewer what to look for · heavy · deps 01 · 03 check findings against each other, with short proofs · standard · deps 02 · 04 describe the new group in the README · light, documentation · deps 03
- decision · 04 breakdown · bullets use the prefix "Back-end", which `project.yml` has no area for; its only area is Naming (simplest)
- decision · 04 breakdown review · 16 gaps applied; the choices in it: a thin wrapper has the kind `mvp`; a missing note a rule doc requires, and a claim only the description makes, are both `docs-accuracy`; a docs finding whose `fix` places the stack never touched goes on the top pull request, as today; in a proof, the other finding of a clash is named by its place, because a posted comment shows no finding number (reviewer)
- rejected · 04/01 · attempt 1 · criterion 7: its three rows in test/unit/review-script.test.ts also pass on the old code; the behaviour itself is right
- decision · 04/01 · the lines saved need a sign, except for the bare text `1 line`; findings under Divergence follow the group order too (implementer)
- task · 04/01 · heavy · heavy, heavy · 1a3fb63
- decision · 04/02 · a copied test block is `duplication` only when all its tests are needed, otherwise `test-remove` (implementer)
- decision · 04/02 · criteria 3 and 4 describe behaviour that is kept, so their tests also pass on the commit before; the verifier accepted them because each fails when the behaviour is broken (verifier)
- task · 04/02 · heavy · heavy · 2d2462c
- rejected · 04/03 · attempt 1 · own check: validator-brief.md says the pull request description is in `context.md`; it is in `pr-<number>.md`
- decision · 04/03 · the two-sentence limit holds for every answer, refuted and unproven included; `countSentences` still misses a break before a sentence that opens with a backticked name, as it does for `problem` and `solution` (implementer)
- task · 04/03 · standard · standard, standard · 0efd1f6
- note · 04/04 · README.md:306 "A duplication or a removal ends with the lines its fix saves": it is the `affects` line that ends with them; in the posted comment that line sits in the folded Additional Context, with the proof after it
- task · 04/04 · light · light · 080582b
- clean-up · 04 · nothing to remove
- person · 04 · run `/msg-stack-review --dry-run` or `/msg-code-review` on a real pull request with copied code and a stale doc, and judge whether the findings are worth having: the tests prove the script, not what a model finds with the new briefs

Run ended 2026-12-23: leave-branches, last branch `feat/04-catch-duplication-stale-docs-and-redundant-tests`.
