# 10 — Make the engine name the CLI

Two slices, both in the engine file. The first changes what the engine says and writes; the second shares its checkbox reading with `msg status`.

**Waves.** 01 runs alone. 02 edits the same engine file, so it depends on 01 and runs alone after it.

| # | Task | Scope | Depends on | Criteria | Status |
|---|---|---|---|---|---|
| [01](01-engine-messages-and-the-no-breakdown-line.md) | Engine messages and the no-breakdown line name what exists | back-end | — | 0/8 | not-started |
| [02](02-share-the-engines-checkbox-reading.md) | Share the engine's checkbox reading with msg status | back-end | 01 | 0/3 | not-started |
