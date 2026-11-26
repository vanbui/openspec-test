# Phase 14 summary: Navigation, media and polish

**Status:** complete 2026-11-26 (targeted verification passed). **Requirements:** UIX-13, UIX-14, UIX-15, UIX-16 and UIX-18, all complete. **Plans:** 5/5 (`14-PLANS.md`).

## What landed

| Plan | Delivered |
|---|---|
| 14-01 | Below 1024px the Menu drawer replaces the sidebar (P14-01). A general `Breadcrumb` (trail plus current page) sits in PageHeader on every detail route (P14-02). Marking's crumb stays a full-page anchor, so the departure guard still runs. |
| 14-02 | Compact PDF toolbar (P14-03): an icon group, a "1 / 3" indicator, zoom in an overflow menu below 640px, and icon-only Open, Download and Reload on phones. "Page text" is a disclosure, and "Reload material" is the one refresh action. It re-reads the material and the file. |
| 14-03 | `docs/guides/lms-voice-guide.md`. System terms are removed from the copy, and a copy-guard test keeps them out. Dates render in the viewer's local time through `LocalTime`, and the E2E browser zone is fixed to UTC, with one Sydney case (P14-04). |
| 14-04 | Class cards have one title link with a stretched hit area. Standalone links are 24px targets. The full-inventory gate `e2e/inventory-gate.ts` runs on every rendered route at 320, 375, 768 and 1440 in both themes, and `route-inventory.test.ts` enforces it (P14-05, P14-06). |
| 14-05 | ADR 0012: LMS stays light-only, with dark mode as an optional later phase (P14-07). Review fixes F-1 to F-7 (14-REVIEW): drawer focus at tablet widths, no breadcrumb in an open or exam test player, scrolling that stays clear of the sticky header, and header spacing. The targeted E2E runs, the screenshots and the re-run UI review (21/24, no High findings) are recorded in `14-VERIFICATION.md` and `14-UI-REVIEW.md`. |

## Follow-ups (not in this phase)

- Online-test introduction and exam-link expiry times in local time. Both need a change to the row type of their shared schema helpers (RR-01).
- The class name in the breadcrumb, which needs a class-name read on content pages (RR-02).
- Stabilise `video-playback` keyboard seek (pre-existing) and `tutor-marking:563` (recorded in Phase 13).
- An independent confirmation of the 21/24 re-run review before the milestone audit.
- Milestone close: the v1.1 milestone audit, with the full suites per Validation scope.
