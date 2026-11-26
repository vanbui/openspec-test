---
phase: 14
status: passed
validation: targeted
verified: 2026-11-26
gaps:
  - "SC5's 21/24 comes from a self-review by the implementing session (14-UI-REVIEW.md). An independent re-run should confirm it before the milestone audit relies on it."
  - "Two pre-existing intermittent E2E cases are not caused by this phase: video-playback.spec.ts:29 (keyboard seek; it fails on the pre-phase source too) and tutor-marking.spec.ts:563 (recorded in 13-VERIFICATION)."
  - "The online-test introduction and exam-link expiry rows are still labelled UTC strings (P14-04, RR-01)."
---

# Phase 14 verification: Navigation, media and polish

**Result: passed (targeted validation).** Start `88fa0423`, end at the commit that records this file.

## Change set

`git diff --name-only 88fa0423..HEAD`:
- **`apps/lms`:** source (37 files under `src`), unit tests, E2E specs, the new `e2e/inventory-gate.ts` and `e2e/navigation-polish.spec.ts`, and `playwright.config.ts`, which now fixes the browser `timezoneId` to UTC.
- **Docs:** `docs/guides/lms-voice-guide.md` and `docs/adr/0012-lms-stays-light-only.md`.
- **Planning:** this phase directory.

**Nothing under `apps/backend`, `apps/csrm`, `packages/` or `docs/references/` changed.** The semantic-style guard's rules did not change.

## Checks selected and why

| Changed area | Check | Why |
|---|---|---|
| `apps/lms` (every file) | `pnpm --dir apps/lms typecheck`, `pnpm --dir apps/lms lint` (the semantic-style guard over both applications) | Whole-package checks always run |
| `apps/lms/src` | `vitest related --run` on the 37 changed source files, plus `e2e/route-inventory.test.ts` | Unit tests the change reaches |
| Shell, breadcrumbs, PDF viewer, copy and dates, class cards, global CSS | The E2E specs that drive them, in both themes, in the desktop (1440) and mobile (375) projects. Every rendered route is also covered by the inventory gate at 320, 375, 768 and 1440 | Routes the phase touches. The global CSS and shell reach every route |
| Backend, CSRM, shared packages | Nothing | Not in the change set |

## Results

- **Typecheck:** clean. **Lint:** 0 violations across both applications, so CSRM's result is unchanged.
- **Unit tests:** `vitest related` passed 403/403 (29 files) on the final change set, including the new `breadcrumb.test.tsx` and `copy-guard.test.ts` and the route-inventory gate rule.
- **Inventory gate, first run (EdBright, desktop):** 27 passed, 1 failed. The Practice links were 21px tall. They were fixed and the routes re-run.
- **E2E EdBright, first targeted run (24 specs, 932 tests):** 801 passed, 21 failed, 110 skipped. Every failure was traced:
  - **This phase's markup:** the review fixes F-2, F-4 and F-5 (14-REVIEW).
  - **Tests still asserting old copy or link names:** the scanned-PDF sentence, the class card link name and the announcement link scope.
  - **The pre-existing video seek case.**
- **E2E EdBright, re-run of the affected specs on the fixed build (12 specs):** 465 passed, 9 failed. Six of the failures were the new journey spec's own test bugs, then fixed. The rest were `video-playback` (twice) and `tutor-marking:563` once. The scroll-padding change had pushed `tutor-marking:563` to 3/3 failures; scoping it off the marking workspace brought it back to Phase 13's intermittent rate, 1 of 3.
- **Drawer and focus (F-6, F-7):** `navigation-polish`, `shell`, `responsive` and `accessibility`, repeated twice in EdBright, passed 72/72.
- **E2E BProton (14 specs):** 493 passed, 0 failed, 99 skipped.
- **E2E EdBright confirmation** (`navigation-polish`, `private-media`, `student-accessibility`, `tutor-marking`, `student-journey`, `exam-link`): 328 passed. One failed, `tutor-marking.spec.ts:563` (intermittent, see below).
- **After the last CSS change (header spacing),** the inventory gate cases plus `navigation-polish` SC1, SC2 and SC4 and the screenshot case passed 37/37 in EdBright and 37/37 in BProton.
- **Skips:** they are project-scoped (cases that run in one viewport project only), the gate cases that run once from the desktop project, or opt-in screenshot cases. No selected journey skipped for a missing environment.

### Not caused by this phase

- **`video-playback.spec.ts:29` ("native controls…"):** it is intermittent at its `ArrowRight` seek step. On the pre-phase source (`88fa0423`, checked out temporarily, EdBright) it failed 2 of 4. The `<video>` element and its handlers did not change in this phase (14-REVIEW R-07).
- **`tutor-marking.spec.ts:563`:** it is intermittent, as recorded in 13-VERIFICATION. Its symptom is the same: Tab reaches the bar before the rubric.

## Success criteria

1. **SC1, true.** Below 1024px the sidebar gives way to the Menu drawer, and from 1024px the sidebar shows (`navigation-polish` SC1 at 375, 768, 1023, 1024 and 1440). After a drawer navigation, focus lands on the new page's h1 (F-6, F-7). Every detail route shows a breadcrumb in its PageHeader, before the h1 (`navigation-polish` SC1). The open test player has no breadcrumb by design: leaving an attempt goes through its exit control, which saves first. The public exam player has none either (D-17).
2. **SC2, true.** At 375px the PDF toolbar is two rows. It has an icon group, a "1 / 2" page indicator and Go to page. Zoom sits in "More PDF options". Open, Download and Reload are icon buttons that keep their accessible names. "Page text" is a closed disclosure, and the viewer has one refresh action (`navigation-polish` SC2; `private-media`, both themes).
3. **SC3, true.** The voice guide is `docs/guides/lms-voice-guide.md`. The copy guard test keeps the system terms out. Dates on announcements, modules, writing, marking, results, progress, video and the retry times render through `LocalTime` in the viewer's zone (`announcements` local-time case in Sydney). "Saved state" is gone (Phase 13). Two rows are still labelled UTC (gap above).
4. **SC4, true.** A class card has one title link with a stretched hit area, and the metadata sits outside its accessible name (`navigation-polish` SC4). The inventory gate passes on every rendered route in `e2e/route-inventory.ts` at 320, 375, 768 and 1440, in both themes. Each route has no axe violations (WCAG 2.2 AA tags), no horizontal overflow, targets of at least 24px and form fields of at least 44px. `route-inventory.test.ts` fails if a rendered route has no covering spec that calls the gate. **Reading:** "44px for controls" means form fields (P14-06). Buttons follow the theme height: 44px in EdBright, 36px in BProton at 768px and wider.
5. **SC5, true, with the caveat above.** ADR 0012 records the dark-mode decision: light-only, with dark mode as an optional later phase. The re-run review (`14-UI-REVIEW.md`) scores 21/24 with no High findings.

## Browser evidence

`screenshots-after/` holds 36 images: the Student dashboard, classes, class, homework detail, PDF material and profile, in both themes at 375, 768 and 1440. They were captured by the opt-in case in `navigation-polish.spec.ts` against the final build. The 375 material, 375 class, 375 homework detail, 768 classes and 1440 dashboard images were reviewed. That review led to the header-spacing fix and to the screenshot waiting for the loaded PDF. axe and the console-error checks run inside the covering specs.

## Not run in full

- The backend suite, the CSRM unit and E2E suites, the real-backend LMS specs (`student-real-backend`, `tutor-real-backend`, `milestone-journey`) and the performance spec. The real-backend specs had link-name assertions updated (`View your draft` and `View your submission`), but they need the live stack and were not run. The milestone audit should run them.
- The whole LMS unit suite: the `related` selection was run instead.
- The whole LMS E2E suite. The selection covered 24 specs in EdBright and 14 in BProton, and BProton ran the theme-sensitive specs plus every gate case. Specs whose routes this phase did not render differently were not run: `enrol`, `auth`, `csrm-token-regression`, `content-recovery` in BProton, `online-test-result` in BProton, and `performance`.
