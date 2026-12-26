#!/usr/bin/env bash
# The plugin is on for the whole machine, so this must never break a session.
command -v jq >/dev/null || exit 0
command -v msg >/dev/null || exit 0

msg context --hook SubagentStart --root "$(jq -r '.cwd // empty')"
exit 0
