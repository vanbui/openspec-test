---
phase: 15-fix-what-is-there-gap-closure
plan: P2-01
requirements: [STU-13, STU-15]
status: complete
---

# 15-P2-01 summary: centre time, calendar dates and class pages

## What changed

- **One centre time (STU-13).** `apps/lms/src/lib/format.ts` has `centreDateText` (en-AU, `Australia/Sydney`, the same on the server and after hydration) and `calendarDateText` (a `YYYY-MM-DD` value keeps its authored day; an instant shown as a date uses the Sydney day). The UTC/viewer-zone helpers are gone. `LocalTime` no longer switches zones on hydration. Every visible "UTC" is removed: retry times, writing and marking submission times, the test introduction, the test player's finish-by time, the exam expiry, Progress dates and chart labels. Progress filters read "From" and "To"; the filter note says "Date filters use the server's whole days." and About this data says "Dates and times use the centre's time. Date filters use the server's whole days. These may start and end at a different time." Query boundaries are unchanged (P15-P2-02).
- **Authored module order (STU-15).** `createModuleCollection` reads every page of the class's modules through the existing scoped operation (page size 100, at most 1,000), checks each page's pagination, total and unique document IDs, and refuses an incomplete set. `createModulesService` sorts by `orderIndex` (zero kept, missing last), then document ID, and only then applies the displayed page. A failed or unprovable collection keeps the class summary and shows "We couldn't load your modules. Try again." with one Retry modules action.
- **Dates without times.** Module start and end dates use `calendarDateText`.
- **Breadcrumbs name the class.** `features/classes/class-context.ts` resolves the class only after the resource is admitted. It proves the relationship from the class's own module list (materials, recordings, homework videos) or its announcement list, then reads the class name through the typed class read, shared within the request. If anything can't be proved, the trail is just "My Classes". No class name or class link comes from the URL. Tutors on Student-only material and announcement URLs now get "View my classes" (`/classes`) instead of an unverified class link.
- **Empty descriptions hidden.** Class, module, material and announcement views omit absent or whitespace-only descriptions and their wrappers. The "No module/class description has been provided." and "Some announcement content could not be displayed." placeholders are gone.

## Deviations

- The plan's file list named `class-card.tsx` and `announcement-content.tsx`; neither needed a change.
- Unscoped module reads (no `classId`) now return `malformed`; every caller passes a class. Unit tests updated to match.
- E2E stand-ins were made faithful to the real module endpoint (echo `page`/`pageSize`, always return `documentId`, include `meta.pagination`), and the student stand-in's module now lists its material, as the real module summary does. `role-correct-journeys` walks display page 1 only, because both modules now sort onto it.
- Voice-guide rule 3 (viewer time) conflicts with STU-13. Reconcile `docs/guides/lms-voice-guide.md` in a separate documentation change (follow-up, not done here).

## Validation (targeted)

**Change set:** the 29 `apps/lms/src` files in the P2-01 commit, the new `class-context.ts` and its test, and the E2E stand-ins and specs listed above.

| Check | Result |
|---|---|
| `pnpm --dir apps/lms typecheck`, `pnpm --dir apps/lms lint` (semantic-style guard) | Clean; guard 0 violations |
| `vitest related --run` on the changed sources | 1205 passed; 3 stale UTC expectations fixed, then 54/54 on the three files |
| E2E, EdBright, desktop and mobile: navigation-polish, progress, announcements, exam-link, tutor-tests, student-accessibility, tutor-accessibility, content-recovery, online-test-player, private-media, video-playback, shell, states, role-correct-journeys, scope-isolation | First run 555 passed, 21 failed, 94 skipped. 17 failures were stale expectations or stand-ins from this plan (fixed). `states.spec.ts:188` failed once and passed on the rerun (single-use refresh-token race noted in the spec). Rerun of the 8 affected specs: 371 passed, 3 failed, 22 skipped |
| Remaining failures | `video-playback.spec.ts:29` keyboard seek (recording desktop and mobile, homework video mobile): pre-existing, recorded since Phase 11 |

**Not run here:** BProton (run once for the Part 2 union at the end), axe at 320 and 768 outside the specs' own widths, backend, CSRM, real-backend and performance suites (none reached). Skips are not examined per test here; the Part 2 final verification reconciles them.
