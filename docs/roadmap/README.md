# Roadmap

Committed work. One doc per item, numbered on creation — **the number is a
permanent ID, never renumbered**. Ordering lives in this table only.

**Rules**

- Every table below is generated from the docs' metadata headers (`Depends on` /
  `Status` / `Estimate`). **Edit the doc, not the table.**
- Sections: **Ready** (every dependency `done`, not yet finished) first, then
  **Blocked**, each by estimate desc, ties by number asc. Then **Parked**.
  **Done** last, sorted by number asc.
- `Depends on` is roadmap numbers only. `—` means nothing blocks it.
- Status: `not-started` · `in-progress` · `parked` · `done`. Derived from the
  item's task checkboxes whenever a breakdown is open.
- `Landed:` / `Merged:` — added to the header when the branch ships (`but land`
  or a `git merge`). It is the only thing that retires the item's task breakdown;
  `done` alone does not.
- The prose above the table is hand-written and says **why** the next item is
  next. The table sorts by estimate; that sort is not a priority.

**Next up: 17, describe installing the plugin and leaving the old copy.** Items 10 to 16 made the engine name the CLI, moved the skills, agents and hooks into `plugin/`, gave a session the paths and rules of its project, fitted the hooks that act during a session to a project in a home, rewrote the planning skills to read and write the project folder, made the code review read the project's rules from there, and rewrote autopilot and its agents for two working trees. Item 17 is the last of the run that turns msg into a Claude Code plugin (`docs/prompts/43-msg-as-a-claude-code-plugin.md`): the README says how the plugin is installed and how a repository on the old copy is moved. Items 05 to 09 moved the planning state into homes and are on the working branch `msg-cli-v1`. The evals are the brief after this run.

## Ready

| # | Item | Est | Depends on | Status |
|---|---|---|---|---|
| [27](27-design-on-the-projects-canvas/README.md) | Design on the project's one canvas | 2 | 26 | in-progress |

## Blocked

_(none)_

## Parked

_(none)_

## Done

| # | Item | Est | Depends on | Status |
|---|---|---|---|---|
| [01](01-make-ci-pass/README.md) | Make CI pass | 2 | — | done |
| [02](02-update-the-files-msg-installed/README.md) | Update the files msg installed | 8 | 01 | done |
| [03](03-update-the-msg-sections-in-shared-files/README.md) | Update the msg sections in shared files | 5 | 02 | done |
| [04](04-catch-duplication-stale-docs-and-redundant-tests/README.md) | Catch duplication, stale docs and redundant tests | 8 | — | done |
| [05](05-remove-the-in-repo-commands/README.md) | Remove the in-repo commands | 8 | — | done |
| [06](06-create-a-home-with-msg-init/README.md) | Create a home with msg init | 8 | 05 | done |
| [07](07-register-a-repository-with-msg-add-repo/README.md) | Register a repository with msg add-repo | 5 | 06 | done |
| [08](08-run-sync-and-check-against-the-project-in-a-home/README.md) | Run sync and check against the project in a home | 3 | 07 | done |
| [09](09-list-what-is-half-done-with-msg-status/README.md) | List what is half done with msg status | 3 | 08 | done |
| [10](10-make-the-engine-name-the-cli/README.md) | Make the engine name the CLI | 2 | — | done |
| [11](11-package-the-skills-agents-and-hooks-as-a-plugin/README.md) | Package the skills, agents and hooks as a plugin | 8 | 10 | done |
| [12](12-tell-a-session-which-project-it-is-in/README.md) | Tell a session which project it is in | 8 | 11 | done |
| [13](13-keep-the-branch-guard-and-replace-the-two-gates/README.md) | Keep the branch guard and replace the two gates | 8 | 12 | done |
| [14](14-make-the-planning-skills-work-in-a-home/README.md) | Make the planning skills work in a home | 8 | 13 | done |
| [15](15-read-the-projects-rules-from-the-home-in-a-code-review/README.md) | Read the project's rules from the home in a code review | 5 | 14 | done |
| [16](16-run-autopilot-across-the-code-repository-and-the-home/README.md) | Run autopilot across the code repository and the home | 8 | 15 | done |
| [17](17-describe-installing-the-plugin-and-leaving-the-old-copy/README.md) | Describe installing the plugin and leaving the old copy | 3 | 16 | done |
| [18](18-prove-the-plugin-in-real-sessions/README.md) | Prove the plugin in real sessions | 2 | 17 | done |
| [19](19-start-a-project-on-four-standards/README.md) | Start a project on four standards docs | 5 | 18 | done |
| [20](20-keep-every-workflows-state-in-code/README.md) | Keep every workflow's state in code | 8 | 19 | done |
| [21](21-plan-a-feature-idea-design-item-tasks/README.md) | Plan a feature: idea, design, item, tasks | 5 | 20 | done |
| [22](22-build-tasks-through-a-state-machine/README.md) | Build tasks through a state machine | 8 | 21 | done |
| [23](23-fix-and-hotfix/README.md) | Fix and hotfix | 5 | 22 | done |
| [24](24-improve/README.md) | Improve a project's documents | 3 | 23 | done |
| [25](25-readme-and-sample-run/README.md) | Describe the flow and prove it on a sample project | 5 | 24 | done |
| [26](26-open-a-cheat-sheet-with-msg-guide/README.md) | Open a cheat sheet with msg guide | 2 | 25 | done |
