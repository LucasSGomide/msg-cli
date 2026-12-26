#!/usr/bin/env bash
# The plugin is on for the whole machine, so this must never break a session.
command -v jq >/dev/null || exit 0

if ! command -v msg >/dev/null; then
  echo '{"hookSpecificOutput": {"hookEventName": "SessionStart", "additionalContext": "The msg command is not on the PATH: run `make install-local` in the msg-cli repository to install it."}}'
  exit 0
fi

msg context --hook SessionStart --root "$(jq -r '.cwd // empty')"
exit 0
