#!/usr/bin/env bash
# PostToolUse: once this session runs a branch-creating command — GitButler
# (`but branch new` / `but commit -b`) or plain git (`git checkout -b` /
# `git switch -c`) — mark the branch-guard flag so branch-guard-pre.sh stops
# blocking code edits. Neither tool is mandatory; either satisfies the "Branch
# first" rule of the session context, which `msg context` prints. Only a branch of
# the code repository the session started in counts.
#
# Addressing review comments is not new work and needs no new branch. When
# /msg:address-review goes to the branch of a pull request, that branch, and no
# other, is opened for this session.
set -euo pipefail

source "$(dirname -- "${BASH_SOURCE[0]}")/branch-guard-common.sh"
cmd=$(echo "$input" | jq -r '.tool_input.command // empty')

# Marks the flag when folder $1, taken from cwd, is in the code repository.
created_in() {
  local root
  root=$(git -C "$cwd" -C "$1" rev-parse --show-toplevel 2>/dev/null) || return 0
  if [[ "$root" == "$repo" ]]; then touch "$flags/${session}.created"; fi
}

if [[ "$cmd" =~ but[[:space:]]+(branch[[:space:]]+new|commit[[:space:]]+-b) ]]; then
  created_in .
fi

creates='git([[:space:]]+-C[[:space:]]+("[^"]*"|'"'[^']*'"'|[^[:space:]]+))?[[:space:]]+(checkout[[:space:]]+-b|switch[[:space:]]+-c)'
rest=$cmd
while [[ "$rest" =~ $creates ]]; do
  dir=${BASH_REMATCH[2]:-.}
  rest=${rest#*"${BASH_REMATCH[0]}"}
  case "$dir" in
    \"*\"|\'*\') dir=${dir:1:${#dir}-2} ;;
    "~"|"~/"*) dir=$HOME${dir:1} ;;
  esac
  created_in "$dir"
done

if [[ "$cmd" =~ review\.mjs[\"\']?[[:space:]]+(checkout|carry)[[:space:]] ]]; then
  # The script names the branch it left the session on. Believe it only when git agrees.
  named=$(echo "$input" | jq -r '.tool_response | .. | strings' \
    | sed -nE 's/^Feedback branch: (.+)$/\1/p' | tail -n 1)
  current=$(git -C "$cwd" symbolic-ref --short -q HEAD || true)
  if [[ -n "$named" && "$named" == "$current" ]]; then
    echo "$current" >> "$flags/${session}.feedback"
  fi
fi

exit 0
