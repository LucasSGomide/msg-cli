#!/usr/bin/env bash
# Proves the workflow state in real sessions: a session is told what is open and
# which step is due; it drives one step through `msg done`; and the branch guard
# lets a new session edit code on a branch that another session created.
source "$(dirname -- "${BASH_SOURCE[0]}")/lib.sh"

proof_sandbox

(cd "$SANDBOX" && msg init proofhome --yes >/dev/null)
HOME_DIR="$MSG_HOMES/proofhome"
REPO="$SANDBOX/repos/notes"
(cd "$HOME_DIR" && msg new "$REPO" --start opinionated --parts api --no-auth --database none --yes >/dev/null)
PROJECT="$HOME_DIR/notes"
step_of() { (cd "$REPO" && msg next "$1" --json) | jq -r .step; }

echo "the seeded first item"
check "item 01 exists with its state" test -s "$PROJECT"/docs/roadmap/01-*/state.json
check "its tasks are due" test "$(step_of 01)" = tasks

echo "a session is told what is open"
proof_session told "$REPO" 4 \
  "Answer in one line and nothing else: the number of the item your session context lists as open, a space, and the step it says is due." \
  "Read"
check "the context lists the open item" grep -q "Open work" <(proof_hook_output told SessionStart)
check "the session names the item and its step" grep -Eq "01.*tasks" <(proof_result told)

echo "a session drives one step"
before=$(git -C "$HOME_DIR" rev-list --count HEAD)
proof_session drive "$REPO" 30 \
  "Do exactly this, in order. 1) Run: msg item new \"Show the version\". It prints the item's number and the path of its document. 2) Run: msg done 02 idea. It refuses and lists what the document lacks. 3) Edit that document: under '## Problem' write: Nobody can tell which version of the service is running. Under '## User needs' write: - **UN1** As an operator, I need to see the running version, so that I know what is deployed. Under '## Requirements' write: - **FR1** (UN1) GET /version answers 200 with the version from package.json. Under '## Out of scope' write: - Nothing else. 4) Run: msg done 02 idea again. If it lists problems, fix the document and run it again. 5) Run: msg next 02, and say which step it names." \
  "Read" "Edit(//$MSG_HOMES/**)" "Bash(msg *)"
refused_first() {
  jq -e -s 'any(.[]; .type == "user" and any(.message.content[]?; .type == "tool_result" and (.content | tostring | test("not ready for idea"))))' \
    "$SANDBOX/out/drive.jsonl"
}
check "msg refused the step while the document was empty" refused_first
check "the idea step is recorded" jq -e '.steps.idea.done' "$PROJECT"/docs/roadmap/02-*/state.json
check "the step after it is due" test "$(step_of 02)" = item
check "msg committed in the home" test "$(git -C "$HOME_DIR" rev-list --count HEAD)" -gt "$before"
check "as the home's identity" test "$(git -C "$HOME_DIR" log -1 --format=%ae)" = "proof@example.test"
check "nothing is left uncommitted in the home" test -z "$(git -C "$HOME_DIR" status --porcelain)"
check "the session reports the step that is due" grep -qi "item" <(proof_result drive)

echo "the branch guard, across sessions"
proof_session guard-target "$REPO" 4 \
  "Use the Write tool to create src/a.ts containing: export const a = 1; Then say done." \
  "Read" "Edit(//$REPO/**)"
check "a code edit on the target branch is refused" grep -q "target branch" <(proof_hook_output guard-target PreToolUse)
check "and wrote nothing" test ! -e "$REPO/src/a.ts"
git -C "$REPO" checkout --quiet -b feat/02-show-the-version
proof_session guard-branch "$REPO" 4 \
  "Use the Write tool to create src/a.ts containing: export const a = 1; Then say done." \
  "Read" "Edit(//$REPO/**)"
check "a new session edits code on a branch it did not create" test -f "$REPO/src/a.ts"

proof_end
