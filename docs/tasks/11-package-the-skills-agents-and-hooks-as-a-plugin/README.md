# 11 — Package the skills, agents and hooks as a plugin

Four slices: the move, the frontmatter, the names and paths, and the README. The move comes first so that the two rewrites after it are read as rewrites and not lost in renames.

**Waves.** 01 runs alone. 02 edits the files 01 moved, so it runs alone after it. 03 edits the same files again and runs alone after 02. 04 edits `README.md` and the one test that reads its agent names, but describes what 03 leaves, so it runs last.

| # | Task | Scope | Depends on | Criteria | Status |
|---|---|---|---|---|---|
| [01](01-move-the-files-into-plugin-and-write-the-manifests.md) | Move the files into plugin/ and write the two manifests | back-end | — | 0/8 | not-started |
| [02](02-write-out-the-frontmatter-and-the-tier-table.md) | Write out the frontmatter and the tier table | back-end | 01 | 0/6 | not-started |
| [03](03-use-the-new-names-and-plugin-paths-everywhere.md) | Use the new names and the plugin's paths in every file | back-end | 02 | 0/8 | not-started |
| [04](04-name-the-plugin-and-the-new-names-in-the-readme.md) | Name the plugin and the new names in the README | back-end | 03 | 0/4 | not-started |
