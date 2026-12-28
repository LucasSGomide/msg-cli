#!/usr/bin/env bash
# Proves the planning skills in real sessions. Each step runs alone, one session
# a step: idea, design, item, tasks. Then /msg:feature is cut off part way and a
# new session picks it up. Nobody answers a question, so each session is told
# that it runs unattended. It checks the state msg recorded, never the wording.
source "$(dirname -- "${BASH_SOURCE[0]}")/lib.sh"

proof_sandbox

(cd "$SANDBOX" && msg init proofhome --yes >/dev/null)
HOME_DIR="$MSG_HOMES/proofhome"
REPO="$SANDBOX/repos/notes"
(cd "$HOME_DIR" && msg new "$REPO" --start opinionated --parts both --no-auth --database none --yes >/dev/null)
PROJECT="$HOME_DIR/notes"

ALONE="Nobody is here to answer: this run is unattended."
RULES=("Read" "Glob" "Grep" "Skill" "Agent" "Edit(//$MSG_HOMES/**)" "Bash(msg *)")
export PROOF_BUDGET=${PROOF_BUDGET:-6} PROOF_TIMEOUT=${PROOF_TIMEOUT:-1500}

folder_of() { echo "$PROJECT"/docs/roadmap/"$1"-*; }
state_of() { jq -e "$2" "$(folder_of "$1")/state.json"; }
step_of() { (cd "$REPO" && msg next "$1" --json) | jq -r .step; }
home_clean() { test -z "$(git -C "$HOME_DIR" status --porcelain)"; }
repo_untouched() { test -z "$(git -C "$REPO" status --porcelain)"; }
spawned() {
  jq -e -s --arg type "$2" 'any(.[]; .type == "assistant"
    and any(.message.content[]?; .type == "tool_use" and .input.subagent_type == $type))' \
    "$SANDBOX/out/$1.jsonl"
}

echo "the idea step, alone"
proof_session idea "$REPO" 40 \
  "/msg:idea Show the version of the app in the footer of every page. $ALONE" "${RULES[@]}"
check "item 02 is open and its idea is recorded" state_of 02 .steps.idea.done
check "it has a user need and a requirement, by id" grep -q '^- \*\*FR1\*\* (UN' "$(folder_of 02)/README.md"
check "the design is due next" test "$(step_of 02)" = design
check "msg committed it in the home" home_clean

echo "the design step, alone"
proof_session design "$REPO" 50 "/msg:design 02 $ALONE" "${RULES[@]}"
check "a design page is in the item's folder" test -s "$(folder_of 02)/design.html"
check "the design is recorded as that page" state_of 02 '.steps.design.file == "design.html"'
check "its validation is recorded with the page's hash" state_of 02 .steps.validate.hash
check "the item step is due next" test "$(step_of 02)" = item
check "msg committed it in the home" home_clean

echo "the item step, alone"
proof_session item "$REPO" 50 "/msg:item 02 $ALONE" "${RULES[@]}"
check "the item step is recorded" state_of 02 .steps.item.done
check "its rules cite the standards docs by id" grep -Eq '\b[NASD]-[0-9]+' <(sed -n '/^## Rules/,/^## Work/p' "$(folder_of 02)/README.md")
check "the tasks are due next" test "$(step_of 02)" = tasks

echo "the tasks step, alone"
proof_session tasks "$REPO" 70 "/msg:tasks 02 $ALONE" "${RULES[@]}"
check "task files are written" test -n "$(ls "$PROJECT"/docs/tasks/02-*/[0-9]*.md 2>/dev/null)"
check "the tasks step is recorded" state_of 02 .steps.tasks.done
check "a fresh agent reviewed them" spawned tasks msg:breakdown-reviewer
check "the review is recorded" state_of 02 .steps.review.summary
check "the build is due next" test "$(step_of 02)" = build
check "msg committed it in the home" home_clean

echo "the whole flow, cut off and picked up"
proof_session feature-cut "$REPO" 14 \
  "/msg:feature Let a visitor switch the pages between a light and a dark theme. $ALONE" "${RULES[@]}"
cut_at=$(step_of 03 2>/dev/null || echo none)
echo "  cut off at the step: $cut_at"
mid_way() { [[ "$cut_at" =~ ^(idea|design|validate|item|tasks|review)$ ]]; }
check "the session was cut off before the plan was whole" mid_way
recorded_before=$(jq -c '.steps | map_values(.done)' "$(folder_of 03)/state.json" 2>/dev/null || echo '{}')
proof_session feature-resume "$REPO" 150 "/msg:feature 03 $ALONE" "${RULES[@]}"
check "a new session takes it to the build" test "$(step_of 03)" = build
kept() { jq -e --argjson before "$recorded_before" '.steps as $now | $before | to_entries | all(.[]; $now[.key].done == .value)' "$(folder_of 03)/state.json"; }
check "and repeats no step the first one recorded" kept
check "msg committed it in the home" home_clean

echo "everywhere"
check "no session wrote in the code repository" repo_untouched
check "every commit in the home is the home's own" test "$(git -C "$HOME_DIR" log --format=%ae | sort -u)" = "proof@example.test"

proof_end
