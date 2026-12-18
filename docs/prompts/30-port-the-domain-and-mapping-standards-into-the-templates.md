# Goal: Port the domain-object and mapping standards into the msg-cli rule-doc templates so every new project starts with them

**Status:** not executed
**Rating:** —
**Depends on:** financial-tracker prompt `docs/prompts/04-refactor-payment-method-domain-and-mapping-and-record-the-rules.md` having run first; this prompt lifts the wording it lands in that repo's `docs/architecture-api.md` and `docs/naming.md`.

## Context

This CLI scaffolds a project's rule docs from
`templates/docs/`. The financial-tracker project (`~/dev/personal/financial-tracker`) was seeded from those
templates and still produced the mistakes fixed by that repo's prompt 04: a getter per
field, helper functions and constants declared beside the domain class,
lower-case enum values, a Portuguese unit name in code, shared read-model
types that several layers reached for, and an error-translation util between
the domain and the exception filter. The templates allow all of that today
because they do not say otherwise.

This prompt brings the templates up to the standard prompt 04 wrote into the financial-tracker repo, so
`msg init` seeds it by default and `msg-docs-adapt` only has to adapt it, not
invent it. Rules go into the template docs only. No skill under
`templates/skills/` generates domain code, so none needs to change; the two
template docs are the whole scope.

The rules to port, in the wording 04 settled (read the financial-tracker repo's
`docs/architecture-api.md` and `docs/naming.md` after 04 has run and lift the
text, adjusting only project-specific examples):

1. Getters: `public readonly` for what never changes; `private _x` + getter
   only for fields the class itself mutates and for composed values; no
   pass-through getter on an immutable field; never a public setter.
2. A domain file exports one class and its props type. Helpers become private
   methods; limits and lookup tables become `private static readonly` members.
   No module-level function or constant.
3. Code identifiers are English, units included (`cents`, not a local word).
4. Enums are `SCREAMING_CASE` in member and value alike.
5. Handlers return domain objects; the controller's per-resource mapper is the
   one producer of response DTOs; no read-model types shared across layers for
   a read that is just the aggregate.
6. Mappers only map; they never compute, decide dates or hold several entry
   paths for one shape. Split request-side from response-side before letting
   one grow.
7. Domain errors are shaped for the client in the exception filter only. No
   util rewraps a domain error under another field name.

## Constraints

1. Work on a branch named
   `feat/domain-and-mapping-rules`, following this repo's `CLAUDE.md` and
   contribution conventions.
2. Edit only `templates/docs/architecture-api.md` and
   `templates/docs/naming.md`. Keep each doc's existing structure, section
   names and voice (bold rule line, one-sentence why). Add to or replace the
   existing getter and mapper rules rather than appending a new section at the
   end, so a reader meets each rule where the topic already lives.
3. The templates are project-agnostic: no `PaymentMethod`, `Money`, `invoice`
   or any financial-tracker term. Use the examples the templates already use
   (organization, member) or neutral ones.
4. Do not add a new glossary row to the naming template; the glossary is
   per-project. Only the intro sentence about English identifiers and units
   changes there, plus the enum casing rule in the casing section.
5. If the CLI has tests or snapshot fixtures that read the template docs
   (check `test/` and `templates/project/rule-doc.md`), update them and run
   the test suite before finishing.
6. Bump nothing and publish nothing. Commit on the branch and stop; the owner
   merges.

## Output

Two edited template docs, passing tests, and a closing summary that lists each
rule added and the section it landed in, so the owner can diff it against the
financial-tracker docs.
