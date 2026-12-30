#!/usr/bin/env bash
# A development session: Claude Code with the plugin of this checkout, where `msg` is
# the build of this checkout, on the homes of msg-dev. It takes the options and the
# prompt that `claude` takes, and starts in the folder it is run in.
#
# The user's settings are left out, because they load the stable plugin.
source "$(dirname -- "$(readlink -f -- "${BASH_SOURCE[0]}")")/../proofs/lib.sh"

# Refuses inside a real home, and when this checkout is not built.
"$CHECKOUT/scripts/msg-dev.mjs" --version >/dev/null

homes=${XDG_CACHE_HOME:-$HOME/.cache}/msg-dev/homes
# msg refuses the real homes by itself, and the plugin's guard asks it about each file
# Claude edits. These rules add the shell commands that Claude Code can read a path in.
# A program that writes by itself is beyond them: Claude asks before it runs one.
rules=()
for real in "$HOME/msg" "${MSG_HOMES:-$HOME/msg}"; do
  [[ -d $real && ! $real -ef $homes ]] || continue
  rules+=("Edit(/$(cd "$real" && pwd -P)/**)")
done
deny=$(jq --null-input --compact-output '{permissions: {deny: $ARGS.positional}}' --args "${rules[@]}")

use_checkout "$CHECKOUT/scripts/dev-bin" "$homes"
exec claude "${FROM_CHECKOUT[@]}" --settings "$deny" "$@"
