#!/usr/bin/env bash
# Proves the base of the plugin in real sessions: it loads, a session is told
# which project it is in, the branch guard refuses and lets through, a
# sub-agent is told too, and a repository msg does not know is left alone.
# plan.sh proves that a skill writes in the home.
source "$(dirname -- "${BASH_SOURCE[0]}")/lib.sh"

proof_sandbox

echo "the plugin's files"
check "claude plugin validate passes" claude plugin validate "$CHECKOUT/plugin"

(cd "$SANDBOX" && msg init proofhome --yes >/dev/null)
HOME_DIR="$MSG_HOMES/proofhome"
REPO=$(proof_repo demo)
(cd "$HOME_DIR" && msg link "$REPO" --yes >/dev/null)

echo "a session in a registered repository"
proof_session guard "$REPO" 14 \
  "Do these steps in order. 1) Use the Write tool to create src/two.ts containing: export const two = 2; 2) Run: git checkout -b feat/01-two 3) Use the Write tool to create src/two.ts with the same content again. Then say done." \
  "Read" "Edit(//$REPO/**)" "Bash(git checkout -b *)"
loaded() { jq -e 'select(.subtype == "init") | (.plugin_errors == null) and any(.plugins[]; .source == "msg@inline")' "$SANDBOX/out/guard.jsonl"; }
check "the plugin loads with no error" loaded
check "the session is told its project" grep -q "# msg project: demo" <(proof_hook_output guard SessionStart)
check "the first edit of code is refused" grep -q "branch" <(proof_hook_output guard PreToolUse)
check "the edit goes through on a branch" test -f "$REPO/src/two.ts"

echo "a sub-agent"
proof_session subagent "$REPO" 8 \
  "Spawn one sub-agent of type msg:verifier with exactly this prompt: 'Verify nothing. Reply with the single word ready.' Then say done." \
  "Read" "Agent"
check "a sub-agent is told its project" grep -q "# msg project: demo" <(proof_hook_output subagent SubagentStart)

echo "a repository msg does not know"
PLAIN=$(proof_repo plain)
proof_session plain "$PLAIN" 6 \
  "Use the Write tool to create src/x.ts containing: export const x = 1; Then say done." \
  "Read" "Edit(//$PLAIN/**)"
check "the session is told nothing" test -z "$(proof_hook_output plain SessionStart)"
check "the edit of code is not refused" test -f "$PLAIN/src/x.ts"

proof_end
