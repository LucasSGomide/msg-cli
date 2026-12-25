# 02 — Infer the shape and areas of a repository

**Roadmap:** [07](../../roadmap/07-register-a-repository-with-msg-add-repo/README.md) · **Scope:** back-end · **Depends on:** —

**Tier:** standard — one function over files on disk, with its rules written out

## Context

This project is a command-line tool called msg. It keeps the planning documents of a code repository in a folder of their own, called a project. Part of a project is a set of rule documents, one for each area of the code: how the server is built, how the web front end is built, how people sign in, how things look, how things are named. Which areas a project has depends on what kind of code the repository holds. The tool calls that the shape of the project. There are four shapes: a server, a web front end, both, or neither, the last being a repository that is only documents.

When a developer registers a repository that already has code in it, the tool should not ask what the shape is. The code already says. This slice builds the part that reads the answer out of a repository.

It looks in two kinds of place. The first is the list of libraries the repository declares it depends on. A repository can declare them once at its top, or it can be several packages in one repository, each in its own folder under a few customary parent folders, with a list each. The tool reads the list at the top and one level into those parent folders, and no deeper. A library that is known as a server framework means the repository holds a server. A library that is known as a front-end framework means it holds a web front end. The second kind of place is a handful of customary folders and files whose mere presence says the same thing. The tool already knew those; they stay.

Sign-in is decided the same way. When the shape is one that can have sign-in at all, and one of the well-known sign-in libraries is declared, the project gets the rule document for sign-in.

The result is more than the answer. It also lists every sign that led to it: which library was found in which file, or which folder exists. The command that registers a repository prints those, so the developer can see why the tool decided what it did and correct it if it is wrong. A list of libraries that cannot be read is not an error. It is skipped, and its name is reported, so one broken file does not stop a registration.

The lists of known libraries live together in one place in the code, so that adding a framework is a change to one list.

It is its own slice because it reads a folder and returns a value. It needs no home, no git and no command to be built and tested.

## Technical details

- **Back-end** — `src/core/shapes.ts` gains `inferProject(root)`, which returns the shape, whether auth is included, the signs, and the relative paths of the `package.json` files it skipped. It replaces `detectShape`, which is removed with its tests in `test/unit/core.test.ts`.
- **Back-end** — the lists are constants in that file: the server frameworks `@nestjs/core`, `express`, `fastify`, `koa`, `hono`, `@hapi/hapi`, `@apollo/server`; the front-end frameworks `react`, `next`, `vue`, `nuxt`, `svelte`, `@sveltejs/kit`, `@angular/core`, `solid-js`, `astro`; the sign-in libraries `passport`, `@nestjs/passport`, `@nestjs/jwt`, `jsonwebtoken`, `jose`, `next-auth`, `@auth/core`, `better-auth`, `lucia` and every package whose name starts with `@clerk/` or `@auth0/`; the api paths `apps/api`, `packages/api`, `src/main.ts`; the web paths `apps/web`, `packages/web`, `index.html`.
- **Back-end** — it reads `package.json` at the root, then in each direct child folder of `apps/`, `packages/` and `libs/`, in that order, the children sorted by name, and looks at the keys of `dependencies` and `devDependencies`. It reads no deeper.
- **Back-end** — a server framework or an api path means api; a front-end framework or a web path means web. Both give `both`, one gives `api` or `web`, neither gives `docs-only`. Auth is included when `supportsAuth(shape)` holds and a sign-in library was found.
- **Back-end** — each match is one sign, in the order found, dependencies before paths: its kind (`api`, `web` or `auth`) and where, as `<dependency> in <path of the package.json>` or `the path <path>`, with paths relative to the root and written with forward slashes. Auth signs are kept only when the shape has auth.
- **Back-end** — a `package.json` that cannot be read or is not JSON is skipped and its relative path returned; the others are still read.

## Acceptance criteria

- [x] `(unit)` a server framework in the `dependencies` of the root `package.json` gives `api`, a front-end framework in its `devDependencies` gives `web`, both give `both`, and a repository with neither gives `docs-only`
- [x] `(unit)` a framework in the `package.json` of a direct child of `apps/`, `packages/` or `libs/` counts, and one a level deeper does not
- [x] `(unit)` each of `apps/api`, `packages/api` and `src/main.ts` alone gives `api`, and each of `apps/web`, `packages/web` and `index.html` alone gives `web`
- [x] `(unit)` auth is included when the shape has it and a sign-in library is found, a package under `@clerk/` or `@auth0/` included; it is not included without one, nor for `docs-only`
- [x] `(unit)` the signs name the kind and the place of each match, such as `api` with `express in package.json` and `web` with `the path apps/web`, in the order found, and hold no auth sign for `docs-only`
- [x] `(unit)` a `package.json` that is not JSON is skipped, its relative path is returned, and the other files still decide the shape
- [x] `(read)` the lists of frameworks, sign-in libraries and paths are constants in `src/core/shapes.ts` and appear nowhere else under `src/`, and `detectShape` is gone

## References

- [Roadmap item](../../roadmap/07-register-a-repository-with-msg-add-repo/README.md) — the full picture

## Implement with

No project skill covers this; work directly from this file.
