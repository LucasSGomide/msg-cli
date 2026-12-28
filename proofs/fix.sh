#!/usr/bin/env bash
# Proves /msg:fix and /msg:hotfix in real sessions. This script builds a small item
# by itself, with a bug that its tests do not see. One session is told what is wrong
# and repairs it on the item's branch. Then the item ships, and another session
# repairs a bug that was on the target branch from the start. It checks the state, the
# commits and the code, never what a model said.
source "$(dirname -- "${BASH_SOURCE[0]}")/lib.sh"

proof_sandbox
export TMPDIR="$SANDBOX/tmp"
mkdir -p "$TMPDIR"

(cd "$SANDBOX" && msg init proofhome --yes >/dev/null)
HOME_DIR="$MSG_HOMES/proofhome"
REPO=$(proof_repo clock)
rm "$REPO/src/one.ts"
printf '{ "name": "clock", "private": true, "type": "module", "scripts": { "test": "node --test" } }\n' > "$REPO/package.json"
mkdir -p "$REPO/test"
# The bug that ships: Sunday is day 0 here, and day 7 has no name.
printf "const NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];\n\n/** The name of a day of the week. Sunday is day 0, and day 7 as well. */\nexport const dayName = (day) => NAMES[day];\n" > "$REPO/src/day-name.js"
printf "import assert from 'node:assert/strict';\nimport { test } from 'node:test';\n\nimport { dayName } from '../src/day-name.js';\n\ntest('day 1 is Monday', () => {\n  assert.equal(dayName(1), 'Monday');\n});\n" > "$REPO/test/day-name.test.js"
git -C "$REPO" add --all
git -C "$REPO" commit --quiet --message 'chore: a small module with its test'
(cd "$HOME_DIR" && msg link "$REPO" --yes >/dev/null)
PROJECT="$HOME_DIR/clock"
in_repo() { (cd "$REPO" && msg "$@"); }
section() { # section <file> <heading> <text>: writes the text under a heading
  HEADING="## $2" TEXT=$3 perl -0pi -e 's/^\Q$ENV{HEADING}\E\n/$ENV{HEADING}\n\n$ENV{TEXT}\n/m' "$1"
}

echo "an item, planned and built by this script"
sed -i 's/^build:.*$/build:\n  checks: npm test\n  test: node --test/' "$PROJECT/project.yml"
git -C "$HOME_DIR" commit --quiet --all --message 'chore: name the checks of clock'
in_repo item new "Show a time a person can read" >/dev/null
DOC=$(echo "$PROJECT"/docs/roadmap/01-*/README.md)
section "$DOC" "Problem" "The clock module gives a time in seconds only. A person who reads 3900 has to work out what it means."
section "$DOC" "User needs" "- **UN1** As a person who reads a time, I need it in hours and minutes, so that I understand it at once."
section "$DOC" "Requirements" "- **FR1** (UN1) A number of seconds is written as hours and minutes: 3900 gives \`1h 05m\`, and 300 gives \`5m\`."
section "$DOC" "Out of scope" "- Days, and seconds that do not make a whole minute."
in_repo done 01 idea >/dev/null
in_repo done 01 design --none "The item has no screen." >/dev/null
section "$DOC" "Rules" "The standards docs of this project hold no rule yet."
section "$DOC" "Work" "- \`src/format-time.js\` exports \`formatTime(seconds)\`."
in_repo done 01 item >/dev/null
TASK=$(in_repo task new 01 "Write seconds as hours and minutes")
section "$TASK" "Context" "This task writes a number of seconds for a person to read."
section "$TASK" "Acceptance criteria" "- [ ] (FR1) \`formatTime(3900)\` gives \`1h 05m\`, and \`formatTime(300)\` gives \`5m\`."
section "$TASK" "References" "- \`src/day-name.js\`, \`test/day-name.test.js\`: how a module and its test look here."
in_repo done 01 tasks >/dev/null
in_repo done 01 review --summary "written by the proof, no change" >/dev/null
in_repo build 01 >/dev/null
# The bug in the item: ten hours count as none.
printf 'export const formatTime = (seconds) => {\n  const hours = Math.floor((seconds %% 36000) / 3600);\n  const minutes = Math.floor((seconds %% 3600) / 60);\n  return hours === 0 ? `${minutes}m` : `${hours}h ${String(minutes).padStart(2, "0")}m`;\n};\n' > "$REPO/src/format-time.js"
printf "import assert from 'node:assert/strict';\nimport { test } from 'node:test';\n\nimport { formatTime } from '../src/format-time.js';\n\ntest('a time is written in hours and minutes', () => {\n  assert.equal(formatTime(3900), '1h 05m');\n  assert.equal(formatTime(300), '5m');\n});\n" > "$REPO/test/format-time.test.js"
in_repo build 01 --done implement >/dev/null
in_repo build 01 --verdict '{"criteria":[{"n":1,"verdict":"met","evidence":"written by the proof"}],"findings":[],"extras":[]}' >/dev/null
in_repo build 01 --done verify >/dev/null
STATE=$(echo "$PROJECT"/docs/roadmap/01-*/state.json)
state() { jq -e "$1" "$STATE"; }
check "item 01 is built" state .steps.build.done
BRANCH=$(git -C "$REPO" branch --show-current)
time_of() { (cd "$REPO" && node --input-type=module -e "import { formatTime } from './src/format-time.js'; console.log(formatTime($1))"); }
check "and has the bug" test "$(time_of 36300)" = "5m"

RULES=("Read" "Glob" "Grep" "Skill" "Agent" "Edit(//$REPO/**)" "Edit(//$MSG_HOMES/**)" "Bash(msg *)" "Bash(node *)" "Bash(npm test *)"
  "Bash(npm test)" "Bash(git diff *)" "Bash(git status *)" "Bash(git log *)" "Bash(git remote)" "Bash(git branch --show-current)" "Bash(ls *)" "Bash(cat *)")
ALONE="Nobody is here to answer: this run is unattended."
export PROOF_BUDGET=${PROOF_BUDGET:-6} PROOF_TIMEOUT=${PROOF_TIMEOUT:-1500}
clean() { test -z "$(git -C "$REPO" status --porcelain)$(git -C "$REPO" stash list)$(git -C "$HOME_DIR" status --porcelain)"; }
no_git_by_hand() {
  ! jq -r 'select(.type == "assistant") | .message.content[]? | select(.type == "tool_use" and .name == "Bash") | .input.command' \
    "$SANDBOX/out/$1.jsonl" | grep -Eq 'git (-C [^ ]+ )?(commit|add|stash|checkout|switch|reset|merge|push)'
}

echo "a fix, on the branch of the item"
branches=$(git -C "$REPO" branch --format='%(refname:short)' | wc -l)
proof_session fix "$REPO" 60 "/msg:fix 01 formatTime(36300) gives 5m. It should give 10h 05m. $ALONE" "${RULES[@]}"
FIX=$(echo "$PROJECT"/docs/tasks/01-*/02-*.md)
check "the fix is task 02 of the item" grep -q '\*\*Kind:\*\* fix' "$FIX"
check "its criteria are ticked" test -z "$(grep '^- \[ \]' "$FIX")"
check "its test was seen to fail without the repair" state '.build.tasks["02"].red.files | length > 0'
check "msg committed it on the item's own branch" test "$(git -C "$REPO" log -1 --format=%B "$BRANCH" | grep '^Task: ')" = "Task: 01/02"
check "and made no new branch" test "$(git -C "$REPO" branch --format='%(refname:short)' | wc -l)" = "$branches"
check "ten hours are written" test "$(time_of 36300)" = "10h 05m"
check "and one hour still is" test "$(time_of 3900)" = "1h 05m"
check "nothing is left over" clean
check "the session changed no git state by hand" no_git_by_hand fix

echo "the item ships"
git -C "$REPO" switch --quiet main
git -C "$REPO" merge --quiet --no-ff --message "merge item 01" "$BRANCH"
not_listed() { ! in_repo status | grep -q '^01 '; }
check "msg sees it without being told" not_listed
MAIN=$(git -C "$REPO" rev-parse main)

echo "a hotfix, from the target branch"
proof_session hotfix "$REPO" 70 "/msg:hotfix dayName(7) gives undefined. It should give Sunday, as the comment on the function says. $ALONE" "${RULES[@]}"
HOT=$(echo "$PROJECT"/docs/roadmap/02-*/README.md)
check "it is roadmap item 02, of the kind hotfix" grep -q '\*\*Kind:\*\* hotfix' "$HOT"
check "its branch starts at the target branch" test "$(git -C "$REPO" merge-base main "$(git -C "$REPO" branch --show-current)")" = "$MAIN"
check "the branch is named hotfix/02-…" bash -c "[[ '$(git -C "$REPO" branch --show-current)' == hotfix/02-* ]]"
check "it is built" jq -e .steps.build.done "$(dirname "$HOT")/state.json"
check "its test was seen to fail without the repair" jq -e '.build.tasks["01"].red.files | length > 0' "$(dirname "$HOT")/state.json"
day_seven() { (cd "$REPO" && node --input-type=module -e "import { dayName } from './src/day-name.js'; console.log(dayName(7))"); }
check "day 7 is Sunday" test "$(day_seven)" = Sunday
check "with nobody to answer, main did not move" test "$(git -C "$REPO" rev-parse main)" = "$MAIN"
check "nothing is left over" clean
check "the session changed no git state by hand" no_git_by_hand hotfix

echo "the person merges it"
check "msg ship --merge brings it to main" in_repo ship 02 --merge
check "main holds the repair" test "$(git -C "$REPO" branch --show-current) $(day_seven)" = "main Sunday"
check "the hotfix is recorded as shipped, and no longer open" bash -c "! (cd '$REPO' && msg status) | grep -q '^02 '"

proof_end
