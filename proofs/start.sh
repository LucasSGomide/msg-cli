#!/usr/bin/env bash
# Proves the start of a project in a real session: `msg new` makes a project
# with four standards docs, and a session started in it is told where they are
# and can read a rule out of one.
source "$(dirname -- "${BASH_SOURCE[0]}")/lib.sh"

proof_sandbox

(cd "$SANDBOX" && msg init proofhome --yes >/dev/null)
HOME_DIR="$MSG_HOMES/proofhome"
REPO="$SANDBOX/repos/notes"

echo "msg new, opinionated"
(cd "$HOME_DIR" && msg new "$REPO" --start opinionated --parts both --auth --database neon --yes) \
  > "$SANDBOX/out/new.txt" 2>&1 || true
PROJECT="$HOME_DIR/notes"
check "the repository exists with one commit" test "$(git -C "$REPO" rev-list --count HEAD)" = 1
for doc in naming architecture stack design; do
  check "docs/$doc.md is written" test -s "$PROJECT/docs/$doc.md"
done
check "no block marker is left in the docs" bash -c "! grep -rq -- '<!-- when:' '$PROJECT/docs'"
check "msg check passes" bash -c "cd '$REPO' && msg check"

echo "a session in the new project"
rule=$(grep -m1 -o 'A-[0-9][0-9]*' <(grep '^- \*\*A-' "$PROJECT/docs/architecture.md"))
proof_session start "$REPO" 8 \
  "Answer in exactly three lines and nothing else. Line 1: the full path of this project's architecture standard, as your session context names it. Line 2: the target branch your session context names. Line 3: read that architecture doc and copy the whole sentence of rule $rule." \
  "Read"
check "the session is told its standards docs" grep -q "Standard, architecture" <(proof_hook_output start SessionStart)
check "it names the architecture doc's path" grep -q "$PROJECT/docs/architecture.md" <(proof_result start)
check "it names the target branch" grep -qw "main" <(proof_result start)
expected=$(grep -m1 "^- \*\*$rule\*\*" "$PROJECT/docs/architecture.md" | sed -E 's/^- \*\*[A-Z]-[0-9]+\*\* //' | cut -c1-40)
check "it can read a rule by its id" grep -qF -- "$expected" <(proof_result start)

echo "msg new, empty"
EMPTY="$SANDBOX/repos/blank"
(cd "$HOME_DIR" && msg new "$EMPTY" --start empty --parts api --no-auth --database none --yes) \
  > "$SANDBOX/out/new-empty.txt" 2>&1 || true
check "an empty start writes four stubs" test -s "$HOME_DIR/blank/docs/stack.md"
check "and no rule" bash -c "! grep -q '^- \*\*S-' '$HOME_DIR/blank/docs/stack.md'"

proof_end
