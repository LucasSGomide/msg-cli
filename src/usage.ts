export const USAGE = `msg — scaffold the msg planning workflow into a project

Usage
  msg init [options]            scaffold skills, docs, manifest and the sync engine
  msg check [--root <dir>]      verify every path named in project.yml exists

init options
  --harness <h>   claude, codex, or claude,codex (both are selected for a new
                  interactive project; defaults to claude otherwise)
  --shape <s>     api | web | both | docs-only | skills-only
                  (detected from the repo if omitted)
  --areas <a,b>   explicit area slugs; overrides --shape
  --skills <a,b>  portable skill names for --shape skills-only
  --auth          include the auth area (the default; asked when interactive)
  --no-auth       leave auth out — no sessions, guards or sign-in in the docs
  --seed          fill rule docs with the opinionated defaults
  --no-seed       leave rule docs empty (the default is to ask)
  --gitignore <g> docs,skills,hooks,makefile or all — add their paths to
                  .gitignore (asked when interactive; skills-only takes only
                  skills or all)
  --no-gitignore  leave .gitignore untouched (the default when not on a
                  terminal and neither flag is given)
  --root <dir>    project root (default: cwd)
  -y, --yes       accept every detected default, never prompt

  --shape skills-only skips areas, auth, seed, project.yml, the docs/ folders
  and the project-instructions block, and instead writes just the picked skills
  under the selected harness's skill directory — for cherry-picking a portable
  skill without the rest of the planning workflow.

  The .gitignore step only ever runs inside a git repository, and only ever
  touches its own marker block — appended once, then rewritten to match
  whatever is picked on each later run. A block you've edited by hand is left
  alone entirely.

  -h, --help      show this
  -v, --version   print the version

Nothing you write is ever overwritten. Re-running init fills only the gaps.

To fit the rule docs to this project's own stack, design and naming, run the
msg-docs-adapt skill after init: it interviews you and rewrites the docs in
their existing shape.
`;
