#!/usr/bin/env bash
# The plugin is on for the whole machine, so this must never break a session.
command -v jq >/dev/null || exit 0
command -v msg >/dev/null || exit 0

cwd=$(jq -r '.cwd // empty')
lines=$(msg status --quiet --root "$cwd" 2>/dev/null) || exit 0
[ -n "$lines" ] || exit 0
project=$(msg where --root "$cwd" 2>/dev/null) || exit 0

# At the end of a session only stderr reaches the developer.
printf 'msg: half done in %s\n%s\n' "${project##*/}" "$lines" >&2
exit 0
