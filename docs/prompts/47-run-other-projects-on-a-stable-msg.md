# Goal: Run every project on a stable, released msg, so that developing msg in this checkout never changes the msg they use

**Status:** executed on 2026-12-30
**Rating:** —
**Run:** sequential — before 48, which depends on it

## Context

The owner wants to build msg with msg. That needs two versions on one machine: a
**stable** one that every project uses, msg-cli included, and the **development** one
in this checkout. Today there is only one, and it is the checkout.

**How it works today (0.5.0).**

- `make install-local` runs `npm link`. So `msg` on the `PATH` is a link to
  `dist/cli.js` of this checkout. `npm run build` is one of this repository's own
  checks, and it replaces `msg` for every project on the machine, from any branch.
- `templates/` and `plugin/` are read at run time from the package root
  (`src/core/templates.ts`). An edited template reaches every project without a build.
- The plugin is installed from a marketplace that is the folder of this checkout.
  Claude Code keeps a copy of it for each commit, and takes a newer one when the
  plugin is updated.
- The plugin's hooks and skills call `msg` by name, from the `PATH`. So the plugin and
  the command line have to be the same version.
- The only release tag is `v0.2.0`. The package is private and is not on npm.

**What it should do.**

- **The stable copy** is a second clone of this repository, outside the development
  folder, checked out at a release tag. The `msg` command and the plugin's marketplace
  both point at it, so they always match.
- **`make release`**, run in the development checkout, makes a version stable: it tags
  the version on `main`, moves the stable clone to the tag, builds it there and
  updates the plugin. The first run also creates the clone and replaces the `npm link`
  and the marketplace of today.
- **Going back** to an earlier release is one command too.
- **`msg-dev`** runs the build of this checkout against throwaway homes.
- **A development session** is one command that starts Claude Code with the plugin of
  this checkout, with `msg` meaning the development build, on throwaway homes. The
  stable plugin is not loaded in it.
- In every other session, one in this repository included, the stable msg does the
  planning and the building.

`proofs/lib.sh` already does most of the last two for the proofs: a `msg` wrapper first
on the `PATH`, its own `MSG_HOMES`, `--plugin-dir`, and `--setting-sources
project,local` to leave the user's settings out. Reuse it.

**Easy to miss.**

- `MSG_HOMES` alone does not protect the real homes. `findCurrentHome` in
  `src/core/homes.ts` walks up from the working folder, so `msg-dev` run inside a real
  home would write to it, whatever `MSG_HOMES` says.
- `make install-local` is named in the README, in `plugin/hooks/session-start.sh` and
  in `test/integration/session-hooks.test.ts`. A person who installs msg from the
  README has one checkout and develops nothing: that route must stay as simple as it is.
- `claude plugin` acts on the configuration folder in `CLAUDE_CONFIG_DIR` when it is
  set, not on `~/.claude`.
- A release changes `msg` for sessions that are open. They keep the plugin they
  started with.

## Constraints

1. Nothing done in the development checkout reaches another project before
   `make release`: no edit, build, commit, branch switch or push.
2. `make release` refuses unless the checkout is on `main`, is clean, and passes the
   four checks of `project.yml`. It refuses a version that already has a tag.
3. A release that fails part way leaves the earlier stable version working, command
   and plugin.
4. `make release` works offline once the clone exists, except for what `npm ci` has to
   download, and pushes nothing. It ends by printing the command that pushes the tag.
5. `msg-dev` and a development session never write to the real homes, wherever they are
   started. When they would, they refuse and say why.
6. No GitHub release, no npm package.
7. No change to what `msg` does for a project, to `home.yml` or to `project.yml`.
8. Tests use temporary folders for the clone, the homes, the npm prefix and the
   configuration of Claude Code. None touches the real ones.
9. This repository is public. Put no name of another project, no email and no path of
   the owner's machine in it.
10. Do the first `make release` on this machine last, after the owner approved the
    change and it landed on `main`. Before it, show the owner what `msg` and the
    marketplace point at now, and the commands that put that back.

## Output

- The code, its tests, and a README that says how to release, go back, and try a
  change with `msg-dev` and a development session.
- A proof on this machine, after the first release: `msg` and the plugin resolve to the
  stable clone; a build of a changed checkout leaves `msg --version` and `msg status
  --all` as they were; `msg-dev` started inside a real home refuses.
