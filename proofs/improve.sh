#!/usr/bin/env bash
# Proves /msg:improve in real sessions. One project has faults planted in its
# standards docs: a rule said twice, two rules that disagree, a path that leads
# nowhere, and a rule the code breaks. A session with nobody to answer may correct
# only what changes no meaning. Another project holds the old documents, one for each
# topic, and a session told to follow its own recommendations brings them to the four.
# It checks files, state and commits, never what a model said.
source "$(dirname -- "${BASH_SOURCE[0]}")/lib.sh"

proof_sandbox

(cd "$SANDBOX" && msg init proofhome --yes >/dev/null)
HOME_DIR="$MSG_HOMES/proofhome"
RULES=("Read" "Glob" "Grep" "Skill" "Edit(//$MSG_HOMES/**)" "Bash(msg *)" "Bash(git diff *)" "Bash(git status *)" "Bash(git log *)"
  "Bash(ls *)" "Bash(cat *)" "Bash(wc *)")
export PROOF_BUDGET=${PROOF_BUDGET:-6} PROOF_TIMEOUT=${PROOF_TIMEOUT:-1500}
home_clean() { test -z "$(git -C "$HOME_DIR" status --porcelain)"; }
size_of() { cat "$1"/docs/{naming,architecture,stack,design}.md | wc -l; }

echo "a project with faults planted in its standards"
REPO=$(proof_repo orders)
mkdir -p "$REPO/src/domain" "$REPO/src/http"
printf 'export class Order {\n  constructor(readonly id: string) {}\n}\n' > "$REPO/src/domain/order.ts"
printf "import { Order } from '../domain/order';\n\nexport const show = (id: string) => {\n  console.log('showing', id);\n  return new Order(id);\n};\n" > "$REPO/src/http/show-order.ts"
rm "$REPO/src/one.ts"
git -C "$REPO" add --all && git -C "$REPO" commit --quiet --message 'chore: two files'
(cd "$HOME_DIR" && msg link "$REPO" --yes >/dev/null)
DOCS="$HOME_DIR/orders/docs"
cat >> "$DOCS/naming.md" <<'DOC'

## Files

- **N-1** A file is named in `kebab-case`.
- **N-2** A class is named after one thing, in the singular: `Order`, never `Orders`.
- **N-3** The names of files are written in lowercase words joined by a dash.
DOC
cat >> "$DOCS/architecture.md" <<'DOC'

## Layers

- **A-1** `src/domain/` holds the rules of the business, and imports nothing from `src/http/`.
- **A-2** A request is answered in `src/http/`. See `src/http/README.md` for an example.

## Errors

- **A-3** A function that finds nothing throws `NotFoundError`.
- **A-4** A function that finds nothing returns `null`, and never throws.

## Logs

- **A-5** Nothing writes with `console`.
DOC
git -C "$HOME_DIR" commit --quiet --all --message 'docs: the standards of orders'
before=$(size_of "$HOME_DIR/orders")
HEAD_BEFORE=$(git -C "$HOME_DIR" rev-parse HEAD)

proof_session planted "$REPO" 60 "/msg:improve Nobody is here to answer: this run is unattended." "${RULES[@]}"
LOG="$DOCS/improve.md"
defined() { cat "$DOCS"/{naming,architecture,stack,design}.md | grep -q "^- \*\*$1\*\*"; }
check "the findings are written down" test "$(grep -c '^- \[[ x]\]' "$LOG")" -ge 4
# The other one stays as a number that points at it: a plan may cite it.
points() { grep -Eq '^- \*\*N-1\*\* See N-3|^- \*\*N-3\*\* See N-1' "$DOCS/naming.md"; }
check "the rule said twice is said once, and both numbers still lead to it" points
both() { defined A-3 && defined A-4; }
check "the two rules that disagree are both still there, for a person to choose" both
check "the path that leads nowhere is gone" bash -c "! grep -q 'src/http/README.md' '$DOCS/architecture.md'"
check "the rule the code breaks is still there" defined A-5
check "no session wrote in the code repository" test -z "$(git -C "$REPO" status --porcelain)"
check "the standards are no longer than before" test "$(size_of "$HOME_DIR/orders")" -le "$before"
check "msg check passes" bash -c "cd '$REPO' && msg check"
check "what only a person can choose is an open finding" bash -c "cd '$REPO' && msg status | grep -q '^improve  ·  [1-9]'"
check "so the run is open, and nothing is committed" test "$(git -C "$HOME_DIR" rev-parse HEAD)" = "$HEAD_BEFORE"
git -C "$HOME_DIR" checkout --quiet -- . && rm "$LOG"

echo "a project with the old documents"
OLD=$(proof_repo shop)
(cd "$HOME_DIR" && msg link "$OLD" --yes >/dev/null)
OLDDOCS="$HOME_DIR/shop/docs"
rm "$OLDDOCS"/{naming,architecture,stack,design}.md
printf '# Naming\n\n## Rules\n\n1. A file is named in kebab-case.\n2. A route is a plural noun.\n' > "$OLDDOCS/naming.md"
printf '# API architecture\n\n## Rules\n\n1. A controller holds no logic. It calls one use case.\n2. A use case returns its result, and throws a domain error when it cannot.\n' > "$OLDDOCS/architecture-api.md"
printf '# API stack\n\n## Rules\n\n1. The API runs on Node 24 with Fastify.\n2. The database is Postgres 17, reached through Drizzle.\n' > "$OLDDOCS/stack-api.md"
printf '# Auth\n\n## Rules\n\n1. People sign in with Cognito, on its own page.\n2. Every route reads the user from the token, and never from the body.\n' > "$OLDDOCS/auth.md"
printf '# Testing\n\n## Rules\n\n1. A use case has a unit test for each behaviour.\n2. A repository is tested against a real Postgres.\n' > "$OLDDOCS/testing.md"
printf '# Design\n\n## Rules\n\n1. A screen has one primary button.\n' > "$OLDDOCS/design.md"
MANIFEST="$HOME_DIR/shop/project.yml"
perl -0pi -e 's/^standards:\n(?:  .*\n)+/areas:\n  Naming: docs\/naming.md\n  Back-end: docs\/architecture-api.md\n  API stack: docs\/stack-api.md\n  Auth: docs\/auth.md\n  Testing: docs\/testing.md\n  Design: docs\/design.md\n/m' "$MANIFEST"
git -C "$HOME_DIR" add --all && git -C "$HOME_DIR" commit --quiet --message 'docs: the old documents of shop'
check "msg check reads the old documents" bash -c "cd '$OLD' && msg check"

IN_HOME=()
for command in "status" "rev-parse" "show" "rm"; do
  IN_HOME+=("Bash(git -C $HOME_DIR/shop $command *)" "Bash(git -C \"$HOME_DIR/shop\" $command *)")
done
proof_session old "$OLD" 80 "/msg:improve I answer every question now, so do not wait for me: take the option you recommend, each time, and remove an old document once its rules are in the new ones." "${RULES[@]}" "${IN_HOME[@]}"
check "project.yml names the four standards docs, and no areas" bash -c "grep -q '^standards:' '$MANIFEST' && ! grep -q '^areas:' '$MANIFEST'"
check "the old documents are gone" test -z "$(ls "$OLDDOCS"/{architecture-api,stack-api,auth,testing}.md 2>/dev/null)"
check "sign-in and tests are in the architecture doc" bash -c "grep -qi 'token' '$OLDDOCS/architecture.md' && grep -qi 'unit test' '$OLDDOCS/architecture.md'"
check "the tools are in the stack doc" bash -c "grep -q 'Fastify' '$OLDDOCS/stack.md' && grep -q 'Drizzle' '$OLDDOCS/stack.md' && grep -q 'Cognito' '$OLDDOCS/stack.md' '$OLDDOCS/architecture.md'"
check "every rule has a number" test "$(cat "$OLDDOCS"/{naming,architecture,stack,design}.md | grep -Ec '^- \*\*[NASD]-[0-9]+\*\*')" -ge 9
check "msg check passes" bash -c "cd '$OLD' && msg check"
check "the home holds it all in a commit" home_clean

proof_end
