#!/usr/bin/env bash
# Takes a sample project through the whole flow, in real sessions: a home, a new
# opinionated project, the plan of its first item, one small idea from its first
# sentence to its tasks, the build of the first item, and the build of the idea, cut
# off after a task or more and picked up in a new session. It takes about an hour and
# some fifteen dollars of usage. Nothing is deployed.
#
#   proofs/sample.sh                              every step, in a new sandbox
#   PROOF_SANDBOX=<folder> proofs/sample.sh build    some steps, in one that exists
#
# The steps: start, plan, idea, build, first, finish, look.
source "$(dirname -- "${BASH_SOURCE[0]}")/lib.sh"

proof_sandbox

# pnpm installs public packages. What it, npm and SST keep goes in the sandbox, and
# nothing here can sign in to AWS: there is no profile, no key and no metadata.
export TMPDIR="$SANDBOX/tmp" XDG_DATA_HOME="$SANDBOX/xdg/data" XDG_CACHE_HOME="$SANDBOX/xdg/cache"
export XDG_STATE_HOME="$SANDBOX/xdg/state" XDG_CONFIG_HOME="$SANDBOX/xdg/config"
export COREPACK_HOME="$SANDBOX/xdg/corepack" npm_config_cache="$SANDBOX/xdg/npm"
export AWS_CONFIG_FILE=/dev/null AWS_SHARED_CREDENTIALS_FILE=/dev/null AWS_EC2_METADATA_DISABLED=true
export SST_TELEMETRY_DISABLED=1 DO_NOT_TRACK=1
unset AWS_PROFILE AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY AWS_SESSION_TOKEN
mkdir -p "$TMPDIR" "$XDG_DATA_HOME" "$XDG_CACHE_HOME" "$XDG_STATE_HOME" "$XDG_CONFIG_HOME"

HOME_DIR="$MSG_HOMES/samplehome"
REPO="$SANDBOX/repos/lantern"
PROJECT="$HOME_DIR/lantern"
IDEA=${PROOF_IDEA:-"On the home page, show the version of the API that is running and since when, so that I can see at a glance which build I am looking at."}
ALONE="Nobody is here to answer: this run is unattended."

PLAN=("Read" "Glob" "Grep" "Skill" "Agent" "Edit(//$MSG_HOMES/**)" "Bash(msg *)")
BUILD=("Read" "Glob" "Grep" "Skill" "Agent" "Edit(//$REPO/**)" "Bash(msg *)" "Bash(pnpm *)" "Bash(node *)"
  "Bash(git diff *)" "Bash(git status *)" "Bash(git log *)" "Bash(git ls-files *)" "Bash(ls *)" "Bash(cat *)"
  "Bash(mkdir *)" "Bash(rm packages/*)" "Bash(rm scripts/*)" "Bash(rm $REPO/*)")
# Each rule starts with the command: one that only holds the words would also refuse
# a verdict whose evidence names the script.
export PROOF_DENY="Bash(sst *),Bash(pnpm sst deploy*),Bash(pnpm sst dev*),Bash(pnpm sst remove*),Bash(pnpm sst secret*),Bash(pnpm exec sst deploy*),Bash(pnpm exec sst dev*),Bash(pnpm stage:*),Bash(pnpm run stage:*)"
export PROOF_BUDGET=${PROOF_BUDGET:-40} PROOF_TIMEOUT=${PROOF_TIMEOUT:-5400}

in_repo() { (cd "$REPO" && msg "$@"); }
state_of() { jq -e "$2" "$PROJECT"/docs/roadmap/"$1"-*/state.json; }
due() { in_repo next "$1" --json | jq -r .step; }
refused() { ! (cd "$REPO" && "$@"); }
clean() { test -z "$(git -C "$1" status --porcelain)"; }
accepted() { jq -r '[.build.tasks // {} | .[] | select(.status == "accepted")] | length' "$PROJECT"/docs/roadmap/"$1"-*/state.json; }
stopped() { in_repo next "$1" --json | jq -e '.build.action == "stop"' >/dev/null; }

start() {
  echo "a home and a new project"
  (cd "$SANDBOX" && msg init samplehome --yes >/dev/null)
  (cd "$HOME_DIR" && msg new "$REPO" --start opinionated --parts both --no-auth --database none --yes >/dev/null)
  check "msg check passes on the new project" in_repo check
  check "item 01 waits for its tasks" test "$(due 01)" = tasks
}

plan() {
  echo "the tasks of item 01, which builds the repository"
  proof_session plan "$REPO" 90 "/msg:tasks 01 $ALONE" "${PLAN[@]}"
  check "the tasks are written and reviewed" state_of 01 '.steps.tasks.done and .steps.review.done'
  check "the build of item 01 is due" test "$(due 01)" = build
  echo "  tasks: $(ls "$PROJECT"/docs/tasks/01-*/[0-9]*.md | wc -l)"
}

idea() {
  echo "one small idea, from its first sentence to its tasks"
  proof_session idea "$REPO" 200 "/msg:feature $IDEA $ALONE" "${PLAN[@]}"
  check "every step up to the review is recorded" state_of 02 '[.steps.idea, .steps.design, .steps.validate, .steps.item, .steps.tasks, .steps.review] | all(.done)'
  check "it has a design page" test -s "$(echo "$PROJECT"/docs/roadmap/02-*/)design.html"
  check "the build of item 02 is due" test "$(due 02)" = build
  check "msg committed the plan in the home" clean "$HOME_DIR"
  check "no planning session wrote in the code repository" clean "$REPO"
}

# Several sessions, each with a limit on turns: every one after the first picks up
# the build where the last one ended.
build() {
  echo "the build of item 01"
  local n=0
  while [[ "$(due 01)" == build && $n -lt ${PROOF_SESSIONS:-8} ]]; do
    n=$((n + 1))
    proof_session "build-$n-$(date +%H%M)" "$REPO" 60 "/msg:build 01" "${BUILD[@]}"
    echo "  $(in_repo next 01 | sed -n 2,3p | tr '\n' ' ')"
    stopped 01 && break
  done
  check "item 01 is built" state_of 01 .steps.build.done
  check "main did not move" test "$(git -C "$REPO" rev-list --count main)" = 1
  check "nothing is left over in the code repository" clean "$REPO"
}

first() {
  echo "the first task of item 02, which waits for item 01"
  local built
  built=$(git -C "$REPO" for-each-ref --format='%(refname:short)' 'refs/heads/*/01-*')
  if [[ "$(git -C "$REPO" branch --show-current)" != feat/02-* ]]; then
    check "msg says what item 02 waits for" bash -c "cd '$REPO' && msg next 02 | grep -q 'waits for item 01'"
    check "and refuses to start its build" refused msg build 02
    # Bringing the branch to main is the person's own act. This script does it for them.
    git -C "$REPO" switch --quiet main
    git -C "$REPO" merge --quiet --no-ff --message "merge item 01" "$built"
    check "once main holds item 01, msg sees it" test "$(in_repo next 01 --json | jq -r .ship)" = shipped
  fi
  local n=0
  while [[ "$(accepted 02)" == 0 && $n -lt 3 ]]; do
    n=$((n + 1))
    proof_session "first-$n-$(date +%H%M)" "$REPO" 14 "/msg:build 02" "${BUILD[@]}"
    stopped 02 && break
  done
  check "the first task of item 02 is accepted" test "$(accepted 02)" -ge 1
  named() { git -C "$REPO" log --format=%B "main..$(git -C "$REPO" for-each-ref --format='%(refname:short)' 'refs/heads/feat/02-*')" | grep -q '^Task: 02/01'; }
  check "its commit names it" named
}

finish() {
  echo "the rest of item 02, in a new session"
  proof_session "finish-$(date +%H%M)" "$REPO" 40 "/msg:build 02" "${BUILD[@]}"
  check "item 02 is built" state_of 02 '.steps.build.done'
  check "nothing is left over in the code repository" clean "$REPO"
  check "nor in the home" clean "$HOME_DIR"
}

look() {
  echo "a fresh clone of it, checked by this script and by no model"
  local fresh="$SANDBOX/fresh"
  rm -rf "$fresh"
  git clone --quiet --branch "$(git -C "$REPO" branch --show-current)" "$REPO" "$fresh"
  for command in "pnpm install --frozen-lockfile" "pnpm typecheck" "pnpm lint" "pnpm format:check" "pnpm test" "pnpm build"; do
    check "$command" bash -c "cd '$fresh' && $command"
  done
  answers() {
    (cd "$fresh" && PORT=38555 timeout 15 node packages/api/dist/main.js >/dev/null 2>&1 &)
    curl --silent --fail --retry 10 --retry-connrefused --retry-delay 1 http://localhost:38555/health | grep -q '"status":"ok"'
  }
  check "the API answers GET /health" answers
}

for step in "${@:-start plan idea build first finish look}"; do
  for one in $step; do "$one"; done
done
proof_end
