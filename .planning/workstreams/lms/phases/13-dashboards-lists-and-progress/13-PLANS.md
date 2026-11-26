# Phase 13: Plan set

Five plans, run in sequence. Requirements UIX-10, UIX-11, UIX-12; success criteria SC1–SC4. Decisions P13-01..P13-16 in `13-CONTEXT.md` are binding. Paths below are relative to `apps/lms/` unless they start at the repository root. No `apps/backend`, contract, CSRM or shared-package change, so no backend or CSRM test runs (Validation scope, "What changed").

| Plan | Requirement | Deliverable | Dependency |
|---|---|---|---|
| 13-01 | UIX-11 | Badge, Table, ScrollableTable, WorkList, format helpers, unit tests | Phase 11 |
| 13-02 | UIX-11, UIX-10 (tiles, switcher) | Homework, online tests, class modules and marking queue on the one pattern; tile filter; class-context switcher | 13-01 |
| 13-03 | UIX-10 | Student "Next up" and Tutor "To mark" on the dashboard | 13-01 |
| 13-04 | UIX-12 | Progress chart axes, one empty state, hidden unavailable names, "About this data" | 13-01 |
| 13-05 | SC1–SC4 | E2E additions, axe at 375/768/1440 for touched routes, browser check, screenshots, verification | 13-02..13-04 |

## Verification contracts

**Unit gate U:** `pnpm --dir apps/lms typecheck`, `pnpm --dir apps/lms lint` (the lint script also runs the semantic-style guard), and `pnpm --dir apps/lms exec vitest related --run <changed source files>` plus each plan's new test files.

**Browser gate B (13-05):** the E2E specs that drive the changed routes, in both themes (theme is build-time: set `IDAMBOX_LMS_THEME`), desktop and mobile projects, with `LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1` where the journey specs need them. Selection, from the change set: `shell-journey`, `shell`, `states`, `scope-isolation`, `responsive`, `accessibility` (dashboard and classes), `student-journey`, `writing`, `online-test-player` (list entry), `tutor-marking` (queue), `tutor-tests` (module resources), `progress`, `student-accessibility`, `tutor-accessibility`, `role-correct-journeys` (module items), plus the new `dashboard-lists.spec.ts`. Stop any hand-started dev server first.

## 13-01 — Shared list primitives

**Files:** new `src/components/ui/badge.tsx`, `src/components/ui/table.tsx`, `src/components/page/scrollable-table.tsx`, `src/components/page/work-list.tsx`, `src/lib/format.ts`, with tests `src/components/page/work-list.test.tsx`, `src/lib/format.test.ts`.
**Tasks:** write the shadcn new-york Badge and Table against semantic tokens (P13-09); ScrollableTable region; WorkList/WorkListItem (P13-08); `formatDuration` and `LocalTime` (P13-10).
**Verify:** U. Tests cover hidden empty fields, one link per item with an accessible name, Badge text always present, region name and focusability, and duration cases (0, 45, 60, 600, 5400 seconds and undefined).

## 13-02 — Lists and the marking queue

**Files:** `src/features/writing/writing-view.tsx` (homework list), a new `src/features/writing/homework-status.ts`, `src/features/tests/test-view.tsx`, `src/features/tests/test-schema.ts` (`introMetadata` hides empty fields and formats duration), `src/features/classes/class-detail-view.tsx`, `src/features/classes/classes-service.ts` (resource kind on `ModuleResource`; hide "Not provided" module fields), `src/features/marking/marking-queue.tsx`, `src/app/(protected)/marking/page.tsx` (tiles, switcher label), and their tests.
**Tasks:** apply P13-11..P13-14 and P13-01, P13-07.
**Verify:** U, plus the existing tests next to each changed file (`writing-view`, `test-view`, `test-intro`, `class-detail-view`, `classes-service`, `marking-queue`), updated only where an expectation is about the removed "Not provided" or "Saved state" text.

## 13-03 — Dashboards

**Files:** `src/features/dashboard/dashboard-service.ts`, new `src/features/dashboard/next-up.ts` (pure selection and ordering, tested), `src/features/dashboard/dashboard-view.tsx`, `src/app/(protected)/dashboard/page.tsx`, tests `next-up.test.ts`, `dashboard-view.test.tsx`.
**Tasks:** P13-02..P13-06. Read each source only with its capability; parallel reads; a failed source degrades only its part.
**Verify:** U. Tests cover ordering, the 6-item cap, the 7- and 14-day windows at their edges, the OFFLINE and closed exclusions, no mark or feedback text in the model, per-source failure, and the Tutor total hidden when a count fails.

## 13-04 — Progress

**Files:** `src/features/progress/progress-charts.tsx`, `progress-results.tsx`, `progress-view.tsx`, `progress-model.ts`, and their tests.
**Tasks:** P13-15.
**Verify:** U, plus `progress-view.test.tsx` and `progress-model.test.ts`.

## 13-05 — Evidence and verification

**Tasks:** add `e2e/dashboard-lists.spec.ts` for SC1–SC3 on the journey fixture (a Student sees at least one Next up item; a Tutor sees To mark per class; the Awaiting publish tile filters and marks itself current; homework, tests and module items show a type, status and one action; no page overflow at 375). Update the progress spec for SC4. Run B. Check the dashboard, homework, tests, a class, marking and progress in the browser at 375 and 1440 in both themes; take after-screenshots into `screenshots-after/`. Write `13-VERIFICATION.md` with the change set, the checks selected and why, the results, and the suites not run in full; then `13-REVIEW.md`.
