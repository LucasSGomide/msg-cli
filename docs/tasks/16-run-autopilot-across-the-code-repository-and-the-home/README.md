# 16 — Run autopilot across the code repository and the home

Sliced by document. The autopilot skill is one long file, so it takes two tasks: the first covers where a run finds things and what it commits in each repository while it plans, the second covers the agents, the building of one task, resuming and the endings. The third rewrites the five agent files and the brief template, the fourth the README.

**Waves.** Every task runs alone, in order. 01 and 02 change the same skill file. 03 says in the agents' own words what 02 tells the orchestrator to hand them, and it adds to `test/unit/roles.test.ts`, where 01 and 02 add to `test/unit/skills.test.ts`. 04 describes what the first three settled.

| # | Task | Scope | Depends on | Criteria | Status |
|---|---|---|---|---|---|
| [01](01-autopilot-finds-the-project-and-commits-the-planning-in-the-home.md) | Autopilot finds the project and commits the planning in the home | back-end | — | 0/6 | not-started |
| [02](02-autopilot-builds-a-task-across-the-two-repositories.md) | Autopilot builds a task across the two repositories | back-end | 01 | 0/7 | not-started |
| [03](03-the-agents-and-the-brief-template-name-the-two-trees.md) | The agents and the brief template name the two trees | back-end | 02 | 0/6 | not-started |
| [04](04-the-readme-describes-a-run-across-the-two-repositories.md) | The README describes a run across the two repositories | back-end | 03 | 0/4 | not-started |
