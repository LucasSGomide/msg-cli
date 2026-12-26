# 03 — Remove the acceptance gate and the retire hook

**Roadmap:** [13](../../roadmap/13-keep-the-branch-guard-and-replace-the-two-gates/README.md) · **Scope:** back-end · **Depends on:** —

**Tier:** light — two scripts, their tests and the two constants that name them are deleted; no decision is left

## Context

This project is a command-line tool called msg. Part of it is a plugin for the AI coding assistant Claude Code, and part of the plugin is a set of hooks: small shell scripts the assistant's program runs at fixed moments. Four of them come from the time when msg installed itself into each code repository and kept its planning documents there.

Two of those four have lost their purpose. The first was a gate. When the assistant was about to merge a branch, the gate read the task files the merge carried and refused when a task had some of its acceptance boxes ticked and some not, or when its hand-run test script still had open steps. The second ran after a merge and wrote a date on the roadmap item whose branch had just shipped, which is the signal that the item's task files can be retired.

The planning documents now live in a home, a git repository of the developer's own, apart from the code. A merge in the code repository carries no task file, so the gate would look at nothing, and the second hook would find no roadmap item to write on. Neither script is registered with the plugin, so Claude Code runs neither. Keeping them would only suggest that they still work.

This slice deletes both scripts and everything that exists only for them: their tests, which are most of one test file, and the two names in the source code through which those tests find the scripts. One other test lists the hook scripts that must be in the published package and stops expecting these two. The other two old hooks, which make up the branch guard, are not touched here, and their tests keep passing as they are.

What the gate did for the developer is taken over by a notice at the end of a session, built in another slice. The date the second hook wrote is now written by hand, as the planning rules a session is given already say. Some instruction files for the assistant still mention the two scripts by name. They are rewritten by later roadmap items and are left alone here.

## Technical details

- **Back-end** — `plugin/hooks/acceptance-criteria-gate.sh` and `plugin/hooks/retire-breakdown-post.sh` are deleted. Nothing registers them in `plugin/hooks/hooks.json`, which is not changed.
- **Back-end** — in `test/integration/hooks.test.ts` the `acceptance-criteria-gate.sh` and `retire-breakdown-post.sh` blocks go, with the helpers and imports only they use. The `branch-guard-pre.sh` block stays as it is.
- **Back-end** — `ACCEPTANCE_GATE_SRC` and `RETIRE_BREAKDOWN_SRC` are removed from `src/core/templates.ts`.
- **Back-end** — the test in `test/integration/pack.test.ts` that lists the hooks in the package expects `branch-guard-pre.sh` and `branch-guard-post.sh`, and expects the two removed files not to be there.
- **Back-end** — text under `plugin/skills/` and in the README's part on unattended runs that names one of the two hooks is not changed.

## Acceptance criteria

- [x] `(read)` `plugin/hooks/` holds neither `acceptance-criteria-gate.sh` nor `retire-breakdown-post.sh`
- [x] `(read)` a search of `src/`, `test/` and `plugin/hooks/` for `acceptance-criteria-gate`, `retire-breakdown`, `ACCEPTANCE_GATE_SRC` and `RETIRE_BREAKDOWN_SRC` finds only the lines of the package test that expect the two files to be absent
- [x] `(integration)` the list of files `npm pack` would publish holds `plugin/hooks/branch-guard-pre.sh` and `plugin/hooks/branch-guard-post.sh` and neither removed script
- [x] `(read)` the `branch-guard-pre.sh` tests in `test/integration/hooks.test.ts` are unchanged

## References

- [Roadmap item](../../roadmap/13-keep-the-branch-guard-and-replace-the-two-gates/README.md) — the full picture

## Implement with

No project skill covers this; work directly from this file.
