# Test script — item 13

Run every step in one shell, in order.

## Setup

- [x] From the root of this repository, run `npm run build`. It exits 0 and writes `dist/cli.js`.
- [x] Run `export T=$(mktemp -d) CLI=$PWD/dist/cli.js; export HOME=$T/user MSG_HOMES=$T/homes GIT_CONFIG_GLOBAL=$T/gitconfig GIT_CONFIG_NOSYSTEM=1 NPM_CONFIG_UPDATE_NOTIFIER=false NPM_CONFIG_OFFLINE=true; mkdir -p "$HOME" "$T/shop" "$T/plain"`. It exits 0.
- [x] Run `git -C "$T/shop" init -q; git -C "$T/shop" config user.name Ada; git -C "$T/shop" config user.email ada@work.example; git -C "$T/shop" commit -q --allow-empty -m first`. It exits 0.
- [x] Run `node "$CLI" init work --git-name Ada --git-email ada@work.example -y`. It exits 0 and prints `created home` with the path of `$MSG_HOMES/work`.
- [x] Run `(cd "$MSG_HOMES/work" && node "$CLI" add-repo "$T/shop" -y)`. It exits 0 and prints `created project` with the path of `$MSG_HOMES/work/shop`.

## 01 — msg status --quiet prints only what is half done

- [x] Run `cd "$T/shop"; node "$CLI" status`. It prints `nothing half done in shop` and exits 0.
- [x] Run `node "$CLI" status --quiet`. It prints nothing and exits 0.
- [x] Seed a task accepted half way: `D=$MSG_HOMES/work/shop/docs; mkdir -p $D/roadmap/01-first $D/tasks/01-first; printf '# 01 — Item\n\n**Depends on:** — · **Estimate:** 3 · **Status:** not-started\n' > $D/roadmap/01-first/README.md; printf '# 01 — Task\n\n**Scope:** back-end\n\n## Acceptance criteria\n\n- [x] one\n- [ ] two\n' > $D/tasks/01-first/01-half.md`. It exits 0.
- [x] Run `node "$CLI" status`, then `node "$CLI" status --quiet`. Each prints `docs/tasks/01-first/01-half.md  1/2` alone and exits 0.
- [x] Run `cd "$T/plain"; node "$CLI" status --quiet`, in a folder that is in no git repository. It prints nothing and exits 0.
- [x] Run `git -C "$T/plain" init -q; node "$CLI" status --quiet`, in a repository no home has registered. It prints nothing and exits 0.
- [x] Run `node "$CLI" status --quiet --root "$T/gone"`. It prints nothing and exits 0.
- [x] Run `node "$CLI" status --quiet --all`. It prints `error: --quiet cannot be used with --all` and exits 2.
- [x] Run `node "$CLI" --help`. The `msg status [--quiet] [--all] [--root <dir>]` entry says that `--quiet` prints only the lines of what is half done, nothing otherwise, and always exits 0.

## 02 — A hook says what is half done when a session ends

The task accepted half way is the one section 01 seeded.

- [x] Run `export HOOK="${CLI%/dist/cli.js}/plugin/hooks/session-end.sh" BIN=$T/bin; mkdir "$BIN"; for p in bash git node jq; do ln -s "$(command -v $p)" "$BIN/$p"; done; printf '#!/usr/bin/env bash\nexec node "%s" "$@"\n' "$CLI" > "$BIN/msg"; chmod +x "$BIN/msg"`. It exits 0.
- [x] Run `ls -l "$HOOK"`. The file is listed as executable.
- [x] Define `end() { printf '{"cwd":"%s","hook_event_name":"SessionEnd"}' "$1" | PATH=$BIN bash "$HOOK"; }`, then run `end "$T/shop" >"$T/out" 2>"$T/err"; echo $?; cat "$T/out"; echo ---; cat "$T/err"`. It prints `0`, nothing before `---`, then `msg: half done in shop` and `docs/tasks/01-first/01-half.md  1/2`.
- [x] Run `git init -q "$T/calm"; git -C "$T/calm" config user.email ada@work.example; (cd "$MSG_HOMES/work" && node "$CLI" add-repo "$T/calm" -y); end "$T/calm"; echo $?`. After the registration the hook prints nothing, and `0` follows.
- [x] Run `git init -q "$T/other"; end "$T/other"; echo $?`, in a repository no home has registered. It prints `0` alone.
- [x] Run `for p in msg jq git; do mv "$BIN/$p" "$T/$p.off"; end "$T/shop"; echo $?; mv "$T/$p.off" "$BIN/$p"; done`. It prints `0` three times and nothing else.
- [x] Run `mv "$BIN/msg" "$T/msg.off"; printf '#!/usr/bin/env bash\necho broken >&2\nexit 1\n' > "$BIN/msg"; chmod +x "$BIN/msg"; end "$T/shop"; echo $?; mv "$T/msg.off" "$BIN/msg"`. It prints `0` alone.

## 03 — Remove the acceptance gate and the retire hook

- [x] Run `ls "${CLI%/dist/cli.js}/plugin/hooks/acceptance-criteria-gate.sh" "${CLI%/dist/cli.js}/plugin/hooks/retire-breakdown-post.sh"`. Both fail with `No such file or directory` and it exits 2.
- [x] From the root of this repository, run `npm pack --dry-run 2>&1 | grep 'plugin/hooks/'`. It lists `plugin/hooks/branch-guard-pre.sh` and `plugin/hooks/branch-guard-post.sh`, and no line names `acceptance-criteria-gate.sh` or `retire-breakdown-post.sh`.
- [x] From the root of this repository, run `npm test -- test/integration/hooks.test.ts test/integration/pack.test.ts`. It exits 0 and every test passes.

## 04 — The branch guard acts only on the code repository of a project

`$BIN` and the `msg` in it are the ones section 02 made. The flags of these steps carry the session id in `$S`.

- [x] Run `export HOOKS="${CLI%/dist/cli.js}/plugin/hooks" S=hand-$(uuidgen); for p in basename cat dirname grep mkdir sed tail touch; do ln -s "$(command -v $p)" "$BIN/$p"; done`. It exits 0.
- [x] Define `edit() { printf '{"session_id":"%s","cwd":"%s","tool_input":{"file_path":"%s"}}' "$S" "$1" "$2" | PATH=$BIN bash "$HOOKS/branch-guard-pre.sh"; echo $?; }; ran() { printf '{"session_id":"%s","cwd":"%s","tool_input":{"command":"%s"}}' "$S" "$1" "$2" | PATH=$BIN bash "$HOOKS/branch-guard-post.sh"; echo $?; }`, then run `edit "$T/shop" "$T/shop/src/a.ts"`. It prints one message that names `Branch first` and `msg context`, then `2`.
- [x] Run `edit "$T/shop" "$T/shop/README.md"; edit "$T/shop" "$MSG_HOMES/work/shop/src/a.ts"`. It prints `0` twice and nothing else.
- [x] Create a branch in the home: `git -C "$MSG_HOMES/work" checkout -q -b try; ran "$T/shop" "git -C $MSG_HOMES/work checkout -b try"; edit "$T/shop" "$T/shop/src/a.ts" 2>/dev/null`. It prints `0`, then `2`: the edit is still refused.
- [x] Run `for p in msg jq git; do mv "$BIN/$p" "$T/$p.off"; edit "$T/shop" "$T/shop/src/a.ts"; mv "$T/$p.off" "$BIN/$p"; done`. It prints `0` three times and nothing else.
- [x] Create a branch in the repository: `git -C "$T/shop" checkout -q -b feat/01; ran "$T/shop" "git checkout -b feat/01"; edit "$T/shop" "$T/shop/src/a.ts"`. It prints `0` twice: the edit is let through.
- [x] Run `rm -f "/tmp/claude-branch-guard/$S.repo" "/tmp/claude-branch-guard/$S.created"`. It exits 0, and the session is a new one for the guard.
- [x] Run `edit "$MSG_HOMES/work/shop" "$MSG_HOMES/work/shop/src/a.ts"; rm "/tmp/claude-branch-guard/$S.repo"`, a session started inside the home. It prints `0` alone.

## Teardown

- [x] Run `cd /; rm -rf "$T"`. It exits 0 and the folder is gone.
