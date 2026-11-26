# Phase 13: Plan summaries

All five plans ran in one single-agent session on 2026-11-26, in sequence, from start commit `ca6ac8a2`. Every change is in `apps/lms`. No backend, contract, CSRM or shared-package file changed.

## 13-01 — Shared list primitives (`10789469`)

- `components/ui/badge.tsx` and `components/ui/table.tsx`: shadcn new-york source on semantic tokens (P13-09). Badge tones neutral, info, success, warning and destructive; each keeps foreground text on a `*-subtle` fill with a `*-border`, and always carries text.
- `components/page/scrollable-table.tsx`: a named, focusable region that scrolls the table inside itself.
- `components/page/work-list.tsx`: `WorkList`/`WorkListItem` (P13-08). Type icon plus the type in text, the title as the one link with a stretched hit area (`after:inset-0`, focus ring on the card), class, due date and status Badges. Empty fields are not rendered.
- `lib/format.ts` (`formatDuration`, `utcDateText`, `localDateText`) and `components/page/local-time.tsx` (UTC on the server, local time after hydration, `<time dateTime>`).
- Tests: `work-list.test.tsx`, `format.test.ts` (16).

## 13-02 — Lists and the marking queue (`dee82639`)

- Homework list on `WorkList` with a status from the Student's own submissions (`writing/homework-status.ts`, P13-11): Not started, Draft, Submitted, Feedback ready, plus Overdue. The own-submission link schema now keeps `releasedAt`, which Strapi supplies only after publish. It carries no mark. Link names are unchanged ("Open homework: …").
- Online tests on `WorkList` (P13-12): type in text, one date, "10 min time limit", an Open/Upcoming/Closed/Offline Badge, no "Not provided". The introduction's metadata hides empty fields and formats the duration.
- Class modules (P13-13): each resource carries a type (`ModuleResource.type`) and renders as a `WorkListItem` (h4) with its type in text. Empty module type and dates are hidden; class metadata hides "Not provided".
- Marking queue (P13-14): the desktop table is `ScrollableTable` + `Table` with a Status Badge ("Draft marks" or "Not marked") and a "Mark" link whose accessible name is unchanged. Small screens use `WorkList`. "Saved state" and "Not provided" are gone.
- Marking tiles (P13-01): "Awaiting publish" is a link to the queue with `aria-current="true"`. "Submitted" and "Published" are counts. A note says what the queue lists. The class switcher is labelled "Class context", with the hint "Filters the counts and the queue."; a single class shows as a labelled value (P13-07).
- Tests updated where they asserted removed copy: `marking-queue.test.tsx`, `test-service.test.ts`, `test-view.test.tsx`, `class-detail-view.test.tsx`, `classes-service.test.ts`; `e2e/tutor-marking.spec.ts` for the "Class context" label and the tile markup. New: `homework-status.test.ts`.

## 13-03 — Dashboards (`e81a16b9`)

- `dashboard/next-up.ts` (pure): homework to do, open online tests, feedback published in the last 14 days, and announcements started in the last 7 days that have not ended. Soonest first, capped at 6 (P13-02..P13-05). The model holds titles, links, dates and a status only.
- `dashboard-service.ts`: `getNextUp` reads each source only with the Student's capability for it, in parallel, with up to 6 classes for announcements. A failed source sets `incomplete`, and "Some items couldn't be loaded. Refresh" is shown. `getToMark` reads the counts once per linked class, leaves out a class whose count is refused (an enrolled Tutor's own classes), shows "Count unavailable" for a failed count, and shows a total only when every count loaded (P13-06).
- `dashboard-view.tsx`: "To mark" tiles (each links to `/marking?classId=…`) and "Next up" above "Your classes", each streamed in its own Suspense boundary. The class cards use the shared `ClassMetadata`.
- Tests: `next-up.test.ts`, `dashboard-view.test.tsx` (7).

## 13-04 — Progress (`a7e1810a`)

- The score trend has 0, 50 and 100% axis labels and its first and last dates beside the SVG (decorative, `aria-hidden`). The table stays visible as the text alternative, and the SVG `desc` points to it (P13-15, P13-16).
- Both progress tables use `ScrollableTable` + `Table` (C-06), with unchanged region names.
- When nothing is recorded, the page shows one empty state and no table or chart. An empty section says so in one line, with no empty table.
- Knowledge points are "Knowledge point 1…n". Subject and level names that are not available are hidden. Statistics are a `DescriptionList`.
- The caveats are in one "About this data" disclosure in plain words. The filter hint reads "From and To each include the whole day, in UTC."
- Tests: `progress-view.test.tsx`, plus `e2e/progress.spec.ts` and `e2e/student-accessibility.spec.ts` for the single empty state.

## 13-05 — Evidence

See `13-VERIFICATION.md`.
