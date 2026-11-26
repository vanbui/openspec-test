---
phase: 11-design-system-foundation
verified: 2026-11-26
status: passed
final_code_commit: 0e77978c
change_set: 981e27c2^..0e77978c
scope: targeted (SingleAgentPrompt.md "Validation scope"; P11-08)
gaps:
  - "Video seeking (video-playback.spec.ts:29, 4 cells) fails on this host with and without the Phase 11 viewer; pre-existing, not caused by this phase."
  - "Practice, rubric and test/exam player options stay native inputs on the RadioGroup row contract (11-03 deviation)."
  - "LMS performance spec not run: real-backend harness; another session's Strapi was running in this checkout. No dependency or bundle-level change in 11-02..11-05."
---

# Phase 11 Verification — Design-system foundation

## Change set

`git diff --name-only 981e27c2^..0e77978c`: `apps/lms/src` (73 source files, plus their tests), `apps/lms/e2e` (7 specs: copy and two stale assertions), `packages/eslint-config/semantic-styles.mjs` and its test, and `.planning` documents. No change to `apps/backend`, `apps/csrm`, `docs/references/specification.json` or any other package. So no backend test, CSRM test or API check is reached. CSRM lint runs because the guard script is shared.

## Success criteria (ROADMAP.md, Phase 11)

| # | Criterion | Result | Evidence |
|---|---|---|---|
| 1 | Every route's heading through `PageHeader`; marking h1s like every other page; a rule fails on an h1 outside it | TRUE | 11-02 (`08f4429d`); guard rule `lms-h1-owner` with fixture tests; LMS lint 0 violations; screenshots show the serif BProton title on the marking page |
| 2 | No weight 600, non-alias size or px font size in CSS; label/value pairs through `DescriptionList` with one label style | TRUE | Guard rules `lms-font-weight`, `lms-text-size`, `lms-css-font-size`, `lms-css-font-weight`, 0 violations; `DescriptionList` in profile, class cards, dashboard, marking counts and queue rows, released rubric (`a8c04727`, `c408cde4`); `grep "<dl" apps/lms/src` finds only `description-list.tsx` |
| 3 | Every control a shadcn primitive in a `Field`, at least 44px, hint and error through `aria-describedby`, `aria-invalid` | TRUE, with the recorded deviation | 11-01 primitives and Field tests; 11-03 migrations; `--lms-field-height` floors controls at 44px in both themes (`c408cde4`). Deviation: native choice inputs on the RadioGroup row contract (11-03 summary) |
| 4 | Every state through the StatePanel family, one primary action, no duplicates, normalised copy; a rule fails outside the family | TRUE | 11-04; guard rule `lms-state-owner` (literal and folded roles) with fixture tests; two named exceptions with reasons |
| 5 | LMS lint fails on weights, sizes, arbitrary px, px in CSS and colour literals and passes on the app; CSRM lint unchanged | TRUE | 11-05 fixture tests (66/66); `pnpm --dir apps/lms lint` 0 violations; CSRM lint stdout and stderr byte-identical before and after |

## Checks run

**Typecheck and lint (whole package):** `pnpm --dir apps/lms typecheck` and `lint` pass at the final commit (0 violations, 222 LMS files). `pnpm --dir apps/csrm lint` before and after the guard: identical output, exit 0.

**Guard tests:** `node --test packages/eslint-config/semantic-styles.test.mjs`: 66 passed.

**LMS unit tests:** full suite at `0e77978c`, 83 files, 1361 passed. The phase touches most views, so the whole suite ran (54 s) rather than a related selection (which found 30 files, 251 passed).

**E2E, phase union at `c408cde4` (app code final; `0e77978c` changes only two specs).** `LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1`, other `LMS_E2E_*` and `LMS_API_BASE_URL` unset. Specs: accessibility, announcements, auth, content-recovery, exam-link, online-test-player, online-test-result, practice, private-media, progress, public-frame, responsive, role-correct-journeys, scope-isolation, shell-journey, shell, states, student-accessibility, student-journey, tutor-accessibility, tutor-marking, tutor-tests, video-playback, writing-release, writing-submit, writing. The selection is nearly the whole fixture-mode suite because 11-04 touches the shell and every route.

| Run | Passed | Failed | Skipped |
|---|---|---|---|
| EdBright, desktop and mobile (33.6 min) | 806 | 10 | 72 |
| BProton, desktop (18.3 min) | 403 | 4 | 37 |

Every failure was classified and re-run:

| Test | Cells | Cause | Resolution |
|---|---|---|---|
| `announcements.spec.ts:55` | 3 | Stale test: it appended a second `classId`, which 10-02 refuses as missing context | Test fixed (`0e77978c`); passes desktop and mobile in both themes |
| `responsive.spec.ts:38` | 3 | 11-04: `LoadingState`'s `sr-only` status is clipped by design and was counted while the dashboard streamed | Test excludes visually hidden elements (`0e77978c`); passes desktop and mobile in both themes |
| `video-playback.spec.ts:29` | 6 | Native video seek (`ArrowRight`) leaves `currentTime` at 0 | **Pre-existing:** fails identically with the pre-phase `video-viewer.tsx` swapped in; Phase 11 changed only the surrounding markup. Open, not caused by this phase |
| `online-test-player.spec.ts:173` | 1 (EdBright mobile) | Timing | Passed on re-run, EdBright mobile and BProton desktop and mobile |
| `practice.spec.ts:132` | 1 (EdBright mobile) | Timing (30 s timeout on a redirect) | Passed on re-run, same cells |

Skips are by design: viewport-specific tests (mobile drawer, desktop-only), and the development-mode tests in `auth.spec.ts` and `shell.spec.ts`, which ran separately:

**Development mode** (`LMS_E2E_AUTH_MODE=development LMS_E2E_SHELL_FIXTURE=1`, isolated `LMS_API_BASE_URL`): `shell.spec.ts` + `auth.spec.ts`. EdBright desktop and mobile: 71 passed, 9 skipped (OIDC-only and viewport tests); BProton desktop: 35 passed, 5 skipped.

**Enrolment** (`LMS_E2E_ENROL_FIXTURE=1`, isolated `LMS_API_BASE_URL=…/api`), desktop: 6 passed in each theme.

**11-03 selection on the intermediate build (`afa31929` + part 2, before 11-04).** EdBright desktop and mobile: 546 passed, 2 failed (both passed when re-run against the final code: `tutor-accessibility.spec.ts:74`, a 30 s budget over 20 axe passes, and `student-accessibility.spec.ts:94` mastery, where the fixture's membership check returned unavailable). This run is superseded by the union above.

**Axe:** the accessibility, student-accessibility and tutor-accessibility specs run axe across every route family at 320/375/768/1024/1280/1440, both themes, all green in the union. The known `student-accessibility.spec.ts:94` class-detail-empty 320px `target-size` item (Phase 14, UIX-16) did not fail in this run.

**Browser verification and screenshots.** `screenshots-after/` holds 52 full-page captures from production builds of both themes at 375 and 1440 (Playwright on the journey fixture): dashboard, classes, class detail, homework, homework detail, tests, progress, profile, marking queue, marking workspace, sign-in, enrol and the exam state page. The Tutor captures ran on the default fixture, which refuses marking, so they show the refused state through `FailureNotice`; the populated queue and workspace are covered by `tutor-marking` and `tutor-accessibility` with axe. **Before set:** the audit captures in `audits/2026-11-25-ui-review/screenshots/` (BProton only, taken before Phase 11). No EdBright before set exists. Reviewed by eye: titles through `PageHeader`, family states, `DescriptionList` labels, no clipping.

## Not run, and why

- Backend suite, CSRM unit and E2E suites, API checks: no backend, contract or CSRM change.
- Real-backend specs (`student-real-backend`, `tutor-real-backend`, `milestone-journey`): need the real Strapi harness; another session's Strapi was running in this checkout. The same UI ran against the journey fixtures above.
- LMS performance spec (`performance.spec.ts`): real-backend and quiet-machine only. The phase adds no dependency (the Radix primitives landed in 11-01 on the already-installed `radix-ui`). **It owes a run at the v1.1 milestone audit.**
- `themes.spec.ts` (isolated theme runner) and `csrm-token-regression.spec.ts` (Phase 5 CSRM visual script): not reached.

This is a targeted pass. It is not "the full gate".
