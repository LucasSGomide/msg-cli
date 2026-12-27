# Architecture

Where a file goes, what it may import, how the parts work together, and how the code is
tested. Names are in the naming doc, tools in the stack doc, what a person sees in the
design doc.

Rules are numbered so that a roadmap item, a task or a review can cite one, as `A-1`. A
number is never changed or reused. A gap in the numbers is a rule that does not apply to
this project, or one that was removed.

## Layout

- **A-1** The repository is one workspace, and code has no home outside these:
<!-- when: api -->
  - `packages/api`: the API.
<!-- end -->
<!-- when: web -->
  - `packages/web`: the web app.
<!-- end -->
  - `sst.config.ts`, at the root: all the infrastructure.
  - `scripts/`, at the root: the scripts that the root commands run.
<!-- when: api web -->
- **A-2** The web app never imports a file of `packages/api`, not even a type: that
  would tie the two builds together. It knows the API only through its generated client.
<!-- end -->

<!-- when: api -->
## The layers of the API

- **A-3** `packages/api/src` holds `main.ts` and five folders, one per layer, and lint
  lets each import only what its row allows. When lint refuses an import, move the code.

  | Layer | Holds | May import |
  | --- | --- | --- |
  | `domain/` | the business rules, as plain classes | nothing: no other layer, no framework |
  | `application/` | the use cases: commands, queries and their handlers | `domain/`, plus the framework's decorators for injection and handlers |
  | `entry-point/` | what lets the outside in: HTTP in `http/`, the Lambda handler in `lambda/`, jobs, command-line tools | `application/`, `domain/`, `config/` |
  | `infrastructure/` | what reaches out, behind interfaces the two inner layers declare | `application/`, `domain/`, `config/` |
  | `config/` | the wiring: the environment, and the only modules that bind an interface to a class | every layer |

- **A-4** A handler calls an outside service through an interface in
  `application/port/`, implemented in `infrastructure/adapter/`: a test gives it a fake.

## One use case, end to end

- **A-5** Each route runs one use case, a command that changes something or a query that
  reads. Both go: request DTO → controller → bus → one handler → mapper → response DTO.
- **A-6** A controller, in `entry-point/http/controller/`, only passes things on: one
  command or one query onto a bus, and the result to a mapper. It injects the two buses
  and nothing else, and holds no `if` about the domain.
- **A-7** One command or query per file, its handler in the file beside it, in
  `application/command/` or `application/query/`. A handler has one public method,
  `execute`, and never calls another handler or a bus: shared logic moves to the domain.
- **A-8** A business rule lives in a domain class, never in a handler or a controller.
  An aggregate (a thing with an id that owns its parts) is in `domain/aggregate/`, a
  part in `domain/entity/`, a value with no id in `domain/value-object/`.
- **A-9** A domain class has a private constructor and a static `create(props)` that
  checks every rule: so an invalid object cannot exist. It has no public setter: it
  changes through methods named for what happens, such as `complete()`.
- **A-10** A handler returns a domain object or a plain read model, never a DTO. One
  mapper per resource, in `entry-point/http/mapper/`, is the only code that builds that
  resource's response DTOs, and it only copies fields.
- **A-11** The contract is generated from the controllers and the DTOs, never written by
  hand. So a route declares in code its answer and each error it can give.

## Validation and errors

- **A-12** A request DTO, in `entry-point/http/dto/`, checks shape only: present, type,
  format. Lengths, allowed values and every other rule are checked by the domain class:
  so a rule has one home and holds for every caller.
- **A-13** The domain and the handlers throw four errors and no other: plain classes in
  `domain/error/`, each with a message and an optional `field`, the one at fault.

  | Error | Means | Status |
  | --- | --- | --- |
  | `InvalidInputError` | the input is malformed, or a value breaks a rule of its own field, such as a length | 400 |
  | `NotFoundError` | the thing asked for does not exist | 404 |
  | `ConflictError` | it clashes with something that already exists | 409 |
  | `RuleViolationError` | every value is valid, but the state of a thing forbids it, such as archiving twice | 422 |

- **A-14** One exception filter gives every error the same body,
  `{ statusCode, message, field }`, where `field` is `null` when no field is at fault. A
  request that fails its DTO takes the same path, naming the first field that failed. An
  error the framework raises below 500, such as an unknown route, keeps its status.
- **A-15** Anything else is a 500: logged with its stack, answered with a fixed message
  that says nothing about the inside. When something outside fails, `infrastructure/`
  logs the operation and lets the 500 happen: it never makes it one of the four.

<!-- when: db -->
## Repositories and transactions

- **A-16** A repository loads, saves and deletes whole aggregates, and nothing else.
  `save` creates or updates and returns what it saved; a lookup returns `undefined` when
  nothing matches. Its interface is in `domain/repository/`, its implementation in
  `infrastructure/repository/` beside a mapper between stored data and the aggregate.
- **A-17** A command handler loads one aggregate, calls one method on it and saves or
  deletes it. It decides whether a lookup that found nothing is a `NotFoundError`.
- **A-18** A query never loads an aggregate. Its handler asks a DAO: an interface in
  `application/dao/`, implemented in `infrastructure/dao/`, that returns a read model
  shaped for the answer. Every read takes this path, however small.
<!-- when: neon -->
- **A-19** A table definition is never a domain class. `config/database/` holds the
  connection, the table definitions in `schema/` and the migrations in `migration/`.
- **A-20** A request has one transaction, opened at the entry point and kept in its
  context. Repositories and DAOs find it there: none takes it as a parameter.
- **A-21** A check that needs a read ("is this title taken?") is an injectable validator
  beside the command. The handler calls it before saving, and it throws `ConflictError`.
- **A-22** A list answers `{ items, page, pageSize, total }`. `page` starts at 1, and
  `pageSize` is 20 by default and refused above 100.
<!-- end -->
<!-- when: dynamodb -->
- **A-23** All aggregates share one table, and only `infrastructure/` knows its keys and
  items. Every read uses a key or an index made for it, never a scan: so list the reads
  a feature needs before choosing its keys.
- **A-24** `infrastructure/database/` holds the client and the table, and the stored
  shape of each kind of item in a file of its own: its repository and its DAO share it.
- **A-25** No transaction spans a request. `save` writes every item of the aggregate in
  one transactional write, all or none, with a condition where a rule must hold at that
  moment: "not there yet" to create, an unchanged `version` to update.
- **A-26** A failed condition is not a failure: the repository throws `ConflictError`. A
  validator, an injectable check beside the command that reads before the save, is only
  for what no condition can check: two requests can pass a read together.
- **A-27** A list answers `{ items, nextCursor }`, with `null` on the last page. The
  caller sends `limit` (20 by default, at most 100) and that cursor: never an offset.
<!-- end -->

<!-- end -->
<!-- end -->
<!-- when: web -->
## The web app

- **A-28** `packages/web/src` holds `main.tsx`, `styles.css` and these folders only:
  - `app/`: the router, the providers and the routes that wrap pages in `AppShell`.
  - `features/<feature>/`: one folder per feature, holding only `pages/`, `components/`,
    `hooks/`, `stores/`, `utils/`, `types/` and `mocks/`.
  - `shared/`: `ui/` for the design doc's components, `hooks/` and `lib/` for the rest.
<!-- when: api !auth -->
  - `api/`: `client.ts`, which alone calls the API, and `generated/`.
<!-- end -->
<!-- when: api auth -->
  - `api/`: `client.ts`, which alone calls the API, `generated/` and `session.ts`.
<!-- end -->
<!-- when: !api auth -->
  - `api/`: `session.ts`, the one file that knows the sign-in library.
<!-- end -->
  - `config/`: the one reader of the environment.
- **A-29** Imports go one way, `app/` → `features/` → `shared/`, and lint enforces it. A
  feature never imports another feature. When two must meet, a route component in `app/`
  hands a piece of one to the other's page as a prop.
- **A-30** Routes are declared in code, in one file under `app/`, and each points at one
  page. Search params are validated there: a page never parses the address.
- **A-31** A page is what a route points at, and it alone reads the route and fetches
  data. Every other component renders from its props: so it is tested with no network.
- **A-32** A component of the design doc's inventory lives in `shared/ui/` and knows no
  feature. One made for a single feature lives in its `components/`, built from those.
<!-- when: api -->
- **A-33** The web app holds no business rule: it formats and lays out. Filtering,
  sorting and what is allowed come from the API, so a rule is written and tested once.
<!-- end -->
<!-- when: !api -->
- **A-34** A rule that is not about showing something lives in a pure function in the
  feature's `utils/`, never inside a component: so it is tested without rendering.
<!-- end -->

<!-- when: api -->
## State, data and forms
<!-- end -->
<!-- when: !api -->
## State and forms
<!-- end -->

- **A-35** A piece of state has one home, the first of these that fits:
<!-- when: api -->
  - what the API returned: the query cache, never copied into a component or a store.
<!-- end -->
  - what a link should carry, such as a filter or a tab: the search params.
  - anything else: the state of the component that uses it. A context store only when
    passing props through many components hurts, and no state library.
<!-- when: api -->
- **A-36** Every request goes through `api/client.ts`, the generated client's too. It
  adds the API's address and a fresh `x-request-id`, and throws an answer outside 2xx as
  its status and body: the gateway's own answers, such as a 429, lack the API's error
  body. Only `pages/` and `hooks/` import the generated client.
- **A-37** After a change succeeds, invalidate every read that shows what it changed, by
  the generated query keys, then navigate: a missed read keeps its old data.
<!-- end -->
- **A-38** A form's schema lives in the feature's `types/`. It is checked when a field
  loses focus and on submit, never on each keystroke.
<!-- when: api -->
- **A-39** A form's own check is a convenience: the API decides. An API error that names
  a `field` is shown under that field, and any other once, for the whole form.
<!-- end -->
- **A-40** A component gets what it depends on from a hook or from the router's context,
  never from an imported singleton: so a test hands in a fake and mocks no module.

<!-- end -->
<!-- when: auth -->
## Identity

<!-- when: api -->
- **A-41** The gateway proves who is calling before any code of the API runs, and
  answers a call without a valid token with a 401. The API does not check the signature
  again: it checks only that the token is an access token.
- **A-42** The user's id is the `sub` claim of that token and nothing else: never a
  body, a path or a query. One guard in `entry-point/http/guard/` reads it, and the
  controller passes it on as the `userId` field of the command or query.
- **A-43** Below the controller, nothing reads the user from the request or from a
  shared context. What needs the user takes `userId` as a parameter.
<!-- when: db -->
- **A-44** Data that belongs to a user is stored with that user's id, and every
  repository and DAO method that touches it takes `userId` and filters by it. What
  belongs to someone else is answered as not found: so nobody learns that it exists.
<!-- end -->
- **A-45** Every route needs a signed-in user. A public route is a decision, marked in
  code on the route and left without the check at the gateway: both or neither.
- **A-46** A laptop has no gateway. One setting puts the API in an open mode, which
  takes a fixed user's id from configuration and refuses to start when deployed.
<!-- end -->
<!-- when: web -->
- **A-47** Only `packages/web/src/api/session.ts` imports the sign-in library. The rest
  asks a plain session object, held in the router's context: a test hands in a fake.
- **A-48** Pages for a signed-in user sit under one layout route. Its guard sends a
  signed-out visitor to the sign-in screen and keeps the way back. The way back is
  followed only when it is a path of this app: anything else could send a person to
  another site.
<!-- when: api -->
- **A-49** The web app sends the access token, never the identity token. On a 401 it
  forgets its tokens, then goes to sign-in: a rejected one left in place blocks it.
<!-- end -->
<!-- end -->

<!-- end -->
<!-- when: api -->
## Configuration and logging
<!-- end -->
<!-- when: !api -->
## Configuration
<!-- end -->

- **A-50** Each package reads the environment in one file,
  `src/config/environment.config.ts`, which checks every variable at start and stops on
  a bad one. Lint lets nothing else read it.
<!-- when: api -->
- **A-51** Log at the edges only, never with `console`: a request refused, a request
  failed, something outside failed. The message is a constant, and the details go in one
  object beside it. A secret or a person's data is never logged.
- **A-52** Every request has an id, the incoming `x-request-id` or a new one. It is
  returned on the response and printed on each log line: one id finds the whole request.
<!-- end -->

## Testing

- **A-53** Work is test first: write the test, see it fail, then write the code. A test
  never seen failing proves nothing.
- **A-54** Tests are as few as they can be while proving behaviour and the critical
  business rules. One more test is one more thing to keep true, not more proof.
- **A-55** One test per behaviour, at the lowest level that can prove it: a lower test
  runs faster and says more exactly what broke.
- **A-56** These are not written: a test with no meaning; a test of documentation or
  wording; a test that repeats what another test proves; a test that provokes an error
  the application does not handle; a test of what a library does; a test of fixtures.
- **A-57** Each thing is proved at one level, with as few tests as can prove it:

  | What is proved | Where | How many |
  | --- | --- | --- |
<!-- when: api -->
  | A business rule | a unit test of the domain class, or of the handler when the rule is in what it orchestrates | one per rule, and one per edge that matters |
<!-- end -->
<!-- when: db -->
  | A repository or a DAO | a test against a real database, never a mock of one | one per method that holds a query |
<!-- end -->
<!-- when: api -->
  | The wiring of a route | a test through HTTP against the whole application | one per route, on its success path |
<!-- end -->
<!-- when: web !api -->
  | A rule in a pure function | a unit test of the function | one per rule, and one per edge that matters |
<!-- end -->
<!-- when: web -->
  | The behaviour of a screen | a component test of the page, used as a person would use it | one per path a person can take |
<!-- end -->
