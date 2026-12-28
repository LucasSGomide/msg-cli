#!/usr/bin/env bash
# PreToolUse guard: block file-edit tools touching code — application source,
# libraries, tests, and build/manifest/config files — while the code repository
# is on its target branch. Documentation and planning edits are never guarded.
# `msg guard` decides: this script only reads the files from the hook's input and
# hands on what msg answers. Nothing is kept between two edits, so the answer
# follows the branch the repository is on, whoever created it.
# It acts only in a session started in a code repository registered with msg.
set -euo pipefail

# The plugin is on for the whole machine, so this must never break a session.
for program in jq git msg; do
  command -v "$program" >/dev/null || exit 0
done

# Input a hook would never hand over names no file, so it is let through.
input=$(cat)
read_input() { printf '%s' "$input" | jq -r "$1 // empty" 2>/dev/null; }
cwd=$(read_input '.cwd') || exit 0
cwd=${cwd:-$PWD}
file=$(read_input '.tool_input.file_path') || exit 0
patch=$(read_input '.tool_input.command') || exit 0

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

# A refusal is exit 1 with one `error:` line. Anything else, an msg from before
# `msg guard` included, lets the edit through.
code=0
answer=$(msg guard --root "$cwd" -- "${files[@]}" 2>&1 >/dev/null) || code=$?
[[ $code -eq 1 ]] || exit 0
# Node may write lines of its own first: a warning, a debugger's notice.
sentence=$(printf '%s\n' "$answer" | sed -n '/^error: /{s///p;q;}')
[[ -n "$sentence" ]] || exit 0

printf '%s\n' "$sentence" >&2
exit 2
