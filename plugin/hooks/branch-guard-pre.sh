#!/usr/bin/env bash
# PreToolUse guard: block file-edit tools touching code — application source,
# libraries, tests, and build/manifest/config files — until this session has
# created a dedicated branch (GitButler if set up in the repo, else plain git).
# Documentation and planning edits are never guarded. branch-guard-post.sh sets
# the per-session flag once a branch-creating command runs. See CLAUDE.md
# "Branch-first for implementation work". Addressing review comments with
# /msg:address-review needs no new branch: it may edit on the pull request's own.
set -euo pipefail

input=$(cat)
file=$(echo "$input" | jq -r '.tool_input.file_path // empty')
patch=$(echo "$input" | jq -r '.tool_input.command // empty')
session=$(echo "$input" | jq -r '.session_id // empty')

# Claude supplies one file_path. Codex's apply_patch supplies the whole patch
# in tool_input.command, so read every file header without trusting prose in the
# patch body as a path.
files=()
if [[ -n "$file" ]]; then
  files+=("$file")
elif [[ -n "$patch" ]]; then
  while IFS= read -r path; do
    [[ -n "$path" ]] && files+=("$path")
  done < <(
    printf '%s\n' "$patch" \
      | sed -nE -e 's/^\*\*\* (Add|Update|Delete) File: //p' -e 's/^\*\*\* Move to: //p'
  )
fi

[[ ${#files[@]} -eq 0 ]] && exit 0

# What counts as code. Kept deliberately small and readable — a path segment
# under a source/test tree, or a build/manifest/config file by name.
guarded=0
for file in "${files[@]}"; do
  base=$(basename -- "$file")
  case "/${file#/}" in
    */src/*|*/lib/*|*/app/*|*/test/*|*/tests/*) guarded=1 ;;
  esac
  case "$base" in
    package.json|package-lock.json|pnpm-lock.yaml|yarn.lock|Makefile) guarded=1 ;;
    *.config.*) guarded=1 ;;
  esac
done

[[ $guarded -eq 0 ]] && exit 0

flag="/tmp/claude-branch-guard/${session}.created"
if [[ -f "$flag" ]]; then
  exit 0
fi

# The branches of the pull requests whose review comments this session addresses.
feedback="/tmp/claude-branch-guard/${session}.feedback"
if [[ -f "$feedback" ]]; then
  cwd=$(echo "$input" | jq -r '.cwd // empty')
  current=$(git -C "${cwd:-.}" symbolic-ref --short -q HEAD || true)
  [[ -n "$current" ]] && grep -qxF -- "$current" "$feedback" && exit 0
fi

echo "Create a dedicated branch before the first code edit of an implementation (CLAUDE.md \"Branch-first for implementation work\") — GitButler if set up in this repo (\`but branch new\` or \`but commit -b <branch> -m \"...\" <id>\`), else plain git (\`git checkout -b <branch>\`), then retry. Documentation and planning edits don't need a branch." >&2
exit 2
