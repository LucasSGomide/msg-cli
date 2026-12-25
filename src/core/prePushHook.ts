/** The check git runs before each push from a home: POSIX sh, shell builtins and git only. */
export const PRE_PUSH_HOOK = `#!/bin/sh
# Refuses a push that does not match the identity in home.yml. Installed by msg.

# A replaced commit would be read here in place of the one that is sent.
export GIT_NO_REPLACE_OBJECTS=1 GIT_LITERAL_PATHSPECS=0

refuse() {
  printf 'msg: push refused — %s\\n' "$1" >&2
  refused=1
}

is_zero() {
  case $1 in *[!0]*) return 1 ;; esac
}

more() {
  shift
  [ $# -eq 0 ] || printf ' (and %s more)' $#
}

commits=
sends=
unread=
while IFS= read -r line; do
  # From the end, because the local ref can hold spaces: HEAD@{1 day ago}.
  remote_commit=\${line##* }
  line=\${line% * *}
  local_commit=\${line##* }
  is_zero "$local_commit" && continue
  sends=1
  if is_zero "$remote_commit" ||
    ! added=$(git rev-list --reverse "$remote_commit..$local_commit" 2>/dev/null); then
    added=$(git rev-list --reverse "$local_commit" --not --remotes="$1") || unread=1
  fi
  commits="$commits$added
"
done
[ "$sends" ] || exit 0

email=
ssh_host=
in_git=
while IFS= read -r line || [ "$line" ]; do
  line=\${line%%" #"*}
  line=\${line%"\${line##*[![:space:]]}"}
  case $line in
    '#'*) ;;
    git:) in_git=1 ;;
    [![:space:]]*) in_git= ;;
    *)
      [ "$in_git" ] || continue
      IFS=': \t' read -r key value <<EOF
$line
EOF
      value=\${value#[\\"\\']}
      value=\${value%[\\"\\']}
      case $key in
        email) email=$value ;;
        sshHost) ssh_host=$value ;;
      esac
      ;;
  esac
done 2>/dev/null <home.yml

if [ -z "$email" ]; then
  refuse 'home.yml is missing or holds no git email'
  exit 1
fi

refused=0

configured=$(git config user.email)
[ "$configured" = "$email" ] ||
  refuse "git user.email is \${configured:-not set}, this home commits as $email"

# No path git prints starts with a slash, so the two kinds of line cannot be confused.
# -c shows for a merge only what differs from every parent.
changes=$(
  git diff-tree --stdin --always --root -r -c --abbrev --name-only --diff-filter=d \\
    --format='/commit %h%n/email %ae%n/email %ce' \\
    -- ':(glob)**/.msg-local.json' ':(glob)**/.env' ':(glob)**/.env.*' <<EOF
$commits
EOF
) || unread=1
[ -z "$unread" ] || refuse 'git cannot read the commits to be sent'

foreign=
secret=
while IFS= read -r line; do
  case $line in
    '' | "/email $email") ;;
    '/commit '*) commit=\${line#* } ;;
    '/email '*)
      case $foreign in *" $commit "*) continue ;; esac
      [ "$foreign" ] || first_foreign="commit $commit has the email \${line#* }"
      foreign="$foreign $commit "
      ;;
    *)
      case $secret in *" $commit "*) continue ;; esac
      [ "$secret" ] || first_secret="commit $commit adds or changes $line"
      secret="$secret $commit "
      ;;
  esac
done <<EOF
$changes
EOF
# Unquoted to count the hashes.
[ -z "$foreign" ] ||
  refuse "$first_foreign, this home commits as $email$(more $foreign)"
[ -z "$secret" ] ||
  refuse "$first_secret, which must never be pushed$(more $secret)"

if [ "$ssh_host" ]; then
  # The second argument is the address git pushes to, which a pushurl can make another one.
  for address in "$(git ls-remote --get-url "$1")" "$2"; do
    case $address in
      "git@$ssh_host:"*) ;;
      *)
        refuse "the push goes to $address, this home pushes through git@$ssh_host:"
        break
        ;;
    esac
  done
fi

exit $refused
`;
