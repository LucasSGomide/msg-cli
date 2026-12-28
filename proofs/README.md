# Proofs

A proof starts a real Claude Code session and checks what it left behind. The
automated tests (`npm test`) start no agent and use no network, so they cannot
show that the plugin works in a session. These scripts can.

Each script is run by hand:

```sh
npm run build
proofs/base.sh
```

A proof costs model usage and takes minutes. Run one after you change a skill,
an agent or a hook.

## What a proof may do

- It runs `claude -p` only, with `--plugin-dir` pointing at this checkout's
  `plugin/`. It installs nothing.
- It works in a temporary folder: a throwaway repository, a throwaway homes
  folder (`MSG_HOMES`), and its own git settings. It puts `msg` on the `PATH`
  through a small wrapper there.
- It never skips permission checks. The session runs in the `dontAsk` mode, so
  a tool call that no rule allows is denied. Each session is given only the
  rules its one job needs, a limit on turns and a limit on spend.
- It checks files, commits and hook output, not the model's words.

`lib.sh` holds the shared parts. The sandbox is left in place after a run, so
you can read each session's event stream under its `out/` folder.

## The scripts

| Script       | What it proves                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `base.sh`    | The plugin loads; a session and a sub-agent are told their project; the branch guard refuses and lets through; an unknown repository is left alone.                                                                                                                                                                                                                                                                                                                                                  |
| `start.sh`   | `msg new` writes a project with four standards docs; a session started in it is told where they are and reads a rule by its id; an empty start writes stubs.                                                                                                                                                                                                                                                                                                                                         |
| `state.sh`   | A session is told the open item and its step; it drives one step through `msg done`, which refuses first and then records and commits; the branch guard refuses on the target branch and lets a new session edit on a branch it did not create.                                                                                                                                                                                                                                                      |
| `plan.sh`    | Each planning step runs alone in a session of its own: idea, design, item, tasks with its review by a fresh agent. Then `/msg:feature` is cut off part way and a new session takes it to the build, repeating no step. msg commits every step in the home.                                                                                                                                                                                                                                           |
| `build.sh`   | `/msg:build` is cut off part way through a small item and a new session finishes it: each task is seen to fail without its change, is judged by a verifier, and gets its own commit; the boxes are ticked, both repositories are clean, `main` did not move, no session changed git by hand, and the code works.                                                                                                                                                                                     |
| `fix.sh`     | `/msg:fix` repairs a bug in an item that was built, as one more task on the item's own branch. The item is merged, and msg sees that it shipped. `/msg:hotfix` then repairs a bug that was on `main` from the start, on its own branch, and leaves `main` alone with nobody to answer. Each repair has a test that fails without it. `msg ship --merge` brings the hotfix to `main`.                                                                                                                 |
| `improve.sh` | `/msg:improve`, with nobody to answer, on a project with four planted faults: it settles the rule said twice and the link that leads nowhere, and leaves two rules that disagree and a rule the code breaks as open findings for a person. Then it moves a project with the old rule docs, one for each topic, to the four standards docs, and msg commits the result.                                                                                                                               |
| `sample.sh`  | The whole flow on one project. `msg new` starts an opinionated project; sessions write the tasks of its first item and build the working repository; one idea goes from its first sentence to reviewed tasks; msg refuses to build it until the first item has shipped, and then builds it, cut off part way and picked up in a new session. A fresh clone installs, passes the five checks and answers `GET /health`. It takes about an hour, and it installs public packages. Nothing is deployed. |
