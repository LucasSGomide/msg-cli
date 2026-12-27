# Naming

What things are called: files, code, tests, routes, cloud resources and git branches.
Where a file goes is in the architecture doc, and the tools are in the stack doc.

Rules are numbered so that a roadmap item, a task or a review can cite one, as `N-1`.
A number is never changed or reused. A gap in the numbers is a rule that does not
apply to this project, or one that was removed.

## Words

- **N-1** Names are English words, spelled out: `description`, not `desc`. Only the short
  forms everyone reads stay, such as `id` and `url`: nobody should have to decode a name.
- **N-2** One thing has one word, everywhere: a note is `note` in a file, a class, a route
  and a test, never `memo` or `item` somewhere else. One search then finds every part.
- **N-3** The singular names one thing and the plural names many: `note.mock.ts` builds
  one note, the route `/notes` lists them. A file or a class about a kind of thing is
  singular, never `notes.mock.ts`.

## Files and folders

- **N-4** Every TypeScript file written by hand is `kebab-case.<purpose>.ts`, as in
  `date-format.util.ts`. The purpose suffix is required: it says what a file is before
  anyone opens it. Any other file is kebab-case with no suffix, named for what it holds.
- **N-5** A folder is kebab-case. One that groups files of one purpose is named for that
  purpose, in one form per package: so a new folder has only one possible name.
<!-- when: api -->
  - In `packages/api`, the singular: `controller/`, `value-object/`, `dto/`.
<!-- end -->
<!-- when: web -->
  - In `packages/web`, the plural: `pages/`, `hooks/`, `mocks/`.
<!-- end -->
- **N-6** A few files have a fixed, plain name and no suffix, because a tool finds them by
  name or because the project has exactly one. They are:
  - each tool's own file, under the name the tool expects, such as `sst.config.ts`.
<!-- when: api -->
  - `main.ts`, which starts the API on a laptop, and a Lambda handler, named for what
    calls it: `http.ts`.
<!-- end -->
<!-- when: web -->
  - `main.tsx`, which starts the web app.
<!-- end -->
<!-- when: api web -->
  - `client.ts`, the one function that calls the API.
<!-- end -->
<!-- when: web auth -->
  - `session.ts`, the one file that talks to the sign-in service.
<!-- end -->
- **N-7** A generated file keeps the name its generator gives it, and nobody renames or
  edits it: the next run would undo that. A file a generator writes once and the project
  then edits is the project's own code, and follows this doc.
- **N-8** No `index.ts` that only re-exports other files. Import from the file itself: the
  path then shows what an import reaches into.

## File suffixes

- **N-9** The purpose suffix comes from the closed list below. A new suffix is a decision:
  the project's owner agrees to it first, and it joins this list in the change that adds
  its first file. A file that fits no suffix usually belongs inside a file that has one.
- **N-10** Any package may hold these:

  | Suffix | The file holds |
  | --- | --- |
  | `.util.ts` | Pure helper functions: no state, no framework |
  | `.type.ts` | A type that several files share. A type one file owns stays in that file |
  | `.config.ts` | Set-up read once when the code starts, such as `environment.config.ts` |
  | `.mock.ts` | A typed factory of test data or of a stand-in, never a JSON file: `noteMock()` |
  | `.setup.ts` | Set-up that tests share. A project has very few |

<!-- when: api -->
- **N-11** `packages/api` adds these:

  | Suffix | The file holds |
  | --- | --- |
  | `.aggregate.ts`, `.entity.ts`, `.vo.ts` | An aggregate, an entity inside one, a value object |
  | `.enum.ts`, `.error.ts` | An enum. A domain error |
  | `.command.ts`, `.command-handler.ts` | One change, and the one handler that runs it |
  | `.query.ts`, `.query-handler.ts` | One read, and the one handler that runs it |
  | `.port.ts`, `.adapter.ts` | An interface to something outside the API, and one implementation of it |
<!-- when: db -->
  | `.repository.ts`, `.dao.ts` | Storage for changes, storage for reads: the interface, or its implementation |
  | `.validator.ts` | A check before a save that needs a read |
<!-- end -->
<!-- when: neon -->
  | `.schema.ts` | The definition of one table |
<!-- end -->
<!-- when: dynamodb -->
  | `.item.ts` | The stored shape of one kind of item |
<!-- end -->
  | `.controller.ts`, `.dto.ts` | An HTTP controller. The shape of a request or of an answer |
  | `.mapper.ts` | A translation from one shape to another, and nothing else |
  | `.guard.ts`, `.filter.ts`, `.interceptor.ts`, `.middleware.ts`, `.decorator.ts`, `.module.ts` | The framework part the suffix names |
  | `.job.ts`, `.cli.ts` | A scheduled job. A command-line entry point |

<!-- end -->
<!-- when: web -->
- **N-12** `packages/web` adds these, ending in `.tsx` where the file holds JSX:

  | Suffix | The file holds |
  | --- | --- |
  | `.page.tsx` | A page: the component a route points at |
  | `.component.tsx` | Any other component |
  | `.hook.ts` | A hook: `use-notes.hook.ts` reads, `use-save-note.hook.ts` changes something |
  | `.store.tsx` | A context store: the provider and the hook that reads it |
  | `.router.ts` | The route tree |

<!-- end -->
- **N-13** The suffixes habit reaches for are left out on purpose: `.spec.ts` is
  `.test.ts`, `.helper.ts` and `.utils.ts` are `.util.ts`, `.types.ts` and `.interface.ts`
  are `.type.ts`.
<!-- when: api -->
  - In the API, a `.service.ts` or a `.use-case.ts` is a command or a query with its
    handler, and a `.client.ts` is a port with its adapter.
<!-- end -->

## Code

- **N-14** A type or an interface is a PascalCase noun with no `I` in front and no `Type`
  behind: `NoteFilter`, not `INoteFilter` or `NoteFilterType`. Props are `<Name>Props`.
- **N-15** A function starts with a verb, and one that converts is `to<Target>`:
  `formatDate`, `toSlug`. A boolean starts with `is`, `has` or `can`: `isArchived`.
- **N-16** A constant is `SCREAMING_SNAKE_CASE` and lives in the file that owns it, as in
  `MAX_TITLE_LENGTH`. An enum member is spelled the same way, and its value is its own
  name: `ARCHIVED = 'ARCHIVED'`. One spelling then holds wherever the value travels.
<!-- when: api -->
- **N-17** A class is its file's name in PascalCase, suffix included:
  `create-note.command-handler.ts` exports `CreateNoteCommandHandler`. An aggregate, an
  entity, a value object and an enum drop the suffix: `note.aggregate.ts` exports `Note`.
- **N-18** A use case is `<verb>-<noun>`, and its command or query, its handler and its
  request DTO share that name: `create-note.command.ts`. The verbs are `create`, `update`,
  `delete`, `get` and `list`, or the domain's own for any other change: `archive-note`.
- **N-19** An implementation shares its interface's base name and adds its technology:
  `mailer.port.ts` holds `MailerPort`, `mailer.ses.adapter.ts` holds `MailerSesAdapter`.
  The injection token is the interface's name as a constant, beside it: `MAILER_PORT`.
- **N-20** An interface's lookup is `find*` and returns `undefined` when nothing matches:
  `findById`, never a `get*` that throws. The caller decides if nothing is an error.
<!-- end -->

## Tests

- **N-21** A test sits beside the file it tests and repeats its whole name:
  `date-format.util.test.ts` tests `date-format.util.ts`. No folder holds tests: a file's
  test is always next to it.
<!-- when: db -->
- **N-22** A test that needs the real database is `<name>.integration.test.ts`. The name
  tells a person, and the test runner, which tests need the database running.
<!-- end -->
- **N-23** `describe` names what is tested, and `it` says one behaviour with its real
  values: `it('trims the title at both ends')`. Never `should`, `works` or a number.

<!-- when: api -->
## The API

- **N-24** A route is a plural noun in kebab-case, and the HTTP method is its only verb:
  `GET /notes`, `POST /notes`, `PATCH /notes/:id`. A change that is not create, update or
  delete is a `POST` named with the use case's verb: `POST /notes/:id/archive`.
- **N-25** Parameters and JSON fields are camelCase, and one piece of data keeps one name
  in every request and answer: `title`, `includeArchived`. An id is `id` on its own thing
  and `<thing>Id` anywhere else, and an instant ends in `At`: `noteId`, `archivedAt`.
- **N-26** An error's `field` is the JSON name of the input at fault, as the request
  spelled it: `title`, never `Title`. A client finds its own field by that name.
- **N-27** Every route has an operation id, the use case's name in camelCase:
  `createNote`, `listNotes`. The contract and every client generated from it name their
  functions after it: the framework's default would leak a class name into them.

<!-- end -->
<!-- when: api db -->
## The database

<!-- when: neon -->
- **N-28** A table is a plural noun in snake_case: `notes`, `note_tags`. A column is
  snake_case behind a camelCase property: `created_at` is `createdAt` in code. A primary
  key is `id`, a foreign key is `<thing>_id`, and an instant ends in `_at`.
<!-- when: auth -->
- **N-29** The column that holds the owner of a row is `user_id`, on every table of data
  that belongs to a user: one name to filter by, whatever the table.
<!-- end -->
- **N-30** An index is `<table>_<columns>_index`, and `<table>_<columns>_unique` when it
  is unique: `notes_title_unique`. A generated name says nothing in an error.
- **N-31** One file defines one table: `note.schema.ts` exports the table as `notes` and
  its row type as `NoteRow`.
- **N-32** A migration is generated with a name, in snake_case, that says what changes:
  `add_note_tags`. Left alone, the generator picks random words.
- **N-33** A repository or a DAO adds `drizzle`, as N-19 says of any implementation:
  `note.drizzle.repository.ts` holds `NoteDrizzleRepository`.
- **N-34** The database is named `{{app}}` on a laptop. A stage's two addresses are the
  secrets `DatabaseUrl`, the pooled one, and `DatabaseDirectUrl`, the direct one.
<!-- end -->
<!-- when: dynamodb -->
- **N-35** The one table is the SST resource `Table`, and its name reaches the code as
  `TABLE_NAME`. Its two key attributes are `pk` and `sk`: plain names, because every kind
  of item shares them. An index is named for what it finds, as in `NotesByTagIndex`.
- **N-36** A key's value is the kind of thing in capitals, `#`, then its id: `NOTE#<id>`.
  A key with several parts joins them with `#`, the widest first:
  `NOTE#<id>#COMMENT#<id>`.
<!-- when: auth -->
- **N-37** The partition key of data that belongs to a user is `USER#<userId>`: one user's
  data is then one group of items, and no key reaches another user's.
<!-- end -->
- **N-38** Every item says what it is in an `entity` attribute that holds its class's
  name, such as `Note`. Every other attribute is camelCase and keeps the name of the
  property it stores, so the mapper renames nothing.
- **N-39** A repository or a DAO adds `dynamo`, as N-19 says of any implementation:
  `note.dynamo.repository.ts` holds `NoteDynamoRepository`.
<!-- end -->

<!-- end -->
<!-- when: web -->
## The web app

- **N-40** A feature's folder is named for the thing its pages are about, spelled as its
  route is: `features/notes/`. A page's file says which page it is: `notes-list.page.tsx`,
  `note-form.page.tsx`. A form's schema and types are `note-form.type.ts`.
- **N-41** A component drops the word `Component` and a page keeps `Page`:
  `note-row.component.tsx` exports `NoteRow`, `notes-list.page.tsx` exports
  `NotesListPage`. A hook's file exports the hook: `use-notes.hook.ts` exports `useNotes`.
- **N-42** An address is kebab-case, plural for a list, with `new` to create and the id
  for one thing: `/notes`, `/notes/new`, `/notes/$id`. Search params are camelCase.
<!-- when: auth -->
  - The sign-in screen is `/sign-in`.
<!-- end -->
- **N-43** A component that a generator copies in is the project's own code from then on,
  as N-7 says: `button.tsx` becomes `button.component.tsx`.
- **N-44** A CSS variable is kebab-case and named for its role, never for its value:
  `--color-destructive`, not `--color-red`. One that Tailwind 4 turns into classes starts
  with the namespace for what it holds, such as `--color-`, `--radius-` or `--spacing-`.

<!-- end -->
## Infrastructure

- **N-45** The app is named `{{app}}` in `sst.config.ts`, and so is the root package. A
  package of the workspace is `@{{app}}/<its folder>`.
- **N-46** A stage is one of {{stage_list}}, spelled the same wherever it is named. A
  stage is never renamed: SST would build a second copy of everything under the new name.
- **N-47** An SST resource is a PascalCase noun for its role, with no app name and no
  stage in it: SST adds both. No two share a name, even of different kinds, and a deployed
  one is never renamed: SST would remove it and create an empty one.
<!-- when: api -->
  - `Api` is the gateway, and `ApiHandler` the function behind it.
<!-- end -->
<!-- when: web -->
  - `Web` is the site.
<!-- end -->
<!-- when: auth -->
  - `Auth` is the user pool, and `AuthClient` its client.
<!-- end -->
- **N-48** An environment variable is `SCREAMING_SNAKE_CASE` and named for what it holds,
  with its unit last: `REQUEST_TIMEOUT_MS`.
<!-- when: api -->
- **N-49** A secret is PascalCase in SST, letters and digits only, and reaches the code as
  an environment variable of the same words: `MailerApiKey` becomes `MAILER_API_KEY`.
<!-- end -->
<!-- when: web -->
- **N-50** A variable the browser reads starts with `VITE_`: the build passes no other
  name to the browser, and the value would be `undefined` there.
<!-- end -->

## Git

- **N-51** A branch is `<type>/<NN>-<slug>`, where `NN` is the number of its roadmap item:
  `feat/03-archive-a-note`. The number ties the branch to the item it builds.
- **N-52** A commit is `<type>: summary`. The summary is one line in lower case with no
  full stop, and says what changed: `feat: a note can be archived`. The types, of a branch
  as of a commit, are `feat`, `fix`, `refactor`, `test`, `docs` and `chore`.
