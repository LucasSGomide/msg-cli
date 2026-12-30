# Sourced by every proof script. A proof starts a real, headless Claude Code
# session against a throwaway repository and a throwaway homes folder, then
# checks what the session left behind. It never runs as part of `npm test`.
#
# Limits every proof keeps:
# - only `claude -p` with `--plugin-dir` pointing at this checkout's plugin/;
# - no flag that skips permission checks: the mode is `dontAsk`, so a call no
#   rule allows is denied;
# - the repository, the homes folder and the git settings are all in a
#   temporary folder; nothing of yours is read as a project or written to.

set -euo pipefail

PROOFS_DIR=$(cd "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
CHECKOUT=$(dirname -- "$PROOFS_DIR")
PASSED=0
FAILED=0

# use_checkout <bin> <homes>: makes the msg in the folder <bin> the one on the PATH, and
# sets the options that give a session the plugin of this checkout and none of the
# user's settings, which load the installed one. scripts/msg-dev-session.sh uses it too.
use_checkout() {
  export PATH="$1:$PATH"
  export MSG_HOMES="$2"
  FROM_CHECKOUT=(--plugin-dir "$CHECKOUT/plugin" --add-dir "$MSG_HOMES" --setting-sources project,local)
}

# Creates the sandbox and points msg and git at it. PROOF_SANDBOX names one that is
# there already, for a proof that goes on in it.
proof_sandbox() {
  for program in claude jq git node; do
    command -v "$program" >/dev/null || { echo "proofs need $program on the PATH" >&2; exit 2; }
  done
  [[ -f "$CHECKOUT/dist/cli.js" ]] || { echo "run npm run build first" >&2; exit 2; }

  SANDBOX=${PROOF_SANDBOX:-$(mktemp -d "${TMPDIR:-/tmp}/msg-proof.XXXXXX")}
  mkdir -p "$SANDBOX/bin" "$SANDBOX/homes" "$SANDBOX/repos" "$SANDBOX/out"
  printf '#!/bin/sh\nexec node %q "$@"\n' "$CHECKOUT/dist/cli.js" > "$SANDBOX/bin/msg"
  chmod +x "$SANDBOX/bin/msg"
  printf '[user]\n\tname = Proof Runner\n\temail = proof@example.test\n[init]\n\tdefaultBranch = main\n' \
    > "$SANDBOX/gitconfig"

  use_checkout "$SANDBOX/bin" "$SANDBOX/homes"
  export GIT_CONFIG_GLOBAL="$SANDBOX/gitconfig"
  export GIT_CONFIG_NOSYSTEM=1
  echo "sandbox $SANDBOX"
}

# proof_repo <name>: a git repository with one commit, under $SANDBOX/repos.
proof_repo() {
  local repo="$SANDBOX/repos/$1"
  mkdir -p "$repo/src"
  git -C "$repo" init --quiet
  printf '{ "name": "%s", "private": true }\n' "$1" > "$repo/package.json"
  printf 'export const one = 1;\n' > "$repo/src/one.ts"
  git -C "$repo" add --all
  git -C "$repo" commit --quiet --message 'chore: start'
  echo "$repo"
}

# proof_session <name> <cwd> <max turns> <prompt> [allowed tool rule...]
# Runs one session and leaves its event stream in $SANDBOX/out/<name>.jsonl.
# PROOF_MODEL, PROOF_BUDGET, PROOF_TIMEOUT, PROOF_RESUME and PROOF_DENY change the
# model alias, the spend cap in dollars, the seconds allowed, the session to
# continue, and the rules of what is refused even when another rule allows it.
proof_session() {
  local name=$1 cwd=$2 turns=$3 prompt=$4
  shift 4
  local stream="$SANDBOX/out/$name.jsonl"
  local resume=()
  [[ -n "${PROOF_RESUME:-}" ]] && resume=(--resume "$PROOF_RESUME")
  local deny=()
  [[ -n "${PROOF_DENY:-}" ]] && deny=(--disallowedTools "$PROOF_DENY")

  (
    cd "$cwd"
    timeout "${PROOF_TIMEOUT:-570}" claude -p "$prompt" \
      "${FROM_CHECKOUT[@]}" --strict-mcp-config \
      --permission-mode dontAsk --permission-prompts none \
      --allowedTools "$@" \
      "${deny[@]}" \
      --model "${PROOF_MODEL:-sonnet}" --max-turns "$turns" \
      --max-budget-usd "${PROOF_BUDGET:-3}" "${resume[@]}" \
      --output-format stream-json --verbose --include-hook-events \
      > "$stream" 2> "$SANDBOX/out/$name.err"
  ) || echo "  session $name ended with exit $?"

  jq -r 'select(.type == "result")
    | "  session \(.session_id) · turns \(.num_turns) · $\(.total_cost_usd) · denied \(.permission_denials | length)"' \
    "$stream" || true
}

# The text a session ended with, and its id.
proof_result() { jq -r 'select(.type == "result") | .result' "$SANDBOX/out/$1.jsonl"; }
proof_session_id() { jq -r 'select(.type == "result") | .session_id' "$SANDBOX/out/$1.jsonl"; }

# What the hooks of one event printed in a session, stdout and stderr together.
proof_hook_output() {
  jq -r --arg event "$2" \
    'select(.type == "system" and .subtype == "hook_response" and .hook_event == $event)
     | .stdout + .stderr' "$SANDBOX/out/$1.jsonl"
}

# check <what it proves> <command...>: runs the command and counts the result.
check() {
  local what=$1
  shift
  if "$@" >/dev/null 2>&1; then
    PASSED=$((PASSED + 1))
    echo "  ok    $what"
  else
    FAILED=$((FAILED + 1))
    echo "  FAIL  $what"
  fi
}

proof_end() {
  echo "$PASSED passed, $FAILED failed — the sessions' streams are in $SANDBOX/out"
  [[ $FAILED -eq 0 ]]
}
