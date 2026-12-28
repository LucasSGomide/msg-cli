# Stack

What the project is built with, and how it is run, checked and deployed. What breaks
when set up the obvious way is a rule under the part it breaks. Names are in the naming
doc, where code goes in the architecture doc, what a person sees in the design doc.

Rules are numbered so that a roadmap item, a task or a review can cite one, as `S-1`. A
number is never changed or reused. A gap in the numbers is a rule that does not apply to
this project, or one that was removed.

## Toolchain

- **S-1** The language is TypeScript in strict mode, set in a root `tsconfig.base.json`
  that every package extends. Node is one LTS version, pinned in `.nvmrc` and
  `engines.node`, and pnpm is pinned in `packageManager`: one workspace, one lockfile.
- **S-2** Take the latest stable release of each dependency on the day the repository is
  first built, or the newest that the others accept, and pin it exactly: no `^`, no `~`,
  no release candidate. Where this doc names a major, a rule depends on it.
- **S-3** Lint is oxlint and formatting is Prettier. Where oxlint has no rule for a ban
  the architecture doc gives lint, `pnpm lint` also runs a script for it. In the oxlint
  file, each override restates every import ban that applies to its files: a later
  override replaces an earlier one whole, so a partial one silently drops bans.

## Commands

- **S-4** The root `package.json` holds these scripts, and each runs across the whole
  workspace: `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test`,
  `pnpm build` and `pnpm dev`. All but `pnpm dev` are the checks, and msg runs exactly
  these to accept a task. There is no Makefile.
- **S-5** Tests are Vitest, set up once: `vitest` is a root dev dependency, and the root
  `vitest.config.ts` lists every package under `test.projects`. So
  `pnpm vitest run <path to a test file>` runs one file from the repository root: msg
  runs a task's own tests that way.
- **S-6** There is no CI at the start: the checks of S-4 run on the machine that builds.
  Add CI, running the same five, when a second person pushes to the repository.
<!-- when: api -->
- **S-7** `pnpm codegen` rewrites what is generated from code and committed, starting
  with the contract, `packages/api/openapi.json`. `pnpm build` runs it once the API is
  compiled, and fails when a file changed: stale generated code is never accepted.
<!-- end -->

<!-- when: api -->
## The API

- **S-8** The API is NestJS on the Fastify adapter, wrapped for Lambda by
  `@fastify/aws-lambda`. It uses `@nestjs/cqrs` for the buses, `class-validator` for
  DTOs, `@nestjs/config` for the environment and `@nestjs/swagger` for the contract.
- **S-9** `nest build` compiles the API into `packages/api/dist`, and whatever runs it
  outside a test runs that output: the Lambda and every command-line tool. An esbuild
  runner such as `tsx` drops the decorator metadata that injection needs.
- **S-10** One function, `configureApplication(app)`, makes every application-wide
  setting, such as the validation pipe and the exception filter. `main.ts`, the Lambda
  entry and the test application all call it: a setting made in one of them only is
  missing in production, or in the tests.
- **S-11** Answer a request only when all its work is done: Lambda freezes the process
  when the handler returns, and a promise still running finishes late or never.
- **S-12** In a response DTO, a property that may be `null` declares its `type`, and an
  answer that wraps a list declares the type of its items. Without them the contract
  says `object`, and every client generated from it gets a wrong type.
- **S-13** The API's Vitest project compiles with SWC (`unplugin-swc`), with decorator
  metadata on: Vitest's own compiler drops it, as in S-9, and Nest injects `undefined`.
  A test through HTTP calls the application with Fastify's `inject`, on no port.

<!-- end -->
<!-- when: web -->
## The web app

- **S-14** The web app is React, built by Vite into static files in `packages/web/dist`.
  Routing is TanStack Router with routes declared in code, without its file-based
  plugin. Forms are react-hook-form with a zod schema.
- **S-15** Styling is Tailwind 4 through `@tailwindcss/vite`, with no
  `tailwind.config.*`. The design doc's tokens are the theme, under `@theme` in
  `packages/web/src/styles.css`, which first clears Tailwind's own palette with
  `--color-*: initial`: a colour that is not a token does not exist.
- **S-16** The theme is never `@theme inline`, which copies each value into its classes:
  the dark values, which override the same variables, would never show.
- **S-17** The design doc's components start from shadcn/ui: its tool copies each one
  into `packages/web/src/shared/ui/`, where it is restyled to the tokens and owned like
  any other file. It is not a dependency.
- **S-18** shadcn's class helper, `cn`, is built with `extendTailwindMerge`, with the
  design doc's `text-` sizes under `extend.theme.text`. Left alone, it takes
  `text-label` for a colour and drops it beside `text-foreground`.
- **S-19** A value the browser needs is a `VITE_` variable, read as
  `import.meta.env.VITE_NAME` in exactly that dotted form. Vite replaces only that form
  when it builds: read another way, it can work on a laptop and be `undefined` deployed.
<!-- when: api -->
- **S-20** Data from the API is TanStack Query. `pnpm codegen` runs Orval, which writes
  the hooks from the contract into `packages/web/src/api/generated/`, with an MSW
  handler per route and status. Prettier and oxlint ignore that folder.
- **S-21** Orval is set to `clean: true`, so a removed route leaves no file behind, to
  `api/client.ts` as its `mutator`, and to `includeHttpResponseReturnType: false`: that
  function throws outside 2xx, so a hook resolves with the body alone.
- **S-22** Web tests run in jsdom with Testing Library and `user-event`, against one MSW
  server made of Orval's handlers. A request no handler answers fails the test, and a
  test that asserts a value sets the answer itself.
<!-- end -->
<!-- when: !api -->
- **S-23** Web tests run in jsdom with Testing Library and `user-event`.
<!-- end -->

<!-- end -->
<!-- when: api neon -->
## The database: Postgres on Neon

- **S-24** The database is Postgres on Neon: one project in `{{region}}`, beside the
  Lambdas, with one branch per stage. A laptop runs Postgres from Docker Compose and the
  tests run it from Testcontainers, both on the Neon project's Postgres major.
- **S-25** The client is Drizzle over node-postgres (`pg`), not Neon's serverless
  driver: a Lambda has TCP and stays warm. `drizzle-orm` and `drizzle-kit` are pinned
  and upgraded as a pair: they must agree on how a migration is stored.
- **S-26** A schema change is a migration: `pnpm db:generate` writes it from the table
  definitions, it is committed, and `pnpm db:migrate` applies what `DATABASE_URL` lacks.
  Never `drizzle-kit push`, and no address in its config: it only generates.
- **S-27** `nest build` copies the migrations folder into `dist` as an asset: the tool
  that applies them runs compiled (S-9) and looks for the folder beside itself.
- **S-28** Each stage has two secrets. `DatabaseUrl` is Neon's pooled address, with
  `-pooler` in its host, and the API gets it as `DATABASE_URL`. `DatabaseDirectUrl` is
  the direct one, only for migrations: they need one session, and the pooler gives none.
- **S-29** One connection per Lambda: a pool at module level, created on first use, with
  `max` 1 and a 5 second idle timeout when deployed, and an `error` listener that logs.
  Otherwise a burst runs out of connections, an idle Lambda keeps Neon awake, and a
  dropped connection ends the process.
- **S-30** A test file that needs the database (the naming doc gives its name) starts
  its own container in a set-up file and applies the committed migrations: files run in
  parallel, and a broken migration fails the tests. So `pnpm test` needs Docker running.

<!-- end -->
<!-- when: api dynamodb -->
## The database: DynamoDB

This variant is researched from documentation and not yet proven by a project.

- **S-31** The data is in one DynamoDB table per stage, an `sst.aws.Dynamo` in
  `sst.config.ts`. `fields` lists only the key attributes, as strings: a key's type can
  never change. Production sets `deletionProtection`.
- **S-32** The function gets the table through `link`: that is what grants it the right
  to read and write. The table's name still reaches the code as a plain environment
  variable, like every other setting.
- **S-33** The client is DynamoDB-Toolbox over the AWS SDK's document client, built once
  at module level with `removeUndefinedValues` on: without it an `undefined` in an item
  throws. Items are plain objects, never class instances.
- **S-34** The library's `Table` sets `entityAttributeSavedAs: 'entity'` and each
  `Entity` sets `timestamps: false`, as the naming doc asks under The database. Left
  alone, it stores `_et`, `_ct` and `_md`, and the first is fixed once an item exists.
- **S-35** There are no migrations: a new attribute exists once code writes it, and code
  that reads accepts items without it. A change to stored items is a committed script,
  safe to run twice, run under `pnpm sst shell --stage <stage>`: there alone, code reads
  the table's name from SST's `Resource`.
- **S-36** A laptop and the tests use DynamoDB Local in Docker, reached through
  `DYNAMODB_ENDPOINT` and always started with `-sharedDb`: without it each access key
  gets its own database, and two tools see different tables.
- **S-37** DynamoDB Local starts with no table. A command-line tool of the API creates
  it, with the keys of `sst.config.ts`: `pnpm dev` runs it, and so does the set-up file
  of each test file that needs the database, on its own container. So `pnpm test` needs
  Docker running.
- **S-38** DynamoDB Local hides a late read, and the `TransactionConflictException` of
  two writes at once. It does check a write's condition: test conditions there. A
  repository's lookup asks for a consistent read, and nothing just written is read back
  through a global index.

<!-- end -->
<!-- when: auth -->
## Sign-in

- **S-39** Sign-in is Cognito: one user pool per stage (`sst.aws.CognitoUserPool`), with
  the e-mail as username and Cognito's managed login page, version 2. The app has no
  credential form and only ever sees tokens. On production the pool sets
  `deletionProtection`: `removal: 'retain'` keeps buckets and tables only.
- **S-40** The pool has one client: public (no secret), the code flow only, the scopes
  `openid` and `email`. SST's default also allows the implicit flow, which puts tokens
  in the address bar. The client gets an `aws.cognito.ManagedLoginBranding` with
  `useCognitoProvidedValues`: without one, Cognito serves no sign-in page.
- **S-41** The pool takes `domain: { prefix }`, a prefix naming the app and the stage,
  and `transform.domain` sets `managedLoginVersion: 2`: SST adds neither on its own.
<!-- when: web -->
- **S-42** The client's callback and sign-out addresses are the web app's sign-in route,
  on the site's address, or on `http://localhost:5173` when `$dev` is true. The site's
  build needs the client's id and the client needs the site's address: pass the id to
  the site as a `$util.deferredOutput`, resolved once the client exists.
- **S-43** In the browser, the sign-in library is Amplify (`aws-amplify`), set up from
  `VITE_COGNITO_USER_POOL_ID`, `VITE_COGNITO_CLIENT_ID` and `VITE_COGNITO_DOMAIN`, a
  host with no `https://`. With all three, sign-in is on. With none it is off, for a
  laptop, and the visitor counts as signed in. Any other mix stops the app at start.
- **S-44** Read the person's e-mail from the ID token, never with `fetchUserAttributes`:
  Cognito refuses that call without a scope S-40 leaves out, on a deployed stage only.
<!-- end -->
<!-- when: !web -->
- **S-45** The app that signs people in is outside this repository: the client's
  callback and sign-out addresses are a constant list per stage in `sst.config.ts`.
<!-- end -->
<!-- when: api -->
- **S-46** The gateway checks each token with a JWT authorizer: the issuer is
  `https://cognito-idp.{{region}}.amazonaws.com/<pool id>`, the audience the client's
  id. Every route also requires the scope `openid`: an ID token carries none and is
  refused.
- **S-47** The API reads the token's claims where the gateway put them once verified,
  never from the header: `requestContext.authorizer.jwt.claims` of the Lambda event,
  reached as `request.awsLambda.event`. So the Lambda entry wraps Fastify before
  `app.init()`: the wrapper decorates the request, which Fastify refuses once started.
<!-- end -->

<!-- end -->
## Infrastructure

- **S-48** Everything on AWS is declared in the root `sst.config.ts`, with SST 4 as a
  root dev dependency: app `{{app}}`, home `aws`, region `{{region}}`. It names no
  AWS profile: SST uses the credentials of the shell that runs it.
- **S-49** The project has these stages and no other: {{stage_list}}.
  `app()` throws on any other name: without that, a command with no `--stage` quietly
  builds a whole new copy of the app under the user's name.
- **S-50** Production sets `removal: 'retain'` and `protect: true`, so a mistake cannot
  remove it. Every other stage sets `removal: 'remove'`, so it is cheap to rebuild.
<!-- when: api -->
- **S-51** A secret is an `sst.Secret`, set per stage with `pnpm sst secret set` and
  applied by the next deploy. It reaches the code as a plain environment variable on the
  function, never through SST's `Resource`: the config file stays the only reader.
- **S-52** The API is one `sst.aws.ApiGatewayV2` in front of one `sst.aws.Function`,
  with routing done by Nest. Each verb is its own route on `/{proxy+}`: `GET`, `POST`,
  `PUT`, `PATCH` and `DELETE`. There is no `$default` route and no `OPTIONS` route.
<!-- when: auth -->
- **S-53** CORS is set on the gateway: any origin, the verbs of S-52, the headers
  `authorization`, `content-type` and `x-request-id`, and `x-request-id` exposed. The
  gateway then answers the browser's preflight itself. A `$default` route would catch it
  behind the authorizer, where it carries no token, and answer every one with a 401.
<!-- end -->
<!-- when: !auth -->
- **S-54** CORS is set on the gateway: any origin, the verbs of S-52, the headers
  `content-type` and `x-request-id`, and `x-request-id` exposed. The gateway then
  answers the browser's preflight itself, and no route has to.
<!-- end -->
- **S-55** The gateway throttles every route at 10 requests a second, burst 20, through
  `transform.stage.defaultRouteSettings`: a flood never reaches a Lambda.
- **S-56** The function's `handler` is the compiled entry,
  `packages/api/dist/entry-point/lambda/http.handler`, never the source (S-9).
  `nodejs.format` names the module format `nest build` emits, and `runtime` the Node
  major of S-1, an LTS that SST offers: neither is left to SST's default.
- **S-57** SST still bundles that file, and the bundle fails on a package that Nest or a
  library asks for only when it is installed, such as `@nestjs/microservices`,
  `@nestjs/websockets` or `class-transformer/storage`. List each one the build names in
  `nodejs.esbuild.external`: never install it.
<!-- when: neon -->
- **S-58** With `pg`, the list of S-57 also holds `pg-native`.
<!-- end -->
<!-- end -->
<!-- when: web api|auth -->
- **S-59** The web app is an `sst.aws.StaticSite` on `packages/web`, run by that
  package's scripts: `build` is `pnpm build` and uploads `dist`, `dev` is `pnpm dev` at
  `http://localhost:5173`. SST builds it during the deploy, with every `VITE_` value in
  `environment`: they are outputs of other resources, known only then.
<!-- end -->
<!-- when: web !api !auth -->
- **S-60** The web app is an `sst.aws.StaticSite` on `packages/web`, run by that
  package's scripts: `build` is `pnpm build` and uploads `dist`, `dev` is `pnpm dev` at
  `http://localhost:5173`. SST builds it during the deploy: it is never built by hand
  and uploaded.
<!-- end -->

## Running locally

- **S-61** `pnpm dev` runs the project on a laptop with hot reload, and touches nothing
  on AWS. It starts:
<!-- when: api neon -->
  - Postgres from the root `compose.yaml`, database `{{app}}`, and waits until it is
    healthy: the API does not retry its database at boot.
<!-- end -->
<!-- when: api dynamodb -->
  - DynamoDB Local from the root `compose.yaml`, then its table (S-37).
<!-- end -->
<!-- when: api !auth -->
  - the API in watch mode.
<!-- end -->
<!-- when: api auth -->
  - the API in watch mode, in the open mode the architecture doc gives a laptop.
<!-- end -->
<!-- when: web !auth -->
  - the Vite server, at `http://localhost:5173`.
<!-- end -->
<!-- when: web auth -->
  - the Vite server, at `http://localhost:5173`, with sign-in off (S-43).
<!-- end -->
<!-- when: api web -->
- **S-62** `pnpm dev` has no gateway, so Nest answers CORS itself, and only when
  `WEB_ORIGIN` is set: on AWS the gateway does. Give `enableCors` the whole options
  object, with that origin and the verbs of S-52: given an origin alone, Fastify quietly
  allows only `GET`, `HEAD` and `POST`.
<!-- end -->
<!-- when: api -->
- **S-63** `pnpm stage:dev <stage>` builds the API and runs `sst dev` on that stage, for
  what needs real AWS addresses: this laptop answers the stage's calls from `dist`. It
  leaves the stage's functions as stubs that time out: never on production, and deploy
  the stage again when done.
<!-- end -->
<!-- when: !api auth -->
- **S-64** `pnpm stage:dev <stage>` runs `sst dev` on that stage: the local Vite server
  against the stage's real user pool, to try sign-in. Meanwhile the stage's client sends
  people back to this laptop (S-42): never on production, and deploy the stage again
  when done.
<!-- end -->

## Deploying

<!-- when: api -->
- **S-65** `pnpm stage:deploy <stage>` deploys one stage. It runs these in order and
  stops at the first that fails:
  - `pnpm build`: the function is made from `packages/api/dist`.
<!-- when: neon -->
  - the migrations, on the stage's database: new code never meets an old schema.
<!-- end -->
<!-- when: web -->
  - `sst deploy --stage <stage>`, which also builds the site and uploads it.
<!-- end -->
<!-- when: !web -->
  - `sst deploy --stage <stage>`.
<!-- end -->
<!-- when: neon -->
- **S-66** The migration step reads `DatabaseDirectUrl` with `pnpm sst secret list`,
  which works before a stage's first deploy: `sst shell` does not.
<!-- end -->
<!-- end -->
<!-- when: !api -->
- **S-67** `pnpm stage:deploy <stage>` deploys one stage: it runs `sst deploy` on it,
  which builds the site and uploads it.
<!-- end -->
