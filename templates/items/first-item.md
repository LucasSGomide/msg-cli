# {{number}} — {{title}}

**Kind:** {{kind}} · **Depends on:** — · **Status:** planning

## Problem

The repository of {{app}} has no code yet. Nothing in it can run, and no check can pass or fail. The first feature needs somewhere to start: a repository where every part already runs and every check passes.

## User needs

- **UN1** As the person who builds {{app}}, I need a repository where every part runs and every check passes, so that the first feature starts from working code.

## Requirements

- **FR1** (UN1) On a fresh clone, `pnpm install` works and the five checks pass: `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` and `pnpm build`.
<!-- when: api -->
- **FR2** (UN1) The API answers `GET /health` with a 200.
<!-- end -->
<!-- when: api auth -->
- **FR3** (UN1) The API answers a signed-in user, and answers anyone else with a 401. On a laptop, one setting lets every request in as one fixed user.
<!-- end -->
<!-- when: api neon -->
- **FR4** (UN1) A first migration creates one table. One repository saves a row to it and loads it again, and a test proves that against a real database.
<!-- end -->
<!-- when: api dynamodb -->
- **FR4** (UN1) A command creates the table on a laptop. One repository saves an item to it and loads it again, and a test proves that against a real database.
<!-- end -->
<!-- when: web -->
- **FR5** (UN1) The web app shows one page, at `/`.
<!-- end -->
<!-- when: web auth -->
- **FR6** (UN1) A signed-out visitor who opens a page is sent to the sign-in screen, and lands on that page after signing in.
<!-- end -->
- **FR7** (UN1) `pnpm dev` runs every part on a laptop, and touches nothing on AWS.
- **FR8** (UN1) `sst.config.ts` declares everything the project needs on AWS, and nothing is deployed.

## Out of scope

- Deploying to AWS. A person does it once the build is done: see "After the build", at the end of Work.
- Any feature of {{app}}. This item only proves that each part runs.
- CI. The checks run on the machine that builds, until a second person pushes (S-6).
<!-- when: web -->
- The components of the design doc that the first pages do not use. A feature adds each one when it needs it.
<!-- end -->
<!-- when: api auth -->
- A public route. For now, every route needs a signed-in user.
<!-- end -->

## Design

<!-- when: web -->
**Design:** none. The first screen is a placeholder, made only of components the design doc already describes.
<!-- end -->
<!-- when: !web -->
**Design:** none. The project has no web app.
<!-- end -->

## Rules

These rules shape this item. The four standards docs hold the rest, and every rule in them applies.

- A-53: write each test first, and see it fail before you write the code.
- A-1: code goes in the packages, in `sst.config.ts` and in `scripts/`, and nowhere else.
- S-1, S-2: TypeScript is strict. Node, pnpm and every dependency are pinned to one exact version.
- S-3, S-4, S-5: oxlint, Prettier and Vitest are set up once, at the root. The root scripts are the checks.
- N-4, N-9, N-21: a TypeScript file is named `kebab-case.<purpose>.ts`, with a suffix from the list. Its test sits beside it.
- A-50: each package reads the environment in one file, and stops at start on a bad value.
<!-- when: api -->
- S-8, S-9, S-10: the API is NestJS on Fastify. It runs from its compiled output, and one function makes every application-wide setting.
- A-3: the API has five layers, and lint decides what each one may import.
- A-5, A-6, A-7: a route runs one use case. Its controller passes it to a bus, and one handler does the work.
- A-13, A-14: the API throws four errors and no other. One filter gives every error the same body.
- A-51, A-52: the API logs at its edges only, and every request has an id.
- A-11, S-7: `pnpm codegen` writes the contract from the code. Nobody writes it by hand.
- S-13: the tests of the API compile with SWC. A test through HTTP uses Fastify's `inject`.
<!-- end -->
<!-- when: api auth -->
- A-41, S-46: the gateway checks the token before any code of the API runs.
- A-42, A-43, S-47: one guard reads the user's id from what the gateway passes on. Everything below it takes `userId` as a parameter.
- A-45: every route needs a signed-in user, and so does `GET /health`.
- A-46: on a laptop, one setting opens the API as one fixed user. The API refuses to start that way once it is deployed.
<!-- end -->
<!-- when: api neon -->
- S-24, S-25, S-26: the database is Postgres, read and written through Drizzle. A change to a table is a migration.
- A-16, A-19, A-20: a repository saves and loads a thing whole, with all its parts. The table definitions live in `config/database/`. A request has one transaction.
- N-28, N-31, N-32, N-33: how the table, its file, the migration and the repository are named.
- N-22, S-30: a test that needs the database is named `<name>.integration.test.ts`, and starts its own container.
<!-- end -->
<!-- when: api neon auth -->
- N-29, A-44: a row that belongs to a user holds that user's id in `user_id`, and every method of the repository filters by it.
<!-- end -->
<!-- when: api dynamodb -->
- S-31, S-33, S-34: the data is in one DynamoDB table, read and written through DynamoDB-Toolbox.
- A-16, A-23, A-24, A-25: a repository saves and loads a thing whole, with all its parts. Only `infrastructure/` knows the table and its keys.
- N-35, N-36, N-38, N-39: how the table, its keys, its attributes and the repository are named.
- N-22, S-36, S-37: a test that needs the database is named `<name>.integration.test.ts`. It runs on DynamoDB Local, in its own container.
<!-- end -->
<!-- when: api dynamodb auth -->
- N-37, A-44: data that belongs to a user is stored under that user's key, and every method of the repository takes `userId`.
<!-- end -->
<!-- when: web -->
- S-14, S-15: the web app is React, built by Vite. Its routes are declared in code, and its styling is Tailwind 4.
- A-28, A-29, A-30, A-31: where a file of the web app goes, what it may import, and what a page alone may do.
- D-19, D-21: every colour and size is a token in `styles.css`, and both themes ship.
- D-23, S-17, A-32: a screen is made of the design doc's components. They start from shadcn/ui and live in `shared/ui/`.
- D-1, D-37: the words are plain, and every screen meets WCAG 2.2 level AA.
<!-- end -->
<!-- when: web api -->
- A-2, A-36: the web app knows the API only through its generated client, and every request goes through `api/client.ts`.
- S-20, S-21, S-22: `pnpm codegen` also writes that client, with Orval. The web tests run against the handlers it writes.
<!-- end -->
<!-- when: web !api -->
- S-23: the web tests run in jsdom, with Testing Library.
<!-- end -->
<!-- when: web auth -->
- A-47, A-48: one file knows the sign-in library. One layout route guards the pages of a signed-in user and keeps the way back.
- S-43: in the browser, sign-in is on when its three variables are set, and off on a laptop.
- D-18, N-42: the app asks for no email and no password. Its sign-in screen is `/sign-in`, with one "Sign in" button.
<!-- end -->
- S-48, S-49, S-50: everything on AWS is declared in `sst.config.ts`. It knows these stages and no other: {{stage_list}}. Production cannot be removed by mistake.
- N-45, N-46, N-47: how the app, its stages and its resources are named.
<!-- when: api -->
- S-52, S-55, S-56: one gateway stands in front of one function. It throttles every route, and the function runs the compiled API.
<!-- end -->
<!-- when: api neon -->
- S-28, S-29: each stage has two secrets for its database, and each function keeps one connection.
<!-- end -->
<!-- when: auth -->
- S-39, S-40, S-41: sign-in is a Cognito user pool, with one public client and the login page that Cognito hosts.
<!-- end -->
<!-- when: web api|auth -->
- S-59: the web app is a static site, and SST builds it during the deploy.
<!-- end -->
<!-- when: web !api !auth -->
- S-60: the web app is a static site, and SST builds it during the deploy.
<!-- end -->
- S-61: `pnpm dev` runs the project on a laptop, with hot reload.

## Work

Build the parts in the order below. A part is done when its tests pass and the five checks pass.

### The workspace

- The root holds `package.json`, named `{{app}}`, with the scripts `typecheck`, `lint`, `format:check`, `test`, `build` and `dev`.
- The root holds `.gitignore` before anything is installed. It names what the commands make: `node_modules`, every `dist` and `.sst`. msg commits every file that git does not ignore.
- The root also holds `pnpm-workspace.yaml`, `tsconfig.base.json`, `.nvmrc`, `vitest.config.ts`, and the files of oxlint and Prettier.
<!-- when: api -->
- `packages/api` is the package `@{{app}}/api`.
<!-- end -->
<!-- when: web -->
- `packages/web` is the package `@{{app}}/web`.
<!-- end -->
- The five checks pass while each package is still almost empty.
<!-- when: api -->

### The API

- `packages/api/src` holds `main.ts` and the five layer folders. Lint refuses an import that a layer may not make.
- The one route is `GET /health`. It answers 200 with `{ "status": "ok" }`.
- The route is one query, `get-health`. It has the parts A-5 names: a controller, a handler, a mapper and a response DTO. Its operation id is `getHealth`.
- N-24 asks for a plural noun in a route. Health is one state, not a list, so this route stays singular.
- The error filter, the four errors, the request id and the environment file are built now: every later route needs them.
- `pnpm codegen` writes the contract to `packages/api/openapi.json`, and `pnpm build` fails when that file is stale.
- The Lambda entry is `entry-point/lambda/http.ts`. Nothing calls it before the first deploy.
- A test calls `GET /health` through HTTP and gets that answer.
<!-- end -->
<!-- when: api auth -->

### Who is calling

- One guard reads the user's id from what the gateway passes on, and the controller hands it on as `userId`.
- A request the gateway did not check, or one whose token is not an access token, gets a 401.
- One setting, read from the environment, opens the API on a laptop: every request then counts as one fixed user.
- With that setting on, the API refuses to start once it is deployed.
- Tests prove all three: the 401, the fixed user, and the refusal to start.
<!-- end -->
<!-- when: api neon -->

### The database

- The root `compose.yaml` runs Postgres on a laptop, with a database named `{{app}}`.
- `config/database/` holds the connection, the table definitions in `schema/` and the migrations in `migration/`.
- `pnpm db:generate` writes a migration from the table definitions, and `pnpm db:migrate` applies it.
- A request opens one transaction, and a repository finds it in the context of the request.
- The first table holds a sample: a note with a title. In code it is `Note`, its table is `notes`, its migration is `create_notes` and its repository is `NoteDrizzleRepository`.
<!-- when: auth -->
- A note belongs to a user: the table has a `user_id` column, and every method of the repository takes `userId`.
<!-- end -->
- A test saves a note and loads it again, on a Postgres container that the test starts. From here on, `pnpm test` needs Docker running.
- The note has no route. It only proves the way to the database, and the first feature keeps it or replaces it.
<!-- end -->
<!-- when: api dynamodb -->

### The database

- The root `compose.yaml` runs DynamoDB Local on a laptop.
- A command-line tool of the API creates the table there, with the keys `pk` and `sk`.
- `infrastructure/database/` holds the client, the table, and the stored shape of each kind of item.
- The first item is a sample: a note with a title. In code it is `Note`, its key starts with `NOTE#`, and its repository is `NoteDynamoRepository`.
<!-- when: auth -->
- A note belongs to a user: its partition key is `USER#<userId>`, and every method of the repository takes `userId`.
<!-- end -->
- A test saves a note and loads it again, on a DynamoDB Local container that the test starts. From here on, `pnpm test` needs Docker running.
- The note has no route. It only proves the way to the database, and the first feature keeps it or replaces it.
<!-- end -->
<!-- when: web -->

### The web app

- `packages/web/src` holds `main.tsx`, `styles.css` and the folders the architecture doc lists.
- `styles.css` declares every token of the design doc, light and dark.
- The one page is `HomePage`, at `/`, in `features/home/`. Its heading is "Home", and its one line says "{{app}} is running."
- The page is made of `AppShell` and `PageHeader`. Only the components the first pages use are built now.
- A test renders the page and finds its heading.
<!-- end -->
<!-- when: web api -->
- `pnpm codegen` also writes the client of the API into `src/api/generated/`, and `src/api/client.ts` is the one function that calls the API.
- The page calls nothing yet. The first feature that loads data uses the client.
<!-- end -->
<!-- when: web auth -->

### Sign-in in the web app

- `src/api/session.ts` is the one file that knows the sign-in library. The rest asks a plain session object.
- The sign-in screen is at `/sign-in`. It is a `bare` screen with one `Button`, "Sign in", which opens the login page that Cognito hosts.
- `/` sits under the layout route for the pages of a signed-in user. Its guard sends a signed-out visitor to `/sign-in` and keeps the way back.
- After signing in, the visitor lands on the page first asked for. A way back that leaves this app is not followed.
- `AppShell` shows the person's email and "Sign out".
- On a laptop sign-in is off, and the visitor counts as signed in.
- Tests hand the router a session that is not real: one signed out, one signed in.
<!-- end -->

### Running on a laptop

- `pnpm dev` starts every part with hot reload, as S-61 lists them, and touches nothing on AWS.
<!-- when: api web -->
- A laptop has no gateway, so the API itself tells the browser that the web app may call it (S-62).
<!-- end -->

### The infrastructure

- `sst.config.ts` declares the app `{{app}}`, in the region `{{region}}`. It refuses a stage that is not one of these: {{stage_list}}.
<!-- when: api -->
- `Api` is the gateway, and `ApiHandler` the function behind it.
<!-- end -->
<!-- when: api neon -->
- `DatabaseUrl` and `DatabaseDirectUrl` are the two secrets of the database.
<!-- end -->
<!-- when: api dynamodb -->
- `Table` is the one table.
<!-- end -->
<!-- when: web -->
- `Web` is the site.
<!-- end -->
<!-- when: auth -->
- `Auth` is the user pool, and `AuthClient` its client.
<!-- end -->
<!-- when: api auth -->
- The gateway checks the token of every route against that pool.
<!-- end -->
<!-- when: auth !web -->
- The app that signs people in is not in this repository. `sst.config.ts` lists its callback and sign-out addresses for each stage (S-45), and a person fills them in before the first deploy.
<!-- end -->
<!-- when: api|auth -->
- The root scripts `stage:deploy` and `stage:dev` exist. Nobody runs them in this item, and nothing is deployed.
<!-- end -->
<!-- when: !api !auth -->
- The root script `stage:deploy` exists. Nobody runs it in this item, and nothing is deployed.
<!-- end -->
- No test can reach AWS. `pnpm typecheck` checks the file, and a person reads it against the stack doc.

After the build:

- The build deploys nothing. A person does the first deploy, in the order of this list.
- Open a shell that holds the credentials of the AWS account. `sst.config.ts` names no profile (S-48).
<!-- when: api neon -->
- Create the Neon project in `{{region}}`, with one branch for each stage (S-24).
- Set the two secrets of the stage with `pnpm sst secret set`: `DatabaseUrl` is the pooled address, and `DatabaseDirectUrl` the direct one (S-28).
<!-- end -->
<!-- when: auth !web -->
- Fill in the callback and sign-out addresses of the app that signs people in, in `sst.config.ts` (S-45).
<!-- end -->
- Pick a stage from these: {{stage_list}}. Start with one that is not production, when there is one: it is cheap to remove and build again (S-50).
<!-- when: api -->
- Run `pnpm stage:deploy <stage>` (S-65).
<!-- end -->
<!-- when: !api -->
- Run `pnpm stage:deploy <stage>` (S-67).
<!-- end -->
<!-- when: api !auth -->
- Call `GET /health` at the address the deploy prints. It answers 200.
<!-- end -->
<!-- when: api auth -->
- Call `GET /health` at the address the deploy prints, with no token. It answers 401: the gateway lets in only a signed-in user (A-41).
<!-- end -->
<!-- when: web !auth -->
- Open the site at the address the deploy prints. It shows the same page as on the laptop.
<!-- end -->
<!-- when: web auth -->
- Open the site at the address the deploy prints. It sends you to the sign-in screen.
<!-- end -->

## Decisions
