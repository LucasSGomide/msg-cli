#!/usr/bin/env bash
# PostToolUse: once this session runs a branch-creating command — GitButler
# (`but branch new` / `but commit -b`) or plain git (`git checkout -b` /
# `git switch -c`) — mark the branch-guard flag so branch-guard-pre.sh stops
# blocking code edits. Neither tool is mandatory; either satisfies the gate.
#
# Addressing review comments is not new work and needs no new branch. When
# /msg:address-review goes to the branch of a pull request, that branch, and no
# other, is opened for this session.
set -euo pipefail

input=$(cat)
cmd=$(echo "$input" | jq -r '.tool_input.command // empty')
session=$(echo "$input" | jq -r '.session_id // empty')

[[ -z "$session" ]] && exit 0

if [[ "$cmd" =~ but[[:space:]]+(branch[[:space:]]+new|commit[[:space:]]+-b) ]] \
  || [[ "$cmd" =~ git[[:space:]]+(checkout[[:space:]]+-b|switch[[:space:]]+-c) ]]; then
  mkdir -p /tmp/claude-branch-guard
  touch "/tmp/claude-branch-guard/${session}.created"
fi

if [[ "$cmd" =~ review\.mjs[\"\']?[[:space:]]+(checkout|carry)[[:space:]] ]]; then
  # The script names the branch it left the session on. Believe it only when git agrees.
  cwd=$(echo "$input" | jq -r '.cwd // empty')
  named=$(echo "$input" | jq -r '.tool_response | .. | strings' \
    | sed -nE 's/^Feedback branch: (.+)$/\1/p' | tail -n 1)
  current=$(git -C "${cwd:-.}" symbolic-ref --short -q HEAD || true)
  if [[ -n "$named" && "$named" == "$current" ]]; then
    mkdir -p /tmp/claude-branch-guard
    echo "$current" >> "/tmp/claude-branch-guard/${session}.feedback"
  fi
fi

exit 0
