# 12 — Tell a session which project it is in

Four slices, built in order: the command with its paths, the planning rules it appends, the form a hook reads, and the two hooks that call it.

**Waves.** 01 runs alone. 02 and 03 each change the command file 01 creates, so 02 runs after 01 and 03 after 02. 04 needs the hook form of 03 and runs last.

| # | Task | Scope | Depends on | Criteria | Status |
|---|---|---|---|---|---|
| [01](01-msg-context-prints-the-projects-paths.md) | msg context prints the project's paths and commands | back-end | — | 0/8 | not-started |
| [02](02-the-planning-rules-in-the-session-context.md) | The planning rules, rewritten, end the context | back-end | 01 | 0/7 | not-started |
| [03](03-msg-context-hook-prints-what-a-hook-hands-on.md) | msg context --hook prints what a hook hands to a session | back-end | 02 | 0/6 | not-started |
| [04](04-two-hooks-hand-the-context-to-a-session.md) | Two hooks hand the context to a session and to each sub-agent | back-end | 03 | 0/6 | not-started |
