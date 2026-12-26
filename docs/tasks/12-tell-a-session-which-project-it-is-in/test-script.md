# Test script — 12 Tell a session which project it is in

Run every step from the repository's root, in one shell. No step starts Claude Code.

## Setup

- [x] `export T=$(mktemp -d) && export HOME=$T MSG_HOMES=$T/homes GIT_CONFIG_GLOBAL=$T/gitconfig GIT_CONFIG_NOSYSTEM=1 NPM_CONFIG_UPDATE_NOTIFIER=false NPM_CONFIG_OFFLINE=true` exits 0, and `echo $HOME` prints a temporary folder
- [x] `npm run build` exits 0

## 01 — msg context prints the project's paths and commands

- [x] `export M="$PWD/dist/cli.js" && git init -q $T/shop && git -C $T/shop config user.name Ada && git -C $T/shop config user.email ada@work.example && git -C $T/shop commit -q --allow-empty -m first` exits 0
- [x] `node $M init work --git-name Ada --git-email ada@work.example -y && (cd $T/homes/work && node $M add-repo $T/shop -y)` exits 0 and ends by naming `msg where` as the next command
- [x] `(cd $T/shop && node $M context)` exits 0 and prints `# msg project: shop`, then `$T/homes/work/shop` as the project folder, `$T/homes/work` as the home and `$T/shop` as the code repository, each written out in full
- [x] the same output lists, under "Where things are", full paths in the project folder for `project.yml`, `docs/roadmap`, `docs/tasks`, `docs/explorations`, `docs/ditched`, `docs/requirements.md`, `docs/prompts` and each area's rule doc, and then under "Commands" `msg sync`, `msg sync --check`, `msg status` and `msg where`
- [x] `git -C $T/shop worktree add -q $T/shop-fix && diff <(cd $T/shop && node $M context) <(cd $T/shop-fix && node $M context)` exits 0 and prints nothing
- [x] `diff <(cd $T/shop && node $M context) <(cd $T && node $M context --root $T/shop)` exits 0 and prints nothing
- [x] `(cd $T/homes/work/shop && node $M context | grep 'Code repository')` prints the full path of `$T/shop`
- [x] `mv $T/homes/work/.msg-local.json $T/local.json && (cd $T/homes/work/shop && node $M context | grep 'Code repository'); mv $T/local.json $T/homes/work/.msg-local.json` prints `- Code repository: not recorded on this machine`
- [x] `git init -q $T/other && (cd $T/other && node $M context 2>$T/err >$T/out)` exits 1, `cat $T/err` prints one line starting `error:` that says the repository is not registered in a home, and `wc -c < $T/out` prints `0`
- [x] `node $M --help` lists `msg context [--short] [--root <dir>]` and says what it prints
- [x] `npm test` exits 0 and every test passes

## 02 — The planning rules, rewritten, end the context

The steps reuse the home `work`, the repository `$T/shop` and `$M` of section 01.

- [x] `(cd $T/shop && node $M context >$T/full && node $M context --short >$T/short)` exits 0, and `head -n $(wc -l < $T/short) $T/full | diff - $T/short` exits 0 and prints nothing
- [x] `grep -c '^## Planning rules' $T/full $T/short` prints `1` for `full` and `0` for `short`
- [x] `tail -n +$(($(wc -l < $T/short)+1)) $T/full` prints the planning rules: the project folder and `project.yml`, requirements before an item, permanent numbers, only the engine writing tables with `msg sync`, commits in the home, a branch before the first code edit, accepting a task, `msg status` in place of a merge gate, and retiring a breakdown on a `**Merged:**` or `**Landed:**` line
- [x] `grep -cE 'make roadmap-|CLAUDE\.md|\.claude/|\{\{|msg-roadmap:' $T/full` prints `0`
- [x] `git init -q $T/everything && git -C $T/everything config user.email ada@work.example && (cd $T/homes/work && node $M add-repo $T/everything --new --shape both --auth -y)` exits 0
- [x] `(cd $T/everything && node $M context) | grep -c '^- Rules for '` prints `7`, and `(cd $T/everything && node $M context) | wc -c` prints a number under `10000`
- [x] `node $M --help` says under `msg context` that it ends with the planning rules, which `--short` leaves out
- [x] `npm pack --dry-run 2>&1 | grep -E 'session-context|claude-block'` prints one line, for `templates/project/session-context.md`
- [x] `npm test` exits 0 and every test passes

## 03 — msg context --hook prints what a hook hands to a session

The steps reuse the home `work`, the repository `$T/shop` and `$M` of section 01.

- [x] `(cd $T/shop && node $M context --hook SessionStart >$T/hook)` exits 0, and `wc -l < $T/hook` prints `1`
- [x] `node -p 'const h = JSON.parse(require("fs").readFileSync(0, "utf8")).hookSpecificOutput; h.hookEventName + "\n" + h.additionalContext' <$T/hook >$T/text` exits 0, `head -1 $T/text` prints `SessionStart`, and `tail -n +2 $T/text | diff - <(cd $T/shop && node $M context)` prints nothing
- [x] `(cd $T/shop && node $M context --hook SubagentStart) | node -p 'const h = JSON.parse(require("fs").readFileSync(0, "utf8")).hookSpecificOutput; h.hookEventName + "\n" + h.additionalContext' >$T/text` exits 0, `head -1 $T/text` prints `SubagentStart`, and `tail -n +2 $T/text | diff - <(cd $T/shop && node $M context --short)` prints nothing
- [x] `git init -q $T/unknown && mkdir $T/plain && for d in unknown plain; do node $M context --hook SessionStart --root $T/$d 2>&1; echo $?; done` prints `0` twice and nothing else
- [x] `node $M init play --git-name Ada --git-email ada@work.example -y && cp $T/homes/work/.msg-local.json $T/homes/play/ && (cd $T/shop && node $M context --hook SessionStart)` exits 0 and prints one line of JSON whose `additionalContext` is the `error:` line saying that `$T/shop` is registered in two homes, and `(cd $T/shop && node $M where)` prints that same line; then `rm $T/homes/play/.msg-local.json` exits 0
- [x] `node $M context --hook Stop >$T/out 2>$T/err` exits 2, `cat $T/err` prints one line starting `error:`, and `wc -c < $T/out` prints `0`
- [x] `node $M --help` lists `msg context --hook <event>`, says it prints what a Claude Code hook hands on, and names `SessionStart` and `SubagentStart`
- [x] `npm test` exits 0 and every test passes

## Teardown

- [x] `rm -rf "$T"` exits 0, and `ls "$T"` then fails because the folder is gone
