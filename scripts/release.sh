#!/usr/bin/env bash
# Makes a version of msg the stable one, which every project on this machine uses.
#
#   release.sh release            tags the version on main and makes it stable
#   release.sh stable <version>   makes a version that was released stable again
#   release.sh may-link           refuses when this machine runs a stable msg
#
# The stable copy is a clone of this repository, checked out at the tag of a release.
# The `msg` command and the marketplace of the plugin both point at its folder. A
# version is cloned, built and checked beside that folder, and only then takes its
# place. Whatever fails after that puts everything back.
#
# MSG_STABLE names another folder for the stable copy.
set -euo pipefail

CHECKOUT=$(cd "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)
STABLE=${MSG_STABLE:-${XDG_DATA_HOME:-$HOME/.local/share}/msg-cli}
[[ $STABLE == /* ]] || STABLE=$PWD/$STABLE
PACKAGE=@lucas-gomide/msg-cli
MARKETPLACE=msg-cli
PLUGIN=msg@$MARKETPLACE

STARTED=     # set once there is something to put back
NEXT=        # where the version is built
OLD=         # where the version before it waits
SWAPPING=    # set once the two may have moved
NEW_TAG=     # the tag this run made
CONFIGS=()   # the configuration folders of Claude Code that have the plugin
SOURCES=()   # where the marketplace of each one pointed before this run
TOUCHED=0    # how many of them this run may have changed
LINKS=()     # the npm links this run changed, and what each one held
TARGETS=()

refuse() {
  echo "error: $1" >&2
  exit 1
}

# --- before anything changes

check_place() {
  [[ ! $CHECKOUT -ef $STABLE ]] ||
    refuse "$CHECKOUT is the stable copy — run this in the checkout you develop msg in"
  [[ $STABLE != "$CHECKOUT"/* ]] || refuse "$STABLE is inside this checkout — set MSG_STABLE to a folder outside it"
  [[ -e $STABLE ]] || return 0
  # It is replaced as a whole, so it may hold nothing but a release.
  { [[ -e $STABLE/.git && $(node -p 'require(process.argv[1]).name' "$STABLE/package.json") == "$PACKAGE" ]] &&
    git -C "$STABLE" describe --exact-match --tags HEAD &&
    [[ -z $(git -C "$STABLE" status --porcelain) ]]; } >/dev/null 2>&1 ||
    refuse "$STABLE is not a release of msg as it was made — move it away, or set MSG_STABLE to another folder"
}

check_machine() {
  local program on_path
  for program in git node npm jq claude; do
    command -v "$program" >/dev/null || refuse "a release needs $program on the PATH"
  done
  check_place

  PREFIX=$(npm prefix -g)
  on_path=$(command -v msg || true)
  [[ -z $on_path || $(dirname -- "$on_path") -ef $PREFIX/bin ]] ||
    refuse "msg on the PATH is $on_path, and npm installs it as $PREFIX/bin/msg — run this where msg is the one npm installed"

  find_configs
}

# A person can have a configuration folder for each account, and `claude plugin` acts on
# one. A folder that was missed would stay on the plugin of this checkout, and nobody
# would notice. So every folder that has the plugin is found, and all of them move.
find_configs() {
  local folder known source
  for folder in "${CLAUDE_CONFIG_DIR:-}" "$HOME/.claude" "$HOME"/.claude-*; do
    # Read from its file, so that nothing starts Claude Code in a folder without msg.
    grep -qsF "\"$PLUGIN\"" "$folder/plugins/installed_plugins.json" || continue
    for known in ${CONFIGS[@]+"${CONFIGS[@]}"}; do
      [[ ! $folder -ef $known ]] || continue 2
    done
    source=$(claude_in "$folder" plugin marketplace list --json |
      jq -r --arg name "$MARKETPLACE" '.[] | select(.name == $name) | .path // .repo // .url')
    [[ -n $source ]] || continue
    CONFIGS+=("$folder")
    SOURCES+=("$source")
    echo "found the plugin in $folder"
  done
  [[ ${#CONFIGS[@]} -gt 0 ]] ||
    refuse "no configuration folder of Claude Code has the plugin $PLUGIN — install it first, as the README says"
}

claude_in() {
  local folder=$1
  shift
  # Named, the default folder would get a second settings file of its own.
  if [[ $folder -ef $HOME/.claude ]]; then
    env -u CLAUDE_CONFIG_DIR claude "$@"
  else
    CLAUDE_CONFIG_DIR=$folder claude "$@"
  fi
}

# --- the version, built beside the stable copy

prepare() {
  local commit=$1
  STARTED=1
  mkdir -p "$(dirname -- "$STABLE")"
  NEXT=$(mktemp -d "$STABLE.next.XXXXXX")
  git clone --quiet --no-checkout "$CHECKOUT" "$NEXT"
  git -C "$NEXT" checkout --quiet --detach "$commit"
  (
    cd "$NEXT"
    npm ci --include=dev --prefer-offline --no-audit --no-fund
    npm run build
  )
  [[ $(node "$NEXT/dist/cli.js" --version) == "$VERSION" ]] ||
    refuse "the build of $commit does not say it is version $VERSION"
  claude_in "${CONFIGS[0]}" plugin validate "$NEXT/plugin" >/dev/null || refuse "$VERSION has no plugin that Claude Code can load"
}

# --- the switch, and the way back

swap() {
  OLD=$NEXT.old
  SWAPPING=1
  [[ ! -e $STABLE ]] || mv -- "$STABLE" "$OLD"
  mv -- "$NEXT" "$STABLE"
}

link_command() {
  local link=$PREFIX/lib/node_modules/$PACKAGE
  if [[ ! $link -ef $STABLE ]]; then
    remember_link "$link"
    (cd "$STABLE" && npm link --no-audit --no-fund)
  fi
  # A version manager keeps the packages of each Node version apart, side by side. A
  # link to this checkout in one of the others would still run the development build.
  for link in "$(dirname -- "$PREFIX")"/*/lib/node_modules/"$PACKAGE"; do
    [[ -L $link && $link -ef $CHECKOUT ]] || continue
    remember_link "$link"
    ln -sfn -- "$STABLE" "$link"
    echo "linked $link"
  done
}

remember_link() {
  LINKS+=("$1")
  TARGETS+=("$(readlink -- "$1" || true)")
}

update_plugins() {
  local i
  for ((i = 0; i < ${#CONFIGS[@]}; i++)); do
    TOUCHED=$((i + 1))
    if [[ ${SOURCES[i]} -ef $STABLE ]]; then
      claude_in "${CONFIGS[i]}" plugin marketplace update "$MARKETPLACE"
    else
      claude_in "${CONFIGS[i]}" plugin marketplace add "$STABLE"
    fi
    claude_in "${CONFIGS[i]}" plugin update "$PLUGIN"
  done
}

switch() {
  STARTED=1
  update_plugins
  link_command
  hash -r
  [[ $(command -v msg) -ef $STABLE/dist/cli.js && $(msg --version) == "$VERSION" ]] ||
    refuse "msg on the PATH is not $VERSION of $STABLE — put $PREFIX/bin on the PATH"
}

put_back() {
  local i
  if [[ -n $SWAPPING ]]; then
    [[ -e $NEXT || ! -e $STABLE ]] || mv -- "$STABLE" "$NEXT"
    [[ ! -e $OLD ]] || mv -- "$OLD" "$STABLE"
  fi
  for ((i = 0; i < ${#LINKS[@]}; i++)); do
    if [[ -n ${TARGETS[i]} ]]; then
      ln -sfn -- "${TARGETS[i]}" "${LINKS[i]}"
    else
      npm uninstall --global "$PACKAGE" >/dev/null
    fi
  done
  for ((i = 0; i < TOUCHED; i++)); do
    [[ ${SOURCES[i]} == "$STABLE" ]] || claude_in "${CONFIGS[i]}" plugin marketplace add "${SOURCES[i]}" >/dev/null
    claude_in "${CONFIGS[i]}" plugin update "$PLUGIN" >/dev/null
  done
  [[ -z $NEW_TAG ]] || git -C "$CHECKOUT" tag --delete "$NEW_TAG" >/dev/null
}

finish() {
  local code=$?
  trap - EXIT
  trap '' INT TERM
  set +e
  if [[ $code -eq 0 ]]; then
    [[ -z $OLD ]] || rm -rf -- "$OLD"
  elif [[ -n $STARTED ]]; then
    put_back
    [[ -z $NEXT ]] || rm -rf -- "$NEXT"
    if [[ -n $OLD && -e $OLD ]]; then
      echo "error: the version before is in $OLD — move it to $STABLE" >&2
    else
      echo "error: stopped part way — msg and its plugin are what they were before" >&2
    fi
  fi
  exit "$code"
}

# --- the commands

release() {
  local branch commit
  cd "$CHECKOUT"
  VERSION=$(node -p 'require("./package.json").version')
  branch=$(git symbolic-ref --quiet --short HEAD || true)
  [[ $branch == main ]] || refuse "a release is made on main, and this checkout is on ${branch:-no branch}"
  [[ -z $(git status --porcelain) ]] || refuse "this checkout has changes that are not committed"
  ! git rev-parse --quiet --verify "refs/tags/v$VERSION" >/dev/null ||
    refuse "$VERSION is released already — raise the version in package.json and commit it, or run make stable VERSION=$VERSION"
  check_machine
  commit=$(git rev-parse HEAD)

  npm run check || refuse "a check failed, so $VERSION is not released"
  [[ $(git rev-parse HEAD) == "$commit" && -z $(git status --porcelain) ]] ||
    refuse "this checkout changed while the checks ran — run make release again"

  prepare "$commit"
  git tag --annotate --message "$VERSION" "v$VERSION" "$commit"
  NEW_TAG=v$VERSION
  git -C "$NEXT" fetch --quiet origin "refs/tags/v$VERSION:refs/tags/v$VERSION"
  swap
  switch
  report
  echo "to push its tag:"
  echo "  git push origin v$VERSION"
}

stable() {
  VERSION=${1#v}
  cd "$CHECKOUT"
  [[ -n $VERSION ]] && git rev-parse --quiet --verify "refs/tags/v$VERSION" >/dev/null ||
    refuse "name a version that was released: make stable VERSION=<version> — there is $(git tag --list 'v*' --sort=-version:refname | sed 's/^v//' | paste -sd ' ' -)"
  check_machine
  # Already there: only what points at it is put right.
  if [[ $(git -C "$STABLE" rev-parse HEAD 2>/dev/null) != $(git rev-parse "v$VERSION^{commit}") || ! -f $STABLE/dist/cli.js ]]; then
    prepare "v$VERSION"
    swap
  fi
  switch
  report
}

report() {
  echo
  echo "msg $VERSION is the stable version, in $STABLE"
  echo "start a new session: one that is open can still have the skills it started with"
}

trap 'exit 130' INT
trap 'exit 143' TERM
trap finish EXIT

case ${1:-} in
  release) release ;;
  stable) stable "${2:-}" ;;
  may-link)
    [[ ! -e $STABLE || $CHECKOUT -ef $STABLE ]] ||
      refuse "this machine runs the stable msg of $STABLE — make release makes this checkout the next one, and make stable VERSION=<version> links a released one again"
    ;;
  *) refuse "release.sh takes release, stable <version> or may-link" ;;
esac
