# Redesign notes

What changed from the current CSRM interface, why, and where the mock-up
departs from `docs/design/csrm-design-direction.md`. The baseline is the
`csrm` branch of idambox at `ac4a217b8` (newer than `main`, 60 commits ahead).

## 1. What the audit found

Read from the current code (`apps/csrm`) and the design direction:

- **Too many words for "where is it?"** A request carries a 7-value status,
  the record page shows a 10-step lifecycle stepper, the analyst queue has
  an 8-value stage, and an assessment adds a 4-value status plus a 4–5-value
  stage. A requestor has to translate between them to learn who has the work.
- **Next actions are scattered.** Each record page puts its buttons in a
  different place, so the one thing the viewer should do next competes with
  every other control.
- **Lists differ screen to screen.** Filters, search, counts and paging are
  laid out differently on each queue and register.
- **Ink is the only interactive colour.** Links, buttons and plain text share
  one colour, so what is clickable relies on underlines and position.
- **Light only, dark sidebar.** The direction defers a dark theme; the dark
  sidebar is the one dark band in an otherwise light frame.
- **Dashboards lead with metric tiles.** The home page leads with counts
  rather than with the work waiting for the viewer.
- **History lives on separate pages**, so checking a change means leaving the
  record.

The routes themselves are sound, so every route in `apps/csrm` exists in the
mock-up with the same path (`[documentId]` is `[id]` here), plus one new one:
`/app/admin`, a landing page for reference data.

## 2. The design language, translated

From the portfolio (online-resume-nextjs), not pasted:

- **Palette.** Warm paper, white cards, near-black ink, one muted blue accent
  (`#3d5f8c` light, `#94b4d8` dark), both themes. Status and rating colours
  were retuned to sit on the warm paper; every pairing is checked by
  `pnpm contrast` (WCAG 2.2 AA, both themes).
- **Type.** Newsreader for page and section headings, Geist for everything
  you read and type, Geist Mono for labels, record numbers and dates.
- **Structure.** Numbered section eyebrows (`01`, `02`…) with a hairline that
  draws out once; rounded-2xl cards; hairlines rather than shadows;
  middle dots between facts; short, verb-first button labels.
- **Pill buttons with a hairline border**, pressed to 0.95.
- **Wide layout with a sticky side rail.** The portfolio's sticky rail moves
  to the right on record pages (the app's navigation holds the left) and
  carries the next step, key facts and an "on this page" index.
- **Motion.** One curve, `cubic-bezier(0.22, 1, 0.36, 1)`, at 0.15s (presses,
  colour), 0.25s (hover, overlays, theme change) and 0.6s (the sign-in
  reveal). Transform and opacity only, no `transition-all`, and a
  `prefers-reduced-motion` fallback for each.
- **Showpieces stay off work surfaces.** The dot field, the cursor-weighted
  heading, magnetic buttons and the circular theme reveal appear on sign-in.
  A quiet, non-interactive dot field appears only in "all clear" empty states.
  Inside the app the theme change is a 0.25s cross-fade.
- **Removed, as asked:** a headline metrics strip, the command palette and
  its "Ctrl K" button, an oversized typographic footer, wordy labels.

## 3. Main decisions

- **One journey for every request**: Draft → Intake → Questionnaire →
  Assessment → Acceptance → Closed, plus who holds it now ("With you",
  "With security", "With risk owners"). It replaces the four status
  vocabularies in lists, cards and record pages. A compact dot line goes in
  lists; the full stepper, with the current step's detail, goes on records.
- **Home takes its shape from the job** (second pass, see section 4).
  Analysts get the pipeline as a board; everyone else gets a tracker for
  their own requests.
- **A "Next step" card on every record**, in the rail on wide screens and above
  the content on narrow ones. It states the one action for this viewer in
  words, with at most two buttons.
- **One list pattern** (`DataTable`): quick views with counts, search, up to
  three inline filters (the rest in a Filters sheet), chips with "Clear
  filters", sortable table on desktop, cards on phones, one pagination
  control. Every queue and admin list uses it. The risk register no longer
  does (section 4).
- **Decisions get a desk of their own** (section 4), one risk at a time; the
  form asks only what the choice needs (a treatment plan, owner and date
  only for Treat).
- **Rating shown as before → after controls** everywhere, with the rating's
  icon shape and name, never colour alone.
- **AI work is marked and must be confirmed.** AI-proposed questions and risks
  carry an "AI proposed" badge and a tinted row until confirmed, edited or
  withdrawn; the readiness checklist blocks submission until they are.
- **History in a side sheet** from the record, with a full-page view kept at
  the original `/history` routes.
- **Find by number** in the top bar replaces a command palette: type
  `RSK-312` and go.
- **Analyst nav grouped by job**: Review, Oversight, Reference data, then the
  analyst's own requests, collapsed.
- **Admin landing page** listing the four collections with counts and New /
  Import, instead of four unrelated menu items.
- **CSV import as a four-step wizard** (upload, map, check, done) shared by
  reference data and by risk import into a draft assessment.

## 4. The second pass: a pipeline and a map

The first pass made every screen consistent, and also made every screen the
same: a side rail, a serif heading, then a table or a list of cards. CSRM
has two real shapes underneath it, a pipeline (requests moving through six
steps) and a map (likelihood against consequence). The second pass rebuilds
the four screens people spend their time on around those shapes.

- **Analyst Home is the Flow board.** Four lanes (Intake, Questionnaire,
  Assessment, Acceptance) with a card per request: who holds it, days in
  the step, due date, and the one action as a footer strip. "With me /
  Everyone" switches the board; unassigned intake cards carry "Pick up".
  Below it, one row of context: released recently, exposure (the same risks
  as the register's Open view, so a cell opens the number it shows), due
  soon, activity. On narrow screens the lanes become a four-way switch with
  counts, one lane at a time.
- **Everyone else's Home is the Tracker.** One large "Needs you" panel with
  the action, the record and the due date, and what comes after it beside
  it. Then each request as a card with the six-step track, who holds it
  now, what happens next and when it is due. Owners and executives land
  straight on the Decision desk from here.
- **The risk register is a map beside a list.** A 5 × 5 matrix holds a mark
  for every risk in view, drawn with its rating's shape. "Before controls /
  After controls" moves each mark to its other cell; hovering or selecting
  a risk draws its trail from before to after, and "Show every move" draws
  them all. Rows and marks light each other. Clicking a cell filters the
  list; clicking a row opens a preview in place. Views, search and filters
  narrow the map and the list together. On phones the map folds away and
  docks under the top bar while a cell filter is on.
- **The Decision desk.** `/app/assessments/<id>?decide=1` (and
  `&risk=<id>`) puts one risk on screen at a time: the brief on the left
  (statement, cause leading to impact, the matrix with the move in words,
  controls, what security recommends, any questions), the decision on the
  right as large choices with security's recommendation tagged. Confirm
  moves to the next risk; a closing summary says what was recorded and what
  happens next. Unfinished input is kept per risk for the tab. Home, the
  work list, notifications and the request page all open the desk; with
  nothing waiting, the same address shows the plain record.
- **Motion that carries meaning.** Marks travel between cells (600ms, once
  per switch), trails draw in, a decided risk leaves as the next arrives.
  All of it is transform, opacity or stroke only, and switched off under
  `prefers-reduced-motion`.
- **Two rule fixes found on the way.** A fresh owner decision after a
  send-back now clears the old executive answer, so it goes back for
  approval; and no seeded risk is rated worse after controls than before.

Phones keep the drawer navigation: CSRM is a desk tool, and its phone use
is checking and deciding, which the Tracker and the desk are built for.

## 5. Departures from `csrm-design-direction.md`

| The direction says | The mock-up does | Why |
|---|---|---|
| No accent hue; ink is the only interactive colour | One muted blue accent for links, primary buttons, focus and selection | The brief's design language; it also makes "what can I click" obvious. Blue stays distinct from the teal info status. |
| Light only, `color-scheme: light` | Light and dark themes, both contrast-checked | Asked for in the brief; the portfolio has both. |
| Plus Jakarta Sans, Instrument Serif, IBM Plex Mono | Geist, Newsreader, Geist Mono | The portfolio's families. Newsreader stays at heading sizes only, as the direction asks of its serif. |
| Dark sidebar, the one dark section | Light sidebar on paper, active item marked by a sliding tinted marker | Matches the portfolio and the dark theme; one surface family instead of two. |
| Motion 80–260ms, `ease-out-expo` | 150 / 250 / 600ms on `cubic-bezier(0.22, 1, 0.36, 1)` (the direction's `ease-out-soft`) | The portfolio's timings. 600ms is used for the sign-in reveal and for marks travelling on the risk map; everything else inside the app stays at 250ms or under. |
| Cards `radius-lg` (8px); dialogs `radius-2xl` | Cards and dialogs rounded-2xl (16px) | The portfolio's card shape. |
| KPI tiles above the fold | No metric strip; counts sit on the views and filters that use them | The brief removed the headline metrics strip; counts without an action are decoration. |
| No staggered entrances | A short stagger (capped) on Home, sign-in and the risk map's marks when they travel; never on tables or charts | The brief asked for liveliness; kept off every work surface. |
| Lifecycle stepper per record type | One six-step journey shared by every request | See section 3. |
| History on its own page | History in a side sheet, full page still available | Checking a change without leaving the record. |
| Trends by rating as small multiples | Reports keep the direction's rule (no stacked severity series) | Followed, not departed from. |

Kept from the direction: the rating ladder's icon shapes (circle, diamond,
triangle, octagon) and labels; status badges as rounded rectangles, never
pills; pills only for actions; tabular figures for numbers; skeletons over
spinners; visible focus everywhere; Australian English and en-AU dates; the
file-size rules.

## 6. Accessibility

- Contrast: `pnpm contrast` checks text pairs at 4.5:1 and field borders and
  focus rings at 3:1 in both themes. Rule of thumb in the code: muted text
  never sits on the inset or accent-tint surfaces; those use `ink-2`.
- Everything is reachable by keyboard; Radix supplies dialog, menu, select
  and radio behaviour; validation moves focus to the first problem and
  names it next to the field.
- Dialogs and side sheets open on their first field (or their safest
  button, such as Cancel), not on the close X, and hand focus back to the
  button that opened them. If that button is gone because the action
  changed the page, focus lands on the main region rather than being lost.
- Status and rating are always icon + word; the heat map is a real table with
  a caption and labelled cells.
- The risk map is a real table too: each mark is a button named with the
  risk's number, title, both ratings and both positions in words, cells are
  labelled buttons, a "Skip the map" link comes first and a live region
  announces the selection. The Flow board's lanes are labelled lists.
- `prefers-reduced-motion` turns off the stagger, the dot field's movement,
  the magnetic pull and the theme reveal.

## 7. Limits of a mock-up

- No backend, sign-in or email: personas stand in for SSO, and actions change
  the in-memory data the way the real backend would (including
  notifications).
- AI generation is simulated with fixed, invented content after a short delay.
- Deleting reference data, downloading a CSV template, and asking security
  to reassess an accepted risk at its yearly review are not built.
- Print styles cover the assessment report; other pages print as screens.
