# Redesign notes

What changed from the current LMS interface, why, and where the mock-up
departs from the LMS design and voice guides. The baseline is the `lms`
branch of idambox at `85e411eca`, read from a worktree of the reference
clone (`design-mock-up/_reference/idambox-lms`); the real idambox checkout
was never touched.

## 1. What the audit found

Read from `apps/lms`, the backend content types and `docs/`:

- **Status colours collapse.** In the default theme info, warning and
  destructive badges share the neutral grey; "Overdue", "Cancelled",
  "In progress", "Draft" and "Moved" look the same, and there is no amber.
- **Home is a stack, not a priority list.** A tutor who is also enrolled
  can get nine sections in one column, none ranked.
- **The same work has different shapes.** To do, Homework, Online tests,
  Results and the parent's views each lay out work differently; writing
  results hide the mark while tests show it.
- **Announcements are hard to find**: no nav entry, no dates, no unread.
- **The timetable is a list, not a week.** Empty days vanish, and the
  tutor's "Take the roll" appears only inside the roll window with no hint.
- **The roll has friction**: no tally, no note for Late, a sticky bar only
  on phones, "Mark everyone present" silently skips marked rows.
- **The marking workspace is long and save-driven**: essay above marking,
  a Save button beside Publish, Reset next to Publish, amendments in a
  separate flow, AI suggestions mixed into the page.
- **Practice never tells you anything**: the right answer isn't shown and
  spaced repetition is invisible; mastery is a bare percentage.
- **Parents see dead ends**: class names that look like links, a Student
  profile page, tabs that overflow on phones.
- **Enrolment is one very long page** with the privacy notice in a new tab.
- **Shell**: the desktop top bar holds only "Account", nav items carry no
  counts, tablets get the phone layout, and two brand names compete.

## 2. The design language, translated

The same language as the CSRM mock-up, taken from the portfolio
(online-resume-nextjs) and not pasted:

- Warm paper, white cards, near-black ink, one muted blue accent, in light
  and dark themes. Status tones are distinct again (neutral, info,
  success, warning, danger), always icon + word. `pnpm contrast` checks
  every pairing against WCAG 2.2 AA in both themes.
- Newsreader for headings, Geist for reading and typing, Geist Mono for
  labels, dates, times and scores.
- Numbered section eyebrows with a hairline that draws out once,
  rounded-2xl cards, hairlines rather than shadows, pill buttons pressed to
  0.95, middle dots between facts.
- Wide layout with a sticky side rail; record pages put their next step and
  facts in a sticky right rail.
- One motion curve, `cubic-bezier(0.22, 1, 0.36, 1)`: 0.15s presses and
  colour, 0.25s hover and overlays, 0.6s for the sign-in reveal; transform
  and opacity only; a reduced-motion fallback for each.
- Showpieces (dot field, cursor-weighted heading, magnetic choices,
  circular theme reveal) live on sign-in. A quiet dot field appears only in
  big "nothing here yet" states. Inside the app, life comes from small
  things: the live-class pulse, meters that grow in once, the sliding nav
  marker.
- Removed, as with CSRM: a headline metrics strip, a command palette, an
  oversized footer, wordy labels.

## 3. Decisions

1. **One status vocabulary, one score format.** Every state comes from one
   module (`src/lib/domain.ts`), so "Feedback ready", "In progress",
   "Overdue" or "Ready to publish" read the same on every screen and for
   every role. Writing scores are "9 / 12", tests "70%", both drawn by one
   component that says "9 out of 12" to screen readers.
2. **Home is the day, per role** (reshaped in the second pass, section 4).
   Tutor: Today's sessions with roll state, rolls still to take, Marking by
   class with "Mark the oldest", Follow up. New student: what will appear
   and how to get there.
3. **One work list.** To do, Homework, Tests and Results are views of one
   table; parents see the same rows and labels, read-only.
4. **Writing**: autosave only, word count against the suggested length;
   after feedback, the rubric as a tier grid with the achieved tier marked,
   the feedback, and the correction with "Show changes". The writing
   itself now happens in a room of its own (section 4).
5. **Tests**: answered and flagged states, flag for review, "12 of 20
   answered", a timer; an intro that reflects the real state; a submit
   dialog listing unanswered and flagged questions. Sitting the test is
   also a room of its own (section 4).
6. **Exam links** end with a receipt and a reference.
7. **Practice** reveals the right answer and says when the question comes
   back ("Back in 7 days"); a wrong answer comes back the same day and counts
   as due until then, so a test's "Practise these" always includes what was
   just missed. Mastery has named bands (Starting, Building, Secure,
   Mastered) once there are three answers. Practice is now a deck and
   mastery a map (section 4).
8. **Progress** is one page with Scores and Topics tabs at the two existing
   paths.
9. **Class page**: a rail with the next session (Join only when live) and
   attendance; modules as a timeline with every item's status.
10. **Timetable** is a week grid with empty days kept; tutors see roll state
    on every session and why the roll isn't open yet.
11. **Roll**: live tally, "Mark everyone present", notes for Late too, a
    sticky save bar at every width, names linking to the student. Now a
    room of tiles (section 4).
12. **Marking queue**: one table with views To mark, Ready to publish and
    Published, every filter always available.
13. **Marking**: the rubric as a tier grid, autosaved marking, one primary
    Publish (and Publish and next), Reset in a menu behind a confirm, AI
    suggestions in a side sheet adopted part by part with undo, amendments
    in place with a required note. "Ready to publish" means exactly that:
    every criterion has a tier and there is feedback; half-marked work
    stays in To mark. Now a three-pane desk (section 4).
14. **Gradebook**: sticky header and first column, a summary per column, an
    average per student, sort, a follow-up filter, cells that link on.
15. **Tutor homework page**: submission progress and the roster with states.
16. **Students**: a searchable table with attendance and follow-up flags.
17. **Tests (tutor)**: status, submitted count and mean per test; insights
    as one summary row, a distribution chart and questions weakest first.
18. **Announcements** get a nav entry, dates and unread state.
19. **Parents**: the child's own labels, plain-text class names, consents as
    switches with their history, tabs that fit phones.
20. **Enrolment** is stepped with a review step; the privacy notice opens in
    a sheet.
21. **Profile** is role-aware, with "Ask for a change".
22. **Light and dark themes**; tablets get an icon rail, phones a bottom
    tab bar (section 4). Navigation counts say what they count to screen readers
    ("30 to mark", "2 rolls to take", "1 unread").
23. **One name in the frame**: an "LMS / Learning centre" wordmark.

## 4. The second pass: the school week

The first pass made every screen consistent, and also made every screen the
same: a side rail, a serif heading, then a table or a list of cards. An LMS
has a clearer shape than that. A student's life in it is a week of classes
with work hanging off it, and three moments of concentration (sitting a
test, writing, practising). A tutor's is a pile to mark and a room to call.
The second pass rebuilds those screens around those shapes and lets the
frame step out of the way when someone is concentrating.

- **Student Home is "Today".** A band in the class's own colour says what
  is on now, how long is left and Join; when nothing is on it shows the
  next class. Under it the week runs as seven columns with classes
  and due work on the day they fall, today marked; on narrow screens the
  same week reads as an agenda. Came back, Practice and News sit in one
  row below.
- **Parent Home leads with a sentence per child** ("Zara has 1 overdue
  piece of work", "Leo is on track"), then that child's week as a strip,
  what is next and attendance.
- **Focus mode.** Sitting a test, writing homework and a practice session
  drop the navigation rail, the top bar and the phone tab bar. A slim bar
  keeps the way out on the left, what you are doing in the middle and the
  page's own controls on the right.
  - *Test:* one question at a time in large serif type, the passage on its
    own sheet beside it, and a dock with Previous, the numbered strip
    (answered, flagged, current) and Next. Arrow keys move, A to D answer,
    F flags. Leaving asks first, because the timer keeps running.
  - *Writing:* a manuscript page that grows with the text, the word count
    as a meter against the suggested length, save state in the bar, and
    "Task and marking" docked beside the page or in a sheet.
  - *Practice:* a deck. One card, check, the answer and when it comes
    back, next card; a finish screen sums up the session.
- **Practice landing** leads with what is due as a stack with the first
  question showing, then a deck per subject with its topics.
- **Mastery is a map.** A tile per topic that fills to the share answered
  right, in its band's tone, grouped by subject, with "Worth practising
  next" above and a table one switch away. Parents see the same map
  without the practise links.
- **Marking is a desk.** From 1280px: the queue, the essay and the marking
  side by side, each scrolling on its own, the navigation folded to icons.
  "Publish and next" swaps the essay in place and the queue row changes
  where it sits. J and K move through the queue. Below 1280px the queue
  opens from a button.
- **The roll is a room.** A tile per student with four state buttons
  (present, late, absent, excused); the tile takes the state's tone, the
  reason and note open beside it, and P, L, A, E set the state from the
  keyboard. "Mark everyone present" sweeps across the unmarked tiles. On
  phones the tiles become rows with four 44px buttons.
- **Phones get a bottom tab bar** with the four places each role uses most
  and "More" for the rest. It hides in focus mode.
- **Motion that carries meaning.** The Now band's progress line, a card
  leaving the deck, a tile taking its state, a published row changing in
  place. Transform and opacity only, and switched off under
  `prefers-reduced-motion`.

The tutor's Home, the class page, the gradebook and the work list keep
their first-pass shape; they are tables because the job is a table.

## 5. Departures from the LMS design and voice guides

- **Dark theme.** The product is light only (ADR 0012). The mock-up adds a
  dark theme, as the brief asked.
- **One brand.** The guide pairs EdBright or BProton with "IdamBox LMS";
  the mock-up shows one neutral wordmark.
- **Numbered sections and serif headings** come from the portfolio, not the
  guide's flat headings.
- **Counts in the navigation** (to do, to mark, rolls due, unread,
  practice due); the product's nav carries none.
- **The frame steps away** for tests, writing and practice, and phones get
  a bottom tab bar; the product keeps one frame everywhere.
- **Keyboard shortcuts** on single keys in the test, the deck, the marking
  queue and the roll. They are ignored in text fields, with modifier keys
  and under dialogs, and every one has a visible button.
- **Named mastery bands and visible spaced repetition** ("Back in 7
  days"), which the product computes but never shows.
- **Practice reveals the right answer.** The product shows only
  Correct or Incorrect.
- **Status tones**: warning is amber and danger is red; the guide's default
  theme maps warning to red and info to green.
- **Capitalised domain nouns**: the voice guide capitalises Student, Tutor,
  Writing homework and so on; the mock-up writes them in sentence case
  inside running text to read more naturally, and keeps the product's
  status labels word for word.

## 6. How it was checked

- Every route loaded for every role it belongs to (and gated for the
  others) in light and dark at 375, 768, 1024 and 1280px: one h1 per page,
  no horizontal overflow, no console errors or warnings, no framework
  error overlay.
- Clicked through end to end: writing autosave and submit; resuming a test,
  flagging, the submit dialog and the result; practice check and reveal;
  marking with AI suggestions, the tier grid, publish and an amendment with
  its note; taking a roll; switching a consent; all four enrolment steps
  with validation and the privacy sheet; a placement test by link to its
  receipt.
- Keyboard: skip link, focus order, visible focus, dialogs and sheets that
  trap and return focus, tiers chosen with the keyboard. Reduced motion:
  every animation has a fallback and nothing moves from script.
- `pnpm typecheck`, `pnpm contrast` (WCAG 2.2 AA, both themes) and
  `pnpm build` pass.
- Second pass: the same route sweep again for all four roles (375 to
  1440px, both themes), plus click-throughs of a test from resume to
  result, writing and submitting, a practice deck, "Publish and next" on
  the marking desk, and a roll from first tile to Save. Not checked: a
  screen reader, real-device safe areas, and the operating system's
  reduced-motion setting (the fallbacks are in the code but the setting
  could not be switched on in the test browser).

## 7. Limits of the mock-up

- No backend: data is invented and kept in the browser (`localStorage`,
  key `lms-mockup-v1`); Reset demo in the account menu restores it.
- "Now" is fixed at Saturday 5 December 2026, 9:32 am (centre time), so a
  class is live and every state has an example.
- Sign-in is a role picker; single sign-on, sessions, refusals and outages
  are not simulated.
- Join class, downloads and PDFs are stand-ins; videos play a simulated
  timeline; AI suggestions are canned and arrive after a short wait.
- Administration (classes, sessions, homework, tests, announcements,
  enrolment approval) lives in the Strapi admin in the product and is out
  of scope here, as it is in the LMS app.
- Time doesn't pass: the test timer runs while a test is open, but "later
  today" never arrives, so a practice question answered wrong stays due.
- Enrolment consents apply to every child in the enrolment; parents change
  them per child afterwards under My children.
- Table view counts (To mark 30, Ready to publish 5…) count the whole view,
  not the rows left after filters.
