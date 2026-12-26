# Test script — 11 Package the skills, agents and hooks as a plugin

Run every step from the repository's root, in one shell. No step starts Claude Code.

## Setup

- [x] `export T=$(mktemp -d) && export HOME=$T MSG_HOMES=$T/homes GIT_CONFIG_GLOBAL=$T/gitconfig GIT_CONFIG_NOSYSTEM=1 NPM_CONFIG_UPDATE_NOTIFIER=false NPM_CONFIG_OFFLINE=true` exits 0, and `echo $HOME` prints a temporary folder
- [x] `npm run build` exits 0

## 01 — Move the files into plugin/ and write the two manifests

- [x] `cat plugin/.claude-plugin/plugin.json` shows `name` `msg`, a `description`, `author.name`, and no `version`
- [x] `cat .claude-plugin/marketplace.json` shows `name` `msg-cli`, `owner.name`, and one plugin with `name` `msg` and `source` `./plugin`, with no `version`
- [x] `ls plugin/skills | wc -l` prints `18`, and `ls plugin/skills | grep -cE '^(msg-|setup$)'` prints `0`
- [x] `ls plugin/agents` lists `breakdown-reviewer.md`, `cleaner.md`, `implementer.md`, `review-agent.md` and `verifier.md`, and nothing else
- [x] `ls templates` lists `docs`, `project` and `scripts`, and nothing else
- [x] `npm pack --dry-run` lists `plugin/.claude-plugin/plugin.json`, a `SKILL.md` for each skill, the five agents, the four hook scripts, and `review.mjs`, `stack-brief.md` and `judge-brief.md` under `plugin/skills/code-review/`; it lists nothing under `templates/skills/`, `templates/agents/` or `templates/hooks/`, and no `Makefile.block`
- [x] `node dist/cli.js --version` prints `0.4.0`
- [x] `npm test` exits 0 and every test passes

## 02 — Write out the frontmatter and the tier table

- [x] `for d in plugin/skills/*/; do grep -qx "name: $(basename "$d")" "$d/SKILL.md" || echo "$d"; done` prints nothing
- [x] `grep -E '^(name|tools|model):' plugin/agents/*.md` shows each agent's `name` equal to its file name; `Read, Grep, Glob, Bash` and `opus` for `verifier` and `review-agent`; those four tools plus `Edit, Write, Skill` and `opus` for `breakdown-reviewer`; those seven plus `WebFetch, WebSearch` for `implementer` with `sonnet` and for `cleaner` with `opus`
- [x] `grep -rnE '\{\{[A-Za-z-]+\}\}' plugin` prints nothing and exits 1
- [x] `for s in autopilot code-review stack-review address-review; do grep -A7 '^| Tier | Model |' plugin/skills/$s/SKILL.md | cksum; done` prints the same line four times
- [x] `npm test` exits 0 and every test passes

## 03 — Use the new names and the plugin's paths in every file

- [x] `for n in setup $(ls plugin/skills) $(ls plugin/agents | sed 's/\.md$//'); do grep -rn "msg-$n" plugin; done` prints only lines of `plugin/skills/code-review/review.mjs`: the three comment markers that start `<!-- msg-`, and the line that reads `msg-cleaner.${extension}`
- [x] `grep -rnE '\.claude/|templates/' plugin` prints nothing and exits 1
- [x] `grep -rn 'node \${CLAUDE' plugin/skills` shows `code-review` running `${CLAUDE_SKILL_DIR}/review.mjs`, and `stack-review` and `address-review` running `${CLAUDE_PLUGIN_ROOT}/skills/code-review/review.mjs`
- [x] `ls plugin/skills/autopilot/brief-template.md plugin/skills/code-review/review.mjs plugin/skills/code-review/judge-brief.md` lists the three files and exits 0
- [x] `npx vitest run test/integration/stack-review.test.ts -t 'when the stack cannot be reviewed'` exits 0: for a pull request in no stack, the script stops with `review it with /msg:code-review`
- [x] `npm test` exits 0 and every test passes

## 04 — Name the plugin and the new names in the README

- [x] `for n in setup $(ls plugin/skills) $(ls plugin/agents | sed 's/\.md$//'); do grep -n "msg-$n" README.md; done` prints nothing, and `grep -n '\$msg' README.md` exits 1
- [x] `sed -n '/^| Agent/,/^$/p' README.md` lists `msg:implementer`, `msg:verifier`, `msg:breakdown-reviewer` and `msg:cleaner` as the four role agents
- [x] `grep -nE 'templates/|plugin/' README.md` shows the opening paragraph and the "Development" section naming `plugin/` and `templates/`
- [x] `npx vitest run test/unit/docs.test.ts` exits 0 and every test passes
- [x] `npm test` exits 0 and every test passes

## Teardown

- [x] `rm -rf "$T"` exits 0, and `ls "$T"` then fails because the folder is gone
