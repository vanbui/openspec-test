# LMS redesign mock-up

A runnable design mock-up of the IdamBox LMS (the `lms` branch), redesigned
in the language of the portfolio site. One self-contained app on the real
stack (Next.js 16 App Router, React 19, Tailwind 4, Radix, lucide). There is
no backend: every person, class and mark is invented and lives in your
browser. Nothing is sent anywhere.

See `REDESIGN-NOTES.md` for what changed and why.

## Run it

```powershell
pnpm install --ignore-workspace --frozen-lockfile
```

`--ignore-workspace` keeps pnpm from using a parent workspace's settings
when this folder sits inside a monorepo (such as idambox); on its own it
changes nothing.

```powershell
pnpm dev
```

Then open http://localhost:4788. For a production build:

```powershell
pnpm build
```

```powershell
pnpm start
```

Checks:

```powershell
pnpm typecheck
```

```powershell
pnpm contrast
```

## Demo roles

Sign in by picking a role. Change role at any time with **Demo role** at
the bottom of the navigation; **Reset demo** in the account menu restores
the data.

| Role | Person | Try |
|---|---|---|
| Student | Zara Ahmed, Year 8 | Home (Today and the week), resume the vocabulary test and write the character sketch (both in focus mode), Practice → Review 6 due (the deck), Progress → Topics (the map), feedback on "A place I know well" |
| Parent | Nadia Ahmed | Home with a headline for Zara and Leo, each child's work, results, attendance, topic map and consents |
| Tutor | Sofia Marin | Take the roll for the live class (tiles; P, L, A, E), Mark the oldest (the three-pane desk; J and K, Publish and next), AI suggestions, amend a published mark, gradebook, test insights |
| New student | Kai Nguyen | Signed in with no classes yet |

"Now" is fixed at **Saturday 5 December 2026, 9:32 am** (Sydney time),
week 8 of Term 4, so Year 8 English is on and every state has an example.

## Routes

Same paths as the product.

- Public: `/sign-in`, `/enrol`, `/enrol/privacy`, `/exam/[token]`
  (try `placement-7K2Q`, `placement-EXPIRED`, `placement-DONE`).
- Everyone: `/dashboard`, `/profile`.
- Student: `/todo`, `/results`, `/homework`, `/homework/[id]`, `/tests`,
  `/tests/[id]`, `/tests/[id]/result`, `/practice`,
  `/practice/[subjectId]` (and `/practice/all` for every subject), `/progress`, `/progress/mastery`, `/classes`,
  `/classes/[id]`, `/materials/[id]`, `/recordings/[id]`,
  `/homework-videos/[id]`, `/announcements`, `/announcements/[id]`,
  `/timetable`, `/attendance`.
- Tutor: `/marking`, `/marking/[id]`, `/classes`, `/classes/[id]`,
  `/classes/[id]/gradebook`, `/classes/[id]/homework/[hid]`, `/timetable`,
  `/timetable/sessions/[id]/roll`, `/students`, `/students/[id]`,
  `/teaching/tests`, `/tests/[id]/preview`, `/tests/[id]/insights`,
  `/announcements`.
- Parent: `/children`, `/children/[id]` and its `timetable`, `work`,
  `results`, `attendance`, `progress` and `consents` tabs.
- Redirects kept from the product: `/` , `/submissions/[id]`,
  `/tests/[id]/analysis`.

## Layout

```
src/
  app/                 routes (protected ones under (protected)/)
  components/
    ui/                buttons, fields, overlays, toasts, badges
    kit/               page frame, data table, record layout, LMS pieces
    shell/             navigation rail, top bar, phone tab bar, focus mode
    home/ work/ learn/ teach/ family/ schedule/   screen components by area
  lib/
    types.ts           data model
    seed*.ts           invented data
    domain.ts          every derived state and label
    actions*.ts        every change the mock-up can make
    scoring.ts         test and rubric scoring
    format.ts          en-AU dates and times in centre time
    store.tsx          in-memory store mirrored to localStorage
scripts/check-contrast.mjs
```
