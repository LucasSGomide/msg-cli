# Sourced by both branch guard scripts. Ends the script when the guard has nothing
# to do in this session; otherwise leaves input, session, cwd, flags and repo, the
# root of the code repository, for the script that sourced it.

# The plugin is on for the whole machine, so this must never break a session.
for program in jq git msg; do
  command -v "$program" >/dev/null || exit 0
done

input=$(cat)
session=$(echo "$input" | jq -r '.session_id // empty' 2>/dev/null) || exit 0
[[ -z "$session" ]] && exit 0
cwd=$(echo "$input" | jq -r '.cwd // empty')
cwd=${cwd:-$PWD}

flags=/tmp/claude-branch-guard
known="$flags/${session}.repo"
if [[ ! -f "$known" ]]; then
  repo=''
  if project=$(msg where --root "$cwd" 2>/dev/null); then
    repo=$(git -C "$cwd" rev-parse --show-toplevel 2>/dev/null) || repo=''
    # Git prints a root with its symbolic links resolved, so compare the project the same way.
    project=$(cd "$project" && pwd -P)
    # The project lies inside the root when the session started in the home itself.
    [[ "$project/" == "$repo"/* ]] && repo=''
  fi
  mkdir -p "$flags"
  echo "$repo" > "$known"
fi
repo=$(<"$known")
[[ -n "$repo" ]] || exit 0
