# Phase 16 web evidence: plans 16-07 and 16-08

Recorded 2026-11-27 on the Windows host (single-session execution). Start revision `75eaf692`; this evidence covers the 16-07/16-08 commit that follows it.

## Change set

`apps/lms` only:

- `src/features/tests/` (`test-state.ts` new, `test-schema.ts`, `test-service.ts`, `test-view.tsx`)
- `src/features/work/` (new: `complete-collection.ts`, `work-service.ts`, `todo-model.ts`, `todo-view.tsx`)
- `src/features/classes/` (`classes-service.ts`, `class-detail-view.tsx`)
- `src/features/dashboard/` (`dashboard-service.ts`, `next-up.ts`, `dashboard-view.tsx`)
- `src/features/practice/practice-schema.ts` and `src/features/progress/progress-schema.ts` (the shared subject-level projection)
- `src/components/page/secondary-details.tsx` (new) and `src/components/page/work-list.tsx` (hover contrast)
- `src/app/(protected)/todo/page.tsx` (new) and `src/lib/auth/return-to.ts`
- unit tests beside each file
- E2E: `phase16-work.spec.ts` and `phase16-todo.spec.ts` (new); `student-fixtures.ts`; route inventory and Student accessibility matrix; updated expectations in the online-test player and result, role-correct journeys, student journey and video playback specs

Not touched: `apps/backend`, the contract, generated clients, `packages/`, `apps/csrm`.

## Checks selected and why

| Area changed | Check | Result |
|---|---|---|
| `apps/lms` (whole package) | `pnpm --dir apps/lms typecheck`; `lint` (with the semantic-style guard); the `next build` type check, which also covers `e2e/` | clean; guard 0 violations; build clean |
| Changed LMS source | `vitest related --run` on the 18 changed source files | 63 files, 1010/1010 |
| Route and accessibility registration | `vitest run e2e/route-inventory.test.ts src/lib/testing/student-accessibility.test.ts` | 168/168 |
| `returnTo` | `vitest run src/lib/auth/auth.test.ts` | 22/22 |
| Screens and flows that changed or read changed components | Fixture E2E (oidc + journey fixture), desktop + mobile, each theme with its own build: `phase16-work`, `phase16-todo`, `dashboard-lists`, `online-test-player`, `online-test-result`, `role-correct-journeys`, `student-journey`, `scope-isolation`, `progress`, `student-accessibility`, `navigation-polish`, `video-playback`, plus `writing` and `tutor-accessibility` (the other `WorkList` consumers) | EdBright 493 passed / 4 failed / 27 skipped; BProton 493 passed / 4 failed / 27 skipped |

**The four failures** in each theme are `video-playback.spec.ts:29` (recording and homework video, desktop and mobile): the keyboard seek step leaves `currentTime` at 0. This is the pre-existing Phase 11 gap recorded in `STATE.md` (host media playback). Nothing in this change set reaches the video viewer.

**The 27 skips per theme** are project-scoped and run in their other project: the Student and Tutor inventory gates run once per theme in the 1440 project, and the journey-only guards are not skipped in journey mode. The exceptions are two screenshot-evidence captures, `dashboard-lists.spec.ts:61` and `navigation-polish.spec.ts:85`, which need `LMS_PHASE_SCREENSHOT_DIR`. They are recorded for the 16-09 run.

## Defects found and fixed during validation

1. **`/todo` was not an allowed sign-in return**, so a session that started there landed on the dashboard. The bare path is now admitted; queries and sub-paths are still refused.
2. **The parked fixture leaked class A's homework title into class B's modules.** It was a fixture defect that the identity-switch secrecy check caught; it was not a product leak.
3. **Muted metadata on a hovered linked card** measured 4.39:1 in EdBright (an existing token pair, `--muted-foreground` on `--surface-hover`). Linked work cards now lift that text to the full foreground on hover. The palette is unchanged.
4. **Secondary details could revert a reader's pre-hydration toggle.** On mount, the component now adopts the DOM's current state when it differs from the server default.

## Not run in full

The whole-LMS unit and E2E suites, and the backend, CSRM, real-backend and performance suites. No backend, contract, shared package or CSRM file changed, so none of their tests is reached. The Phase 8 performance spec is excluded: no measured CSRM route changed. Real-Strapi postconditions for the own-state views are plan 16-14's.

## Plan 16-09

Start revision `001d72af`.

**Change set:** `apps/lms` only. Source: `app/(protected)/homework/[homeworkId]/page.tsx`, `app/(protected)/submissions/[submissionId]/page.tsx`, and in `features/writing/` the files `writing-view.tsx`, `submission-service.ts`, `released-feedback-view.tsx` and `writing-editor.tsx` (dialog copy only). Unit tests beside them, plus `current-submission.test.ts` (new). E2E: `phase16-writing.spec.ts` (new); `writing`, `writing-submit`, `writing-release`, `student-journey` and `student-accessibility` specs; matrix, route inventory and fixture; the real-backend `milestone-journey` and `student-real-backend` specs (updated, not run).

| Check | Result |
|---|---|
| LMS typecheck; lint with the semantic-style guard; `next build` type check | clean; 0 violations; clean |
| `vitest related --run` on the plan's writing sources and both pages | 60 files, 1141/1141 |
| `vitest run` of `current-submission.test.ts`, `route-inventory.test.ts` and `student-accessibility.test.ts` | 165/165 (154 accessibility cells) |
| EdBright fixture E2E, desktop + mobile: `phase16-writing`, `writing`, `writing-submit`, `writing-release`, `student-journey`, `refusal-status` | first run 106 passed, 6 failed. The six were test expectations written for the old two-page flow: reloading during the submit, and media-blocked buttons that are disabled rather than absent. Fixed and re-run: green (44 passed, together with the cells below) |
| EdBright `student-accessibility` homework, homework-detail, keyboard-dialog and inventory-gate cells | passed; the 20 skips are gates scoped to the 1440 project |
| BProton, the same writing selection | 112/112 |
| BProton, the same accessibility cells | 38 passed, 20 project-scoped skips |
| Screenshot evidence (`dashboard-lists` and `navigation-polish` "screenshots:", with `LMS_PHASE_SCREENSHOT_DIR` set to the session scratch directory), both themes | 3 passed each; 1 skip by design (the Phase 14 capture runs in the desktop project, which drives every width) |

**Not run:** the real-backend specs (`milestone-journey` and `student-real-backend` were edited for the canonical page; plan 16-14 runs the real-service journeys), and the whole-LMS, backend, CSRM and performance suites (not reached).

## Plan 16-11

Start revision `d5e3e0ce`.

**Change set:** `apps/lms` only.
- Source: `features/practice/` (`practice-links.ts` new; `practice-service.ts`, `practice-schema.ts`, `practice-actions.ts`, `practice-session.tsx`, `practice-view.tsx`), both practice pages, and `lib/auth/return-to.ts`.
- Unit tests: `practice-links.test.ts` (new).
- E2E: `phase16-practice.spec.ts` (new); `practice.spec.ts`; `student-accessibility.spec.ts`; the route inventory; `fixtures.ts` (class subject-level ids); `student-fixtures.ts` (catalogue, selection and review stand-ins).

| Check | Result |
|---|---|
| LMS typecheck; lint with the semantic-style guard; `next build` type check | clean; 0 violations; clean |
| `vitest related --run` on the practice sources, pages and `return-to.ts` | 60 files, 1003/1003 (including `practice-links.test.ts` 6/6 and `auth.test.ts`) |
| `vitest run` of `route-inventory.test.ts` and `student-accessibility.test.ts` | green |
| EdBright, desktop + mobile: `phase16-practice`, `practice` and the practice accessibility cells | 64 passed, 2 failed, 2 skipped. The two failures were the C8b test's sign-in (the harness `signIn` can't return to a URL with a query); after the fix, 2/2 |
| BProton, the same selection | 66 passed, 2 project-scoped skips |
| Both themes: `student-journey` and `progress` (the other specs that visit practice) | 36/36 each |

**Not run:** real-service practice (item 2 materialisation and mastery observation are plan 16-14's), and the whole-LMS, backend, CSRM and performance suites (not reached). The new service methods are covered through the E2E stand-in rather than mocked unit tests.

## Plans 16-10, 16-12 and 16-13

Recorded 2026-11-27 on the Windows host (single-session execution). Start revision `74c31f4c`. The three plans were validated together on one working tree and committed as three commits that follow it; the shared E2E fixture, accessibility matrix, route inventory and journey-spec edits land with the 16-13 commit.

**Change set:** `apps/lms` only.
- 16-10: `features/tests/` (result service, schema and view; test schema; timer, submit state, player and actions; repair action), `/tests/[testId]/analysis` (admitted redirect), unit tests beside them; E2E `phase16-result.spec.ts` (new), `online-test-result`, `online-test-player`, and copy-only edits to `milestone-journey` and `student-real-backend`.
- 16-12: `features/progress/` (schema, model, charts, results, filters, view) and their unit tests; E2E `phase16-progress.spec.ts` (new) and `progress.spec.ts`.
- 16-13: `features/announcements/` (`announcement-body.ts` and `announcements-view.tsx` new; service, content, class section), `/announcements` (new) and its detail page, `features/access/route-registry.ts`, `lib/auth/return-to.ts`, unit tests; E2E `phase16-announcements.spec.ts` (new), `announcements.spec.ts`.
- Shared: `student-fixtures.ts`, `route-inventory.ts`, `student-accessibility-matrix.ts`, `student-accessibility.spec.ts`, `student-journey.spec.ts`, `src/lib/testing/student-accessibility.test.ts`, `src/lib/auth/auth.test.ts`.

Not touched: `apps/backend`, the contract, both generated clients, `packages/`, `apps/csrm`.

| Check | Result |
|---|---|
| LMS `typecheck`; `lint` (semantic-style guard); `tsc -p tsconfig.e2e.json` (the `next build` type check) | clean; 0 violations; clean |
| `vitest related --run` on the 16-10 sources | 29 files, 460/460 |
| `vitest run src/features/tests src/features/exam` (after the copy change) | 19 files, 163/163 |
| `vitest run src/features/progress` | 54/54 |
| `vitest related --run` on the 16-13 sources and `return-to.ts`; `vitest run src/features/announcements`, `route-inventory.test.ts`, `student-accessibility.test.ts`, `auth.test.ts` | 966 run, 1 failure (the `returnTo` test that expected `/announcements` to be refused; updated for the new page); then 196/196 and 23/23 |
| EdBright fixture E2E, desktop + mobile, run 1 (16-10 only): `phase16-result`, `online-test-result`, `online-test-player`, `phase16-work`, `student-journey` | 118 passed, 16 failed. Every failure was a test defect: `signIn` waits for its exact return path, which the `/analysis` redirect changes, and the repair stand-in did not admit the closed scenario. Fixed. |
| EdBright run 2 (+ `exam-link`, `phase16-progress`, `progress`) | 181 passed, 5 failed: a duplicate "Mathematics" region (axe `landmark-unique`, a product defect, fixed by naming each trend region "{subject} test scores"), a request filter that counted the dashboard's reads, and a focus call on a non-focusable span. Fixed. |
| EdBright run 3: `phase16-result`, `online-test-result`, `phase16-progress`, `progress`, `phase16-announcements`, `announcements`, `student-journey`, `refusal-status` | **156/156** |
| EdBright `student-accessibility`, cells `result`, `progress`, `mastery`, `announcements`, `announcement`, `class-detail` | 50 passed, 6 project-scoped skips, 2 failed (`mastery: error`: an empty labelled `div` without a role, axe `aria-prohibited-attr`; fixed with `role="group"`); re-run of the `progress` and `mastery` cells **20/20** |
| BProton: the run 3 files plus `online-test-player`, `phase16-work`, `exam-link` | 267 passed, 1 failed: `refusal-status.spec.ts:26` desktop (`/homework-videos` answered 200 once); **3/3 alone** (`--repeat-each=3`). Intermittent, outside this change set. |
| BProton `student-accessibility`, the same cells | **52/52** |

Every owning spec (`phase16-result`, `phase16-progress`, `phase16-announcements`) calls `inventoryGate()` at 320, 375, 768 and 1440 for its changed states, and the Student matrix scans `result`, `progress`, `mastery`, `announcements` and `announcement` in both themes. `/tests/[testId]/analysis` is a redirect entry; `phase16-result.spec.ts` asserts the admitted redirect (3xx to the result, no content) and the foreign reader's 404.

**Not run:** the real-backend specs (`student-real-backend`, `milestone-journey`; plan 16-14 runs them), and the whole-LMS, backend, CSRM and performance suites (not reached: no backend, contract, shared package or CSRM file changed; no measured Phase 8 path reached).
