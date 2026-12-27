# Design

<!-- when: web -->
This doc decides what a person sees and reads: the words, the tokens, the components, and how a
screen is designed before it is built. The naming, architecture and stack docs decide the rest.
<!-- end -->
<!-- when: !web -->
This doc decides how the words a person reads are written. The project has no screen, so those words
are the messages its API sends back; the naming, architecture and stack docs decide the rest. If the
project gains a web app, the rules for its screens are added here before the first one is drawn.
<!-- end -->

Rules are numbered so that a roadmap item, a task or a review can cite one, as `D-3`. A number is
never changed or reused. A gap in the numbers is a rule that does not apply to this project, or one
that was removed.

## Words

- **D-1** Write in plain, calm words and in sentence case: "Note saved", never "Note Saved" or
  "Oops, we hit a snag". One voice and one casing rule mean nobody decides again for each message.
- **D-2** Call a thing by one name everywhere a person reads it. A "note" in one message is never an
  "item" or a "record" in the next: two names read as two things.
- **D-3** An error message names the input, says what is wrong and what to do next: "The title is
  too long. Use 80 characters or fewer." "Invalid input" only says the person was wrong.
- **D-4** A message never shows what only a developer can use: no stack trace, error class, query or
  internal id. A failure the person cannot fix gets one fixed sentence, "Something went wrong. Try
  again.", and the detail goes to the log.
<!-- when: api -->
- **D-5** The message of an API error follows D-1 to D-4, and replaces the text a validation library
  writes by default. Whoever calls the API may show it to a person exactly as it arrives.
<!-- end -->
<!-- when: web -->
- **D-6** A button or a link says what it does, with a verb and the thing: "Save note", "Delete
  list". Never "OK", "Submit" or "Click here": read alone, the label must still make sense.
- **D-7** Write a date in words, "3 March 2026": "03/04/2026" is two different days to two readers.
  A missing value is an en dash, "–", never blank, "null" or 0.
<!-- end -->

<!-- when: web -->
## Designing a screen before it is built

- **D-8** A new or changed screen is designed before its code is written: a static HTML page, made
  from this doc alone, that a person approves. Screens that change together share one page; work
  that changes no screen needs none. A page changes in minutes; a built screen, with its tests.
- **D-9** The page is one file with no behaviour: no script, no linked stylesheet, font or image, no
  network request. It must open from a file and show exactly what was approved.
- **D-10** The page opens with one `<style>` block declaring every token of this doc as a CSS
  variable: light in `:root`, dark in `@media (prefers-color-scheme: dark)`. Nowhere else is a
  colour, size, radius or shadow written as a value: a literal in a design becomes one in the code.
- **D-11** A screen is made only of components from the inventory, each marked
  `data-component="Button"`, `data-variant="primary"` and, when it is not at rest,
  `data-state="busy"`. The marks are how the work to build is read off the page.
- **D-12** The page styles a component once, by a selector on those marks. Outside components it
  sets only the space between them, and no element has a `style` attribute: a variant nobody named.
- **D-13** A part the inventory lacks is added to this doc first, with its name, purpose and
  variants, then drawn. The next screen cannot find a one-off, and draws it again.
- **D-14** Every state a screen can be in is drawn, each in its own frame under a caption naming the
  screen and the state: content, loading, empty, error, and each form with its errors showing. A
  static page has no behaviour, so a state that is not drawn is a state nobody decided.
- **D-15** A frame is 375px wide; a screen whose content changes above the breakpoint of D-28 is
  drawn again at 1024px. A frame is a container (`container-type: inline-size`) and the breakpoint
  an `@container` rule: `@media` would draw the wide layout in a narrow frame.
- **D-16** The page's words are final and its sample data is believable: a note called "Shopping for
  Saturday", never "Lorem ipsum" or "Item 1". Words are approved with the layout.
- **D-17** The approved page is what gets built: the same components, variants, words and states. If
  building shows the design was wrong, the page is changed and approved again first.
<!-- when: auth -->
- **D-18** Never design a form that asks for an email or a password: the sign-in service hosts that
  page (the stack doc, under Sign-in). The app's own part is a `bare` screen with a "Sign in"
  button, and the person's email with "Sign out" in `AppShell`.
<!-- end -->

## Tokens

- **D-19** A token is a CSS variable in `packages/web/src/styles.css`, the only file of the web app
  where a colour, a size or a shadow is written as a value. Everything else names a token:
  `bg-card`, never `bg-white` or `#fff`. One name, one meaning, one place to change it.
- **D-20** Change a value in the tables below and in the stylesheet in the same piece of work: a
  design reads this doc, the app reads the stylesheet. A new meaning gets a new token in both.
- **D-21** Both themes ship, and the operating system's setting picks one. Markup never writes a
  `dark:` variant: a second place where the theme is decided is the place the next change misses.
- **D-22** A class names a token by the part after its prefix: `--color-card` is `bg-card`,
  `--spacing-target` is `min-h-target`. A class naming a token the stylesheet lacks paints nothing
  and raises no error, so read the classes of every component you add. A shadow is written
  `shadow-(--shadow-card)`: Tailwind copies the value into `shadow-card`, and the dark one is lost.

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--color-background` | `#f9f9fb` | `#111113` | The page |
| `--color-foreground` | `#1c2024` | `#edeef0` | Text |
| `--color-card` | `#ffffff` | `#18191b` | Cards, rows, inputs, dialogs |
| `--color-muted` | `#ebebef` | `#272a2d` | Chips, skeletons, quiet fills |
| `--color-muted-foreground` | `#60646c` | `#b0b4ba` | Supporting text: hints, dates |
| `--color-border` | `#d9d9e0` | `#363a3f` | Lines between things, as decoration |
| `--color-input` | `#80838d` | `#777b84` | The edge of a control |
| `--color-primary` | `#3e63dd` | `#3e63dd` | The `primary` button, a selected control |
| `--color-primary-hover` | `#3358d4` | `#4a6be0` | The same, under the pointer |
| `--color-primary-foreground` | `#ffffff` | `#ffffff` | Text on `primary` |
| `--color-accent` | `#edf2fe` | `#182449` | The ground of a hovered or selected row |
| `--color-accent-foreground` | `#1f2d5c` | `#d6e1ff` | Text on `accent` |
| `--color-scrim` | `rgb(0 0 0 / 0.4)` | `rgb(0 0 0 / 0.6)` | The veil over the page behind a dialog |
| `--color-ring` | `#3e63dd` | `#9eb1ff` | The focus outline |
| `--color-positive` | `#1d7a51` | `#3dd68c` | Success: text and icons |
| `--color-warning` | `#9a5a00` | `#ffca16` | Needs attention: text and icons |
| `--color-destructive` | `#ce2c31` | `#ff9592` | Errors, and what cannot be undone |
| `--shadow-card` | `0 1px 2px rgb(0 0 0 / 0.08)` | `0 0 0 1px #363a3f` | A card, lifted off the page |
| `--shadow-overlay` | `0 8px 24px rgb(0 0 0 / 0.16)` | `0 0 0 1px #43484e` | A dialog or a menu |

| Token | Value | Use |
| --- | --- | --- |
| `--font-sans` | `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif` | The one typeface. No font file is loaded |
| `--text-title` | `1.25rem` on a `1.75rem` line, weight 700 | The `<h1>` |
| `--text-heading` | `1rem` on a `1.5rem` line, weight 700 | A heading inside a screen |
| `--text-body` | `1rem` on a `1.5rem` line, weight 400 | Everything a person reads |
| `--text-label` | `1rem` on a `1.5rem` line, weight 600 | Field labels and buttons |
| `--text-caption` | `0.875rem` on a `1.25rem` line, weight 400 | Hints, dates, supporting detail |
| `--spacing` | `0.25rem` | The unit of space, used in the four steps of D-29 |
| `--spacing-target` | `2.75rem` | The least height and width of anything a person presses |
| `--spacing-icon` | `1.25rem` | An icon |
| `--container-content` | `48rem` | The widest the content of a screen gets |
| `--radius-sm` | `0.375rem` | Buttons and inputs |
| `--radius-md` | `0.5rem` | Cards and alerts |
| `--radius-lg` | `0.75rem` | Dialogs |
| `--radius-full` | `9999px` | Chips and switches |

## Components

- **D-23** A screen is `AppShell`, then `PageHeader`, then its content, built only from the
  components in the table below. Never style a bare `<button>` or `<input>` beside one: a
  hand-styled copy is a variant nobody can find. A missing part goes through D-13 first.
- **D-24** Pick a `Button` variant by what the action does, not by its looks: `primary` for the one
  main action of a screen, `secondary` for the others, `ghost` inside a row, `destructive` for what
  cannot be undone. `destructive` is an outline: its dark colour is too light to carry white text.
- **D-25** An icon is an inline SVG in `currentColor`, `--spacing-icon` in size, never an emoji or
  an icon font. Beside its word it is `aria-hidden`; alone, its control has an `aria-label`.
- **D-26** A `List` or a `Table` longer than one page ends in a `secondary` `Button`, "Show more
  notes", that adds the next page below: no pager, so what a person was reading stays in place.

| Component | What it is for | Variants |
| --- | --- | --- |
| `AppShell` | The frame of every screen: skip link, header with the app's name, navigation of up to five places, one `<main>` | `with-nav`, `bare` |
| `PageHeader` | The top of a screen: its one `<h1>`, one line on what the screen is for, at most one `primary` button | `plain`, `with-back-link` |
| `Button` | Doing something | `primary`, `secondary`, `ghost`, `destructive` |
| `Link` | Going somewhere: underlined, in `foreground` | `inline`, `standalone` |
| `Field` | One control with its label above and its hint or error below. A placeholder is only an example, never the label | `required` (the label says so), `optional` |
| `Input` | Typed text | `text`, `email`, `number`, `search`, `multiline` |
| `Select` | One choice out of six or more | none |
| `RadioGroup` | One choice out of two to five, all in view | none |
| `Checkbox` | A yes or no that is saved with its form | `single`, `group` |
| `Switch` | A setting that takes effect the moment it is flipped | none |
| `Card` | One bounded group of related content | `plain`, `link` |
| `List` | A collection, one thing per row | `plain`, `link-rows`, `action-rows` |
| `Table` | Values compared across columns, under a caption. It scrolls sideways inside its own box | none |
| `Chip` | A short state or a count beside a thing: a word on `muted`, with a dot in the state's colour | `neutral`, `positive`, `warning`, `destructive` |
| `Alert` | A message in the page: an icon in the state's colour, then the words | `neutral`, `positive`, `warning`, `destructive` |
| `Dialog` | A question that must be answered before going on | `confirm`, `destructive` |
| `Skeleton` | Holds the space of content that is loading | `line`, `block` |
| `EmptyState` | Says that there is nothing to show, and offers the next step | `empty`, `no-match` |
| `ErrorState` | Says that content did not load, with a "Try again" button | none |

## Layout

- **D-27** Design every screen at 375px wide first, then let it widen. It must still work at 320px
  with no sideways scroll: that is also a desktop window zoomed to 400%.
- **D-28** There is one breakpoint, 48rem. Below it a screen is one column and `AppShell` puts the
  navigation in a bar at the bottom. From it up, the navigation moves into the header and the
  content stays centred, at most `--container-content` wide.
- **D-29** Space is one of four steps of `--spacing`: 1 between an icon and its word, 2 inside a
  control, 4 between controls and as the padding of a card and of the page, 6 between the regions of
  a screen. An odd `mt-5` looks deliberate, and never is.

## States

- **D-30** A screen that loads data has four states, all designed and all built: loading, empty,
  error and content. Without its empty state, a working screen looks broken.
- **D-31** Loading is `Skeleton`s in the shape of the content; content already on screen stays while
  it reloads. A spinner the content then pushes aside moves what the person was about to press.
- **D-32** `EmptyState` says what will be here and offers the action that adds the first one: "No
  notes yet." with "New note". A search or a filter that matches nothing uses `no-match` and says
  so: "nothing matched" and "nothing exists" are different facts.
- **D-33** An error is shown in the page, where the problem is: `ErrorState` for content that did
  not load, a `destructive` `Alert` above a form that was not saved, a message under its field, with
  focus on the first such field. Never in a toast, which is gone before everyone has read it.
- **D-34** Success is shown by its result: the new note is in the list. Add a `positive` `Alert`
  only when the result is not on the screen the person lands on.
- **D-35** A `destructive` action is confirmed in a `Dialog` that names the thing and repeats the
  verb on its button: "Delete the note Shopping?" with "Delete note" and "Cancel". "Are you sure?"
  cannot be answered when two rows look alike.
- **D-36** While an action runs, its button shows `busy` and ignores a second press. Never disable a
  button to mean "not ready": it cannot be focused, so a keyboard user never learns why.

## Accessibility

- **D-37** The bar is WCAG 2.2 level AA in both themes: 4.5:1 for text, 3:1 for a control's edge, a
  meaningful icon and the focus outline. It is cheap from the first screen and costly later.
- **D-38** The tokens meet the bar as `foreground` and `muted-foreground` on `background`, `card`
  and `muted`, and as `positive`, `warning` and `destructive` on `background` and `card`. Any other
  pair is checked in both themes before it is used.
- **D-39** Colour never carries meaning alone: a state also has a word or an icon. A red edge says
  nothing to a person who cannot see red, or to a screen reader.
- **D-40** Use the element that does the job: `<a href>` goes somewhere, `<button>` does something,
  `<label>` names a control. A clickable `<div>` fails silently for a keyboard.
- **D-41** Focus is always visible: a 2px outline in `--color-ring`, 2px away from the control,
  never removed. The gap is what makes it show around a `primary` button. Anything a person presses,
  except a link in a sentence, is at least `--spacing-target` high and wide.
- **D-42** When the route changes, the page's title changes and focus moves to the new `<h1>`, or a
  screen reader goes on reading a screen that is gone. A `Dialog` takes focus when it opens, keeps
  it inside and gives it back when it closes.
- **D-43** A message that appears unasked is announced: an error in `role="alert"`, anything else in
  `aria-live="polite"`. The region is in the page before its message, or nothing is read out.
- **D-44** Motion is opt-in: a transition changes only colour or opacity, lasts 150ms and sits
  inside `@media (prefers-reduced-motion: no-preference)`. Motion that is on by default ships
  whenever its off switch is missed.
<!-- end -->
