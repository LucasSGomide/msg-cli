#!/usr/bin/env bash
# Proves the build in real sessions. An item with two small tasks is planned by
# this script, with no session. Then /msg:build is cut off part way, and a new
# session finishes it. It checks the state, the commits and the code, never what
# a model said. The project needs nothing from the network: its tests run with
# `node --test`.
source "$(dirname -- "${BASH_SOURCE[0]}")/lib.sh"

proof_sandbox
# The prompt files msg writes for an agent go in the sandbox too.
export TMPDIR="$SANDBOX/tmp"
mkdir -p "$TMPDIR"

(cd "$SANDBOX" && msg init proofhome --yes >/dev/null)
HOME_DIR="$MSG_HOMES/proofhome"
REPO=$(proof_repo clock)
rm "$REPO/src/one.ts"
printf '{ "name": "clock", "private": true, "type": "module", "scripts": { "test": "node --test" } }\n' > "$REPO/package.json"
mkdir -p "$REPO/test"
printf 'export const seconds = (minutes) => minutes * 60;\n' > "$REPO/src/seconds.js"
printf "import assert from 'node:assert/strict';\nimport { test } from 'node:test';\n\nimport { seconds } from '../src/seconds.js';\n\ntest('a minute is sixty seconds', () => {\n  assert.equal(seconds(2), 120);\n});\n" > "$REPO/test/seconds.test.js"
git -C "$REPO" add --all
git -C "$REPO" commit --quiet --message 'chore: a small module with its test'
(cd "$HOME_DIR" && msg link "$REPO" --yes >/dev/null)
PROJECT="$HOME_DIR/clock"
MAIN=$(git -C "$REPO" rev-parse main)
in_repo() { (cd "$REPO" && msg "$@"); }

echo "the plan, written by this script"
sed -i 's/^build:.*$/build:\n  checks: npm test\n  test: node --test/' "$PROJECT/project.yml"
git -C "$HOME_DIR" commit --quiet --all --message 'chore: name the checks of clock'
check "msg check reads the build block" in_repo check
in_repo item new "Show a time a person can read" >/dev/null
DOC=$(echo "$PROJECT"/docs/roadmap/01-*/README.md)
section() { # section <file> <heading> <text>: writes the text under a heading
  HEADING="## $2" TEXT=$3 perl -0pi -e 's/^\Q$ENV{HEADING}\E\n/$ENV{HEADING}\n\n$ENV{TEXT}\n/m' "$1"
}
section "$DOC" "Problem" "The clock module gives a time in seconds only. A person who reads 3900 has to work out what it means."
section "$DOC" "User needs" "- **UN1** As a person who reads a time, I need it in hours and minutes, so that I understand it at once."
section "$DOC" "Requirements" "- **FR1** (UN1) A number of seconds is written as hours and minutes: 3900 gives \`1h 05m\`, and 300 gives \`5m\`.
- **FR2** (UN1) A command prints the time written that way for the number of seconds it is given.
- **FR3** (UN1) The command says what is wrong and exits 1 when it is given no whole number."
section "$DOC" "Out of scope" "- Days, and seconds that do not make a whole minute."
in_repo done 01 idea >/dev/null
in_repo done 01 design --none "The item has no screen." >/dev/null
section "$DOC" "Rules" "The standards docs of this project hold no rule yet."
section "$DOC" "Work" "- \`src/format-time.js\` exports \`formatTime(seconds)\`.
- \`src/cli.js\` reads its first argument and prints what \`formatTime\` gives.

After the build:

- Run \`node src/cli.js 3900\` once and read the answer."
in_repo done 01 item >/dev/null
task() { in_repo task new 01 "$@"; } # prints the path of the file it made
ONE=$(task "Write seconds as hours and minutes" --tier light)
section "$ONE" "Context" "\`src/seconds.js\` turns minutes into seconds. This task adds the way back, for a person to read. Seconds that do not make a whole minute are left out."
section "$ONE" "Acceptance criteria" "- [ ] (FR1) \`formatTime(3900)\` gives \`1h 05m\`: the minutes have two digits after an hour.
- [ ] (FR1) \`formatTime(300)\` gives \`5m\`: there is no hour to show."
section "$ONE" "References" "- \`src/seconds.js\`, \`test/seconds.test.js\`: how a module and its test look here."
TWO=$(task "Print a time from the command line" --depends-on 01)
section "$TWO" "Context" "A person has no way to use \`formatTime\` yet. This task adds the command \`node src/cli.js <seconds>\`."
section "$TWO" "Acceptance criteria" "- [ ] (FR2) \`node src/cli.js 3900\` prints \`1h 05m\` and exits 0.
- [ ] (FR3) \`node src/cli.js soon\` prints one line on stderr that names \`soon\`, and exits 1."
section "$TWO" "References" "- \`src/format-time.js\`: the function this command prints."
in_repo done 01 tasks >/dev/null
in_repo done 01 review --summary "written by the proof, no change" >/dev/null
due() { in_repo next 01 --json | jq -r .step; }
check "the build is due" test "$(due)" = build

STATE=$(echo "$PROJECT"/docs/roadmap/01-*/state.json)
state() { jq -e "$1" "$STATE"; }
RULES=("Read" "Glob" "Grep" "Skill" "Agent" "Edit(//$REPO/**)" "Bash(msg *)" "Bash(node *)" "Bash(npm test *)" "Bash(npm test)"
  "Bash(git diff *)" "Bash(git status *)" "Bash(git log *)" "Bash(ls *)" "Bash(cat *)")
export PROOF_BUDGET=${PROOF_BUDGET:-6} PROOF_TIMEOUT=${PROOF_TIMEOUT:-1500}

echo "a build that is cut off"
proof_session build-cut "$REPO" "${PROOF_CUT:-7}" "/msg:build 01" "${RULES[@]}"
check "msg started the item's branch" test "$(git -C "$REPO" branch --show-current)" = "$(basename "$(dirname "$DOC")" | sed 's|^|feat/|')"
unfinished() { state '.build.started and (.steps.build | not)'; }
check "the build is under way and not done" unfinished
echo "  cut off at: $(in_repo next 01 | sed -n 2p)"
before=$(jq -c '[.build.tasks // {} | to_entries[] | select(.value.commit) | {(.key): .value.commit}] | add // {}' "$STATE")

echo "a new session finishes it"
proof_session build-resume "$REPO" 80 "/msg:build 01" "${RULES[@]}"
check "the build is recorded as done" state .steps.build.done
kept() { jq -e --argjson before "$before" '.build.tasks as $now | $before | to_entries | all(.[]; $now[.key].commit == .value)' "$STATE"; }
check "a task the first session finished was not built again" kept
check "each task was seen to fail without its change" state '[.build.tasks[] | .red.files | length > 0] | length == 2 and all'
check "each task was judged by a verifier, one line a criterion" state '[.build.tasks[] | .attempts[-1].verdict.criteria | length] == [2, 2]'
check "every criterion is ticked" test -z "$(grep -h '^- \[ \]' "$ONE" "$TWO")"
check "the code repository has one commit for each task" \
  test "$(git -C "$REPO" log --format=%B "$MAIN"..HEAD | grep '^Task: ' | sort | tr '\n' ' ')" = "Task: 01/01 Task: 01/02 "
check "nothing is left over in the code repository" test -z "$(git -C "$REPO" status --porcelain)$(git -C "$REPO" stash list)"
check "nothing is left over in the home" test -z "$(git -C "$HOME_DIR" status --porcelain)"
check "main did not move" test "$(git -C "$REPO" rev-parse main)" = "$MAIN"
no_git_by_hand() {
  ! jq -r 'select(.type == "assistant") | .message.content[]? | select(.type == "tool_use" and .name == "Bash") | .input.command' \
    "$SANDBOX"/out/build-*.jsonl | grep -Eq 'git (-C [^ ]+ )?(commit|add|stash|checkout|switch|reset|merge|push)'
}
check "no session and no agent changed git by hand" no_git_by_hand

echo "the code does what the item asks"
check "the tests pass" bash -c "cd '$REPO' && node --test"
check "3900 prints 1h 05m" test "$(cd "$REPO" && node src/cli.js 3900)" = "1h 05m"
refuses_soon() { local err; err=$(cd "$REPO" && node src/cli.js soon 2>&1 >/dev/null) && return 1; [[ "$err" == *soon* ]]; }
check "a word is refused with exit 1" refuses_soon

proof_end
