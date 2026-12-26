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

## Teardown

- [x] Run `cd /; rm -rf "$T"`. It exits 0 and the folder is gone.
