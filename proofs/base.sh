#!/usr/bin/env bash
# Proves the base of the plugin in real sessions: it loads, a session is told
# which project it is in, the branch guard refuses and lets through, a
# sub-agent is told too, and a repository msg does not know is left alone.
source "$(dirname -- "${BASH_SOURCE[0]}")/lib.sh"

proof_sandbox

echo "the plugin's files"
check "claude plugin validate passes" claude plugin validate "$CHECKOUT/plugin"

(cd "$SANDBOX" && msg init proofhome --yes >/dev/null)
HOME_DIR="$MSG_HOMES/proofhome"
REPO=$(proof_repo demo)
(cd "$HOME_DIR" && msg add-repo "$REPO" --yes >/dev/null)
PROJECT="$HOME_DIR/demo"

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

echo "a skill writing in the home"
before=$(git -C "$HOME_DIR" rev-list --count HEAD)
PROOF_TIMEOUT=560 proof_session skill "$REPO" 40 \
  "/msg:pre-roadmap Add a command 'demo hello' that prints hello. Nobody is here to answer: this run is unattended. Take the simplest answer to every question yourself, skip research, focus on MVP, and finish the skill, its commit step included." \
  "Read" "Glob" "Grep" "Skill" "Edit(//$MSG_HOMES/**)" "Bash(msg *)" \
  "Bash(git add *)" "Bash(git commit *)" "Bash(git status *)" "Bash(git diff *)" "Bash(git log *)" \
  "Bash(git -C * add *)" "Bash(git -C * commit *)" "Bash(git -C * status *)"
committed() { [[ $(git -C "$HOME_DIR" rev-list --count HEAD) -gt $before ]]; }
check "the skill commits in the home" committed
check "as the home's identity" test "$(git -C "$HOME_DIR" log -1 --format=%ae)" = "proof@example.test"
check "and leaves the code repository alone" test -z "$(git -C "$REPO" status --porcelain -- . ':!src/two.ts')"

proof_end
