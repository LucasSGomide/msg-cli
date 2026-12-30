# Goal: Rename the two homes to msg-home-personal and msg-home-enterprise, and plan msg-cli in the personal one instead of in its own repository

**Status:** not executed
**Rating:** —
**Run:** sequential — depends on 47

## Context

The owner wants to build msg with msg, the way every other project is built. This
repository still plans itself with the copy of msg that version 0.2.0 wrote into it:
`msg-*` skills and agents, four hooks, an engine under `scripts/`, and the plans under
`docs/`. This run gives the homes their final names, makes msg-cli a project of the
personal home, and takes the old copy out.

Run it only when prompt 47 is executed and `msg` resolves to the stable clone, not to
this checkout. Otherwise stop and say so.

### 1. Rename the homes

| Folder now           | Folder after                | GitHub repository                           |
| -------------------- | --------------------------- | ------------------------------------------- |
| `~/msg/msg-personal` | `~/msg/msg-home-personal`   | `msg-personal` becomes `msg-home-personal`  |
| `~/msg/enterprise`   | `~/msg/msg-home-enterprise` | none: this home has no remote, and gets none |

- msg has no command that renames a home. Move the folder whole, then run
  `msg init <new name>`, which applies the git settings and the push check again.
- `init` does not change `name:` in `home.yml`, and `msg homes` prints that name. Edit
  it by hand and commit it in the home.
- `.msg-local.json` holds the paths of the code repositories, which do not move.
- Rename the GitHub repository with the `gh` account that owns it, then give the home
  its new address with `msg set-remote`.
- The owner's home app reads the homes by folder name, from a JSON settings file. Find
  it with `grep -rl msgHome ~/.config --include=*.json`. It has a `msgHome` at the top
  level, one in an entry of `profiles`, and the full path of the personal home in that
  entry's `addedRepos`. Update all three. The app takes them after a switch of profile
  or a restart, which the owner does.

### 2. Make msg-cli a project of the personal home

- Run `msg link` on this checkout, from the home. Then fill `build` in the new
  `project.yml` from the `autopilot` block of the old one: `checks` are
  `npm run typecheck`, `npm run format:check`, `npm run build` and `npm test`, in that
  order, because a test runs the built command. `test` is `npx vitest run`.
- Move the numbered folders of `docs/roadmap/` to the project's `docs/roadmap/`, and
  run `msg sync`, which writes the tables.
- This was tried on 2026-12-30 with 0.5.0, in a throwaway home. The 27 finished items
  went in unchanged, `msg sync` and `msg check` passed, `msg status` said nothing was
  open, and the next item got number 28.
- Move this prompt, and every other prompt whose status is `not executed`, to the
  project's `docs/prompts/`, with their numbers. This one gets its status and its
  rating there.

Nothing else moves, because the current msg has no place for it: the requirements log,
the executed prompts, the explorations, the ditched ideas, and a `docs/naming.md` that
holds no rule. They are deleted here and stay in the git history. Some old items link to
them. Leave the text of those items as it is.

### 3. Take the old copy out of this repository

The README lists what to delete, under "msg is copied into your repository". Here that
also means:

- the `make roadmap-check` step of `.github/workflows/ci.yml`, with its comment;
- the lines of `.prettierignore` about files that are gone;
- the hook entries of `.claude/settings.json`, and the file when nothing is left in it;
- `CLAUDE.md`: the block between the `msg-roadmap` markers, and what the owner's own
  sections above it say about `docs/` folders that are gone. Add a short section: msg-cli
  is planned in its home with the stable msg, and a change is tried with `msg-dev` or a
  development session.

`templates/` and `plugin/` are the product. The engine in `templates/scripts/` stays,
and so does whatever prompt 47 put in `scripts/`.

## Constraints

1. Never lose work in a home. Either one can hold uncommitted changes and commits that
   were not pushed. Never clone it again, reset, stash or clean it. In each commit, name
   only the files this run changed.
2. Before the rename, check that no other session and no `msg build` is running in a
   project of either home, and ask the owner to confirm it. A session keeps the folder
   it was told at its start.
3. Push nothing from either home. Create no GitHub repository.
4. In the settings file of the home app, change only the values that name a home. Read
   it again right before the edit, because the app may write it too. Change nothing in
   the app's own repository.
5. When a roadmap item here is not `done`, stop and ask the owner what to do with it.
6. Commit the move in the home before you delete anything from this repository.
7. This repository is public. Put no name of another project, no email and no path of
   the owner's machine in it.
8. Land the change of this repository only after the owner approved it, as `CLAUDE.md`
   says.

## Output

End with a proof, run on this machine:

- `msg homes` lists both homes under their new names, and every project that was there
  before, plus msg-cli.
- `msg status --all` lists the same open items as before the run.
- The git status of each home, and its count of commits that were not pushed, differ
  from before only by the commits of this run.
- A new session in this repository is told the project folder in the home, and offers
  the `msg:*` skills and no `msg-*` ones.
- The four checks pass, and CI has no step that names a deleted file.
