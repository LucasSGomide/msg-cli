#!/usr/bin/env bash
# PreToolUse guard: block file-edit tools touching code — application source,
# libraries, tests, and build/manifest/config files — until this session has
# created a dedicated branch (GitButler if set up in the repo, else plain git).
# Documentation and planning edits are never guarded. branch-guard-post.sh sets
# the per-session flag once a branch-creating command runs. See the "Branch first"
# rule of the session context, which `msg context` prints. Addressing review comments
# with /msg:address-review needs no new branch: it may edit on the pull request's own.
# It acts only in a session started in a code repository registered with msg.
set -euo pipefail

source "$(dirname -- "${BASH_SOURCE[0]}")/branch-guard-common.sh"
file=$(echo "$input" | jq -r '.tool_input.file_path // empty')
patch=$(echo "$input" | jq -r '.tool_input.command // empty')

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
# under a source/test tree, or a build/manifest/config file by name. Both are
# judged from the root of the code repository; a file outside it is never code.
guarded=0
for file in "${files[@]}"; do
  [[ "$file" == /* ]] || file="$cwd/$file"
  # The file may be new, in a folder that is new too. Git, asked from the nearest folder
  # that exists, also tells apart a worktree or another repository kept inside this one.
  dir=${file%/*}
  while [[ ! -d "$dir/" && "$dir" == */* ]]; do dir=${dir%/*}; done
  found=$(git -C "$dir/" rev-parse --show-prefix --show-toplevel 2>/dev/null) || continue
  [[ "${found#*$'\n'}" == "$repo" ]] || continue
  path="${found%%$'\n'*}${file#"$dir"/}"
  base=$(basename -- "$path")
  case "/$path" in
    */src/*|*/lib/*|*/app/*|*/test/*|*/tests/*) guarded=1 ;;
  esac
  case "$base" in
    package.json|package-lock.json|pnpm-lock.yaml|yarn.lock|Makefile) guarded=1 ;;
    *.config.*) guarded=1 ;;
  esac
done

[[ $guarded -eq 0 ]] && exit 0

flag="$flags/${session}.created"
if [[ -f "$flag" ]]; then
  exit 0
fi

# The branches of the pull requests whose review comments this session addresses.
feedback="$flags/${session}.feedback"
if [[ -f "$feedback" ]]; then
  current=$(git -C "$cwd" symbolic-ref --short -q HEAD || true)
  [[ -n "$current" ]] && grep -qxF -- "$current" "$feedback" && exit 0
fi

echo "Create a dedicated branch in the code repository $repo before the first code edit of an implementation (the \"Branch first\" rule of the session context, which \`msg context\` prints) — GitButler if set up in this repo (\`but branch new\` or \`but commit -b <branch> -m \"...\" <id>\`), else plain git (\`git checkout -b <branch>\`), then retry. Documentation and planning edits don't need a branch." >&2
exit 2
