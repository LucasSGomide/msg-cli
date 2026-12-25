# 06 — Test script

Every step runs in one shell, started at the repository root.

## Setup

- [x] Run `export REPO=$PWD T=$(mktemp -d); export HOME=$T/user MSG_HOMES=$T/homes GIT_CONFIG_GLOBAL=$T/gitconfig GIT_CONFIG_NOSYSTEM=1; mkdir -p "$HOME"; echo "$MSG_HOMES"` — prints `homes` inside a new temporary folder.
- [x] Run `npm run build` — exits 0.

## 01 — Find homes and list them with msg homes

- [x] Run `node $REPO/dist/cli.js homes` — prints `no home in <$MSG_HOMES> — create one with msg init <name>` and exits 0.
- [x] Write two homes by hand: `mkdir -p $MSG_HOMES/work $MSG_HOMES/mine && git init -q $MSG_HOMES/work && git init -q $MSG_HOMES/mine && printf 'name: work\n\ngit:\n  name: Ada\n  email: ada@work.example\n  sshHost: github-work\n' > $MSG_HOMES/work/home.yml && printf 'name: mine\n\ngit:\n  name: Ada\n  email: ada@me.example\n' > $MSG_HOMES/mine/home.yml && git -C $MSG_HOMES/work remote add origin git@github.com:acme/plans.git && git -C $MSG_HOMES/work config url.git@github-work:.insteadOf git@github.com:` — exits 0.
- [x] Run `node $REPO/dist/cli.js homes` — lists `mine` then `work`, each with its folder under `$MSG_HOMES` and `projects  none`; `mine` shows `ada@me.example`, alias `none`, remote `local only`; `work` shows `ada@work.example`, alias `github-work`, remote `git@github.com:acme/plans.git`.
- [x] Add three projects: `mkdir -p $MSG_HOMES/work/web $MSG_HOMES/work/api $MSG_HOMES/work/cli $T/code/web && touch $MSG_HOMES/work/web/project.yml $MSG_HOMES/work/api/project.yml $MSG_HOMES/work/cli/project.yml && printf '{"projects":{"web":{"path":"%s"},"api":{"path":"%s"}}}\n' $T/code/web $T/code/gone > $MSG_HOMES/work/.msg-local.json` — exits 0.
- [x] Run `node $REPO/dist/cli.js homes` — under `work`, `api` shows `<$T>/code/gone  missing`, `cli` shows `not registered on this machine`, `web` shows `<$T>/code/web`.
- [x] Run `node $REPO/dist/cli.js --help` — the usage has a `msg homes` line.

## 02 — The pre-push check

- [x] Write a home with the check and a bare remote: `git init -q --bare $T/guard.git && git init -q -b main $T/guard && cd $T/guard && git config user.name Ada && git config user.email ada@work.example && git remote add origin $T/guard.git && printf 'name: guard\n\ngit:\n  name: Ada\n  email: ada@work.example\n' > home.yml && $REPO/node_modules/.bin/esbuild $REPO/src/core/prePushHook.ts --format=esm --log-level=error --outfile=$T/hook.mjs && node -e 'import(process.argv[1]).then((m) => process.stdout.write(m.PRE_PUSH_HOOK))' $T/hook.mjs > .git/hooks/pre-push && chmod 755 .git/hooks/pre-push` — exits 0.
- [x] Run `git add home.yml && git commit -qm first && git push -q origin main` — prints nothing and exits 0; `git ls-remote origin main` shows the commit.
- [x] Run `GIT_AUTHOR_EMAIL=ada@me.example git commit -q --allow-empty -m other; git push -q origin main` — exits 1 with `msg: push refused — commit <short hash> has the email ada@me.example, this home commits as ada@work.example`.
- [x] Run `git reset -q --hard origin/main && echo KEY=1 > .env && git add -f .env && git commit -qm env; git push -q origin main` — exits 1 with `msg: push refused — commit <short hash> adds or changes .env, which must never be pushed`.
- [x] Run `git reset -q --hard origin/main && git config user.email ada@me.example; git push -q origin main:copy` — exits 1 with `msg: push refused — git user.email is ada@me.example, this home commits as ada@work.example`.
- [x] Run `git config user.email ada@work.example && echo '  sshHost: github-work' >> home.yml; git push -q origin main:copy` — exits 1 with `msg: push refused — the push goes to <$T>/guard.git, this home pushes through git@github-work:`.
- [x] Run `rm home.yml; git push -q origin main:copy` — exits 1 with `msg: push refused — home.yml is missing or holds no git email`.
- [x] Run `git push -q --no-verify origin main:copy && git push -q origin :copy; cd $REPO` — prints no `msg:` line, and `git ls-remote $T/guard.git copy` prints nothing.

## 03 — msg init creates and adopts a home

- [x] Run `node $REPO/dist/cli.js init plans --git-name Ada --git-email ada@work.example -y` — exits 0; the first line is `created home <$MSG_HOMES>/plans` and the last is `next: cd <$MSG_HOMES>/plans && msg add-repo <path>`.
- [x] Run `git -C $MSG_HOMES/plans log --format='%s %an %ae' --name-only; git -C $MSG_HOMES/plans status --short --branch` — prints one commit, `chore: create home plans Ada ada@work.example`, with `.gitignore` and `home.yml`, then `## main` and no changed file.
- [x] Run `cat $MSG_HOMES/plans/.gitignore; ls -l $MSG_HOMES/plans/.git/hooks/pre-push` — prints `.msg-local.json`, `.env` and `.env.*`, then a file with mode `-rwxr-xr-x`.
- [x] Run `git clone -q $MSG_HOMES/plans $MSG_HOMES/copy && node $REPO/dist/cli.js init copy --git-email eve@me.example -y` — exits 0 and starts with `adopted <$MSG_HOMES>/copy`; `git -C $MSG_HOMES/copy config --local user.email` prints `ada@work.example`, and `git -C $MSG_HOMES/copy status --short` prints nothing.
- [x] Run `node $REPO/dist/cli.js init Plans -y` — exits 2 with `error: a home name is lowercase letters, digits and dashes, starting with a letter`.
- [x] Run `node $REPO/dist/cli.js init other -y` — exits 2 with `error: no git name — pass --git-name <name>`, and `ls $MSG_HOMES` shows no `other`.
- [x] Run `mkdir $MSG_HOMES/full && touch $MSG_HOMES/full/notes.txt; node $REPO/dist/cli.js init full --git-name Ada --git-email ada@work.example -y` — exits 1 with `error: <$MSG_HOMES>/full is not empty and holds no home.yml — pick another name, or empty the folder`.
- [x] On a terminal, run `node $REPO/dist/cli.js init` and answer `asked`, `Ada` and `ada@me.example` — it asks for the name of the home, the git name and the git email, and `$MSG_HOMES/asked/home.yml` then holds the three answers.

## 04 — Pick the SSH alias of a home

- [x] Write an SSH config: `mkdir -p $HOME/.ssh && printf 'Host github-work\n  HostName github.com\n\nHost bare\n  User git\n\nHost *\n  User git\n' > $HOME/.ssh/config` — exits 0.
- [x] Run `node $REPO/dist/cli.js init aliased --git-name Ada --git-email ada@work.example --ssh-host github-work -y` — exits 0 and prints `set git url.git@github-work:.insteadOf to git@github.com:`; `grep sshHost $MSG_HOMES/aliased/home.yml` prints `  sshHost: github-work`.
- [x] Run `git -C $MSG_HOMES/aliased ls-remote --get-url git@github.com:owner/repo.git` — prints `git@github-work:owner/repo.git`.
- [x] Run `node $REPO/dist/cli.js init gone --git-name Ada --git-email ada@work.example --ssh-host nobody -y` — exits 1 with `error: no Host nobody in ~/.ssh/config — add it, or pass --ssh-host none`, and `ls $MSG_HOMES` shows no `gone`.
- [x] Run `node $REPO/dist/cli.js init gone --git-name Ada --git-email ada@work.example --ssh-host bare -y` — exits 1 with `error: Host bare in ~/.ssh/config has no HostName — add one, or pass --ssh-host none`, and `ls $MSG_HOMES` shows no `gone`.
- [x] Run `git clone -q $MSG_HOMES/aliased $MSG_HOMES/second && node $REPO/dist/cli.js init second --ssh-host none -y` — exits 0 and starts with `adopted <$MSG_HOMES>/second`; `git -C $MSG_HOMES/second ls-remote --get-url git@github.com:owner/repo.git` prints `git@github-work:owner/repo.git`.
- [x] On a terminal, run `node $REPO/dist/cli.js init picked --git-name Ada --git-email ada@work.example` — it lists `none`, `github-work` and `bare` in that order; pick `github-work`, and `grep sshHost $MSG_HOMES/picked/home.yml` prints `  sshHost: github-work`.

## 05 — Attach a remote with msg set-remote

- [x] Run `cd $MSG_HOMES/plans && node $REPO/dist/cli.js set-remote git@example.com:owner/repo.git` — exits 0 and prints `origin is git@example.com:owner/repo.git`, then `pushes go to git@example.com:owner/repo.git`.
- [x] Run `node $REPO/dist/cli.js set-remote ssh://git@example.com/owner/other` — exits 0 and prints `origin was git@example.com:owner/repo.git` before the `origin is` and `pushes go to` lines.
- [x] Run `node $REPO/dist/cli.js set-remote https://example.com/owner/repo` — exits 2 with `error: use the SSH address, git@host:owner/repo`.
- [x] Run `node $REPO/dist/cli.js set-remote` — exits 2 with `error: set-remote needs an address — msg set-remote git@host:owner/repo`.
- [x] Run `cd $MSG_HOMES/aliased && node $REPO/dist/cli.js set-remote git@github.com:owner/repo.git` — exits 0 and prints `origin is git@github.com:owner/repo.git`, then `pushes go to git@github-work:owner/repo.git`.
- [x] Run `node $REPO/dist/cli.js set-remote git@example.com:owner/repo` — exits 1 with `error: example.com is neither the SSH alias github-work nor its HostName github.com — use git@github-work:owner/repo`, and `git config remote.origin.url` still prints `git@github.com:owner/repo.git`.
- [x] Run `node $REPO/dist/cli.js set-remote ssh://git@github.com/owner/repo` — exits 0 and ends with `the pre-push check will refuse this address — use git@github-work:owner/repo`.
- [x] Run `cd $T && node $REPO/dist/cli.js set-remote git@example.com:owner/repo; cd $REPO` — prints `error: not inside a home — cd into one of the homes that msg homes lists`.
- [x] Run `node $REPO/dist/cli.js init remote --git-name Ada --git-email ada@work.example --ssh-host github-work --remote git@github.com:owner/repo -y` — exits 0 and ends with `origin is git@github.com:owner/repo`, `pushes go to git@github-work:owner/repo` and the `next:` line.
- [x] Run `node $REPO/dist/cli.js init refused --git-name Ada --git-email ada@work.example --remote https://github.com/owner/repo -y` — exits 2 with `error: use the SSH address, git@host:owner/repo`, and `ls $MSG_HOMES` shows no `refused`.
- [x] On a terminal, run `node $REPO/dist/cli.js init local --git-name Ada --git-email ada@work.example --ssh-host none` and leave the address empty — it creates the home, and `git -C $MSG_HOMES/local remote` prints nothing.

## 06 — Describe homes in the README

- [x] Run `grep -nE '^msg (init <name> \[--git-name|set-remote <address>$|homes$)' README.md` — exits 0 and prints the `msg init <name> [--git-name <name>] …` line, then `msg set-remote <address>` and `msg homes`, all above `## Homes`.
- [x] Run `node $REPO/dist/cli.js init readme --git-name Ada --git-email ada@work.example -y` — exits 0 and its first line is `created home <$MSG_HOMES>/readme`; `ls -A $MSG_HOMES/readme` lists `.git`, `.gitignore` and `home.yml`.
- [x] Run `cat $MSG_HOMES/readme/.gitignore; git -C $MSG_HOMES/readme config --local user.email` — prints `.msg-local.json`, `.env` and `.env.*`, then `ada@work.example`.
- [x] Run `(unset MSG_HOMES; node $REPO/dist/cli.js homes)` — exits 0 and prints `no home in <$T/user>/msg — create one with msg init <name>`.
- [x] Run `mkdir -p $HOME/.ssh && printf 'Host github-work\n  HostName github.com\n' > $HOME/.ssh/config && node $REPO/dist/cli.js init aliased --git-name Ada --git-email ada@work.example --ssh-host github-work -y && git -C $MSG_HOMES/aliased ls-remote --get-url git@github.com:owner/repo.git` — exits 0 and prints `git@github-work:owner/repo.git`; `git -C $MSG_HOMES/aliased config --local 'url.git@github-work:.insteadOf'` prints `git@github.com:`.
- [x] Run `git init -q --bare $T/alias.git && git -C $MSG_HOMES/aliased remote add origin $T/alias.git && git -C $MSG_HOMES/aliased push -q origin HEAD:main` — exits 1 with `msg: push refused — the push goes to <$T>/alias.git, this home pushes through git@github-work:`.
- [x] Run `git init -q --bare $T/readme.git && git -C $MSG_HOMES/readme remote add origin $T/readme.git && GIT_AUTHOR_EMAIL=eve@me.example git -C $MSG_HOMES/readme commit -q --allow-empty -m other && git -C $MSG_HOMES/readme push -q origin HEAD:main` — exits 1 with `msg: push refused — commit <short hash> has the email eve@me.example, this home commits as ada@work.example`.
- [x] Run `git clone -q $MSG_HOMES/readme $MSG_HOMES/readme-copy && node $REPO/dist/cli.js init readme-copy -y` — exits 0 and starts with `adopted <$MSG_HOMES>/readme-copy`; `git -C $MSG_HOMES/readme-copy config --local user.email` prints `ada@work.example`, and `test -x $MSG_HOMES/readme-copy/.git/hooks/pre-push` exits 0.

## Teardown

- [x] Run `rm -rf "$T"` — `ls "$T"` then finds no such folder.
