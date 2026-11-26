# Phase 9 - Evidence

Host: macOS (Darwin 24.6.0). Branch `lms`. Every run below is targeted unless the "Milestone gate" section says otherwise.

## QA-01

Criterion 1: a Student completes homework, takes a test and sees a released mark; a Tutor AI-assists and publishes; the cross-application person cannot cross applications.

| Run | Command (from the repository root) | Result |
|---|---|---|
| Milestone journey, real Strapi, deterministic provider, at `38f819ce` | `LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 pnpm --dir apps/lms exec playwright test e2e/milestone-journey.spec.ts` | 6 passed, 0 failed, 0 skipped (3 tests × desktop 1440 and mobile 375) |
| Scope isolation, journey fixture | `LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/scope-isolation.spec.ts` | 18 passed, 0 failed, 0 skipped |
| Tutor real backend (re-run: `prepareTutorMarking`'s guard changed) | `LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 pnpm --dir apps/lms exec playwright test e2e/tutor-real-backend.spec.ts` | 4 passed, 0 failed, 0 skipped |

What the journey proves:
- **Homework:** the Student submits through `/homework/[id]`. Before publish, Strapi's response for the submission has no `ai*`, `tutor*`, `finalScore` or `releasedAt` field, and no AI suggestion text, even after the Tutor saves. The Tutor requests AI suggestions, adopts and edits them, and publishes. The Student then reads the released feedback and score in Strapi and on the page.
- **Test:** before submit, Strapi's test definition and the page carry no `isCorrect`, correct options, explanation or score. The selected answer survives a reload (server autosave). After submit, the result and analysis appear.
- **Cross-application:** the same person (CSRM Requestor and LMS Student birthrights) reads `/api/v1/my_requests` with a CSRM-audience token and is refused with the LMS-audience token. The reverse holds on an LMS writing submission. The LMS web app given the CSRM-audience token renders none of the person's LMS content.

**Deviation from P9-02.** `csrm-token-regression.spec.ts` is the Phase 5 CSRM design-token screenshot regression (run only through `scripts/lms/capture-phase5-csrm-visual.mjs`), not a cross-application token test. Phase 9 changes no design token, so it does not apply to QA-01. Cross-application refusal is proven by the journey's third test and by `scope-isolation`.

## QA-02

Criterion 2, first half: every LMS page passes the axe sweep.

`apps/lms/e2e/route-inventory.ts` lists all 27 `page.tsx` routes with their actor, states and covering specs. `route-inventory.test.ts` (3 tests, pass) fails when a page has no entry, an entry has no page, or a rendered route's covering spec runs no axe. `/` only redirects (to `/dashboard` or `/sign-in`, asserted in `auth.spec.ts`), so it has no page of its own to scan.

The sweep is the covering specs, run in both themes and both viewport projects (desktop 1440, mobile 375), at `0cc223cf`:

| Run | Command | Result |
|---|---|---|
| Journey mode, edbright | `LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 IDAMBOX_LMS_THEME=edbright pnpm --dir apps/lms exec playwright test e2e/student-accessibility.spec.ts e2e/accessibility.spec.ts e2e/online-test-player.spec.ts e2e/tutor-tests.spec.ts e2e/tutor-accessibility.spec.ts e2e/exam-link.spec.ts` | 352 passed, 0 failed, 0 skipped |
| Enrol mode, edbright | `LMS_E2E_ENROL_FIXTURE=1 LMS_API_BASE_URL=http://127.0.0.1:3905/api IDAMBOX_LMS_THEME=edbright pnpm --dir apps/lms exec playwright test e2e/enrol.spec.ts` | 12 passed, 0 failed, 0 skipped |
| Journey mode, bproton | as above with `IDAMBOX_LMS_THEME=bproton` | 352 passed, 0 failed, 0 skipped |
| Enrol mode, bproton | as above with `IDAMBOX_LMS_THEME=bproton` | 12 passed, 0 failed, 0 skipped |

`exam-link.spec.ts` ran in the journey runs above, which also covers 09-05's exam-page change.

**Deviation from P9-04.** The plan named a new `accessibility-sweep.spec.ts` that would drive every inventory entry. Each screen's spec already owns a fixture API shaped for that screen, so one new spec would have copied all of them. Instead, the inventory names the covering specs and its test enforces that they exist and run axe. The sweep is the run of those specs in both themes.

## QA-03

Criterion 2, second half: an LMS performance baseline is recorded with the CSRM Phase 8 method.

Record: `docs/performance/lms-phase-09-baseline.md`. Command: `LMS_E2E_PERFORMANCE=1 LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 pnpm --dir apps/lms exec playwright test e2e/performance.spec.ts --project desktop`. Result: 11 passed, 0 failed, on a quiet machine. Every route is within CSRM's ceilings with no override; delivered JS is 250–265 KB (83–88% of 300 KB), TTFB 25–31 ms, LCP 140–156 ms.

The first run found a product defect: a module with more than 100 tests failed the class page. It is fixed in `eca8f93c` (unit test), and the whole run was repeated after the fix.

## Milestone gate

The full standing gate (P9-10, "Validation scope" item 6), run with `node scripts/lms/run-phase9-gate.mjs` at `1569e901` on 2026-11-18/19, on a quiet machine. Logs are in `apps/lms/.tmp/gate/phase9/` (git-ignored). The backend suite ran with the disposable PostgreSQL gate up (credentials generated for the run, never written down), so its `bothEngines` cases ran on SQLite and PostgreSQL.

| Command id | First run | After fixes | Notes |
|---|---|---|---|
| backend (full, SQLite + PostgreSQL) | 7,104 passed, **5 failed**, 0 skipped (4 h 2 min) | the two failing files re-run: 57/57, 0 skipped, both engines | All five came from Phase 8 amendment 2 (`passwordSetup`) in two tests Phase 8's targeted runs never selected; tests aligned with the approved record in `3698700d`. The rest of the suite was not re-run |
| csrm-typecheck, csrm-api | pass | — | |
| csrm-unit | 8,492 passed, 0 failed | — | |
| csrm-e2e (full) | 296 passed, **17 failed**, 40 skipped | the failing files alone: **19 failed** | Not caused by Phase 9; see below |
| csrm-performance | 14 passed, 0 failed | — | No budget breach |
| pkg-design-tokens, eslint-config, math-markdown, online-test-grading, strapi-client, web-auth | 8, 64, 50, 11, 36, 104 passed; 0 failed | — | |
| lms-typecheck, lms-lint, lms-api, lms-build | pass | — | |
| lms-unit | 1,332 passed, 0 failed | — | |
| lms-e2e-journey (edbright, bproton) | **did not start** (Playwright loaded the Vitest inventory test) | 788 passed, 0 failed, 166 skipped, each theme | Fixed in `3698700d` (Playwright ignores `*.test.ts`). The skips are the real-backend, enrol and shell specs, which run in their own modes below |
| lms-e2e-default (edbright, bproton) | did not start (same cause) | 4 passed, 50 failed, 326 skipped, each theme | The 50 are journey-fixture specs that refuse to run outside journey mode by design ("critical tests must not skip"); all pass in the journey runs above. Default mode is not a valid gate for them |
| lms-e2e-enrol (each theme) | 12 passed, 0 failed | — | |
| lms-e2e-shell (each theme) | 67 passed, 0 failed, 1 skipped | — | The skip is the same single case as at Phase 5 (floor 63/1) |
| lms-e2e-real | 26 passed, 0 failed, 0 skipped | — | Includes the milestone journey |
| lms-performance | 11 passed, 0 failed | — | Within budgets at the gate commit |

**CSRM E2E failures.** The 17 failures (contest points ×10, notification centre, response stage ×2, review and acceptance, risk curation ×2, AI provenance) reproduce when their files run alone, so they are not load. They are not Phase 9's:
- Phase 9 changed no file under `apps/csrm` (`git diff fec49771 HEAD -- apps/csrm` is empty).
- Its backend changes are LMS-scoped: the exam-path lookup runs only when `application === "lms"`, and the rest is under `src/lms`, LMS tests and LMS admin pages.
- This branch's CSRM code equals `main` and `origin/csrm`. The `csrm` workstream recorded its last passing full run (17.2-15, 315 passed, 0 failed) on 2026-11-17 16:20, and 114 CSRM commits (mostly `17.2-review` fixes to these same areas) landed afterwards. Its STATE says its post-execution gates are next.

This attribution was not proven by running the suite at the pre-Phase-9 commit. It is a **handoff to the `csrm` workstream** and an operator decision (09-UAT D8). Under "Stay in your lane", Phase 9 does not change CSRM's work.

**Not a full pass.** The gate is complete except for the CSRM E2E suite. After the fixes, the backend suite was re-run only for the two failing files, not in full.
