# Phase 9: Hardening and UAT - Research

**Researched:** 2026-11-18
**Inputs:** `09-CONTEXT.md` (P9-01..P9-16), `apps/lms/e2e` and `apps/lms/playwright.config.ts` at this branch's head, `scripts/lms/verify-phase5-evidence.mjs`, `08-REVIEW.md`, `docs/performance/phase-08-baseline.md`.
**Method:** single-agent session; research done in session, as in Phase 8.

## RESEARCH COMPLETE

## 1. E2E run modes (QA-01, P9-03)

`apps/lms/playwright.config.ts` serves a **production build** (`pnpm build && pnpm start --hostname 127.0.0.1`, port 3001) and has two projects: `desktop` 1440×900 and `mobile` 375×812. The theme comes from `IDAMBOX_LMS_THEME` (default `edbright`). The specs split into three mutually exclusive modes, chosen by environment:

| Mode | Environment | What runs unskipped | API |
|---|---|---|---|
| Default | none | 4 specs; 242 skip (Phase 5 floor) | none |
| Journey fixture | `LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1` (`fixtures.ts` `journeyEnabled`) | `scope-isolation`, `student-journey`, the writing, test, media, progress, practice, announcement and accessibility specs | fixture API on 127.0.0.1:3902 |
| Real backend | `LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1` (`real-backend.ts` `realBackendEnabled`); refuses `LMS_E2E_JOURNEY_FIXTURE=1` | `student-real-backend`, `tutor-real-backend` | isolated `strapi develop` on 127.0.0.1:3903, deterministic provider |

`csrm-token-regression.spec.ts` runs only through `scripts/lms/capture-phase5-csrm-visual.mjs`.

**Consequences.**
- The milestone journey (P9-01) belongs in **real-backend mode**, because the release gate must be proven against Strapi, not a fixture. `tutor-real-backend` already covers "Tutor requests real suggestions, adopts them, saves, publishes and resets; the Student sees only released marking". `student-real-backend` covers writing withholding, test start and result release. The new spec chains them for one Student and one class and reuses `student-actions.ts`.
- The cross-application person (P9-02): `scope-isolation` ("a linked Tutor and a dual-application Tutor read only their own links", "another application's signed token is refused") runs in journey-fixture mode. The Strapi-side refusal of a CSRM-audience token on LMS routes and the reverse is proven by the backend authorization-matrix and token tests (Phase 1, D-06). The milestone journey adds one real-backend assertion: the dual-application person's LMS session cannot read a CSRM API route, and a CSRM-audience bearer is refused on an LMS route with no private content.
- QA-01 therefore needs three runs: real-backend (journeys), journey-fixture (isolation), and the capture script (CSRM token regression). Each is recorded with its exact command.

## 2. Accessibility sweep (QA-02)

- 17 specs already call axe. `student-accessibility-matrix.ts` is a per-route matrix for Student routes, and `tutor-accessibility.spec.ts` covers the Tutor routes. Public routes (`/`, `/sign-in`, `/enrol`, `/exam/[token]`) are covered piecemeal (`enrol.spec.ts`, `exam-link.spec.ts`).
- There are 27 `page.tsx` files under `apps/lms/src/app` (listed in `09-CONTEXT.md`). The inventory is a typed module in `apps/lms/e2e` (not imported by the app). Its completeness check is a vitest unit test that globs `src/app/**/page.tsx`, maps route-group folders (`(protected)`, `(public)`) away and dynamic segments to the inventory's keys, and fails on any page with no entry or any entry with no page.
- The sweep runs in journey-fixture mode (the fixture API supplies populated, empty, error and denied states deterministically) for both projects, once per theme (`IDAMBOX_LMS_THEME=edbright` and `bproton`, which means two builds). That is four sweep runs. The exam-link route needs an issued token, so it reuses `exam-link.spec.ts`'s fixture setup.

## 3. Performance baseline (QA-03)

- CSRM's method is in `docs/performance/phase-08-baseline.md` and `apps/csrm/e2e/performance.spec.ts`. The arithmetic (`summariseRouteSamples`, `findBudgetBreaches`) is in `apps/csrm/src/lib/testing/performance-metrics.ts`, which is unit-tested. Port it into `apps/lms/src/lib/testing/performance-metrics.ts` with its tests (P9-06).
- The LMS harness already serves `next start` with gzip, so the measured runtime matches CSRM's. The data source is the **real-backend mode** (populated Strapi records), so the spec sits beside the real-backend specs and is gated on `LMS_E2E_PERFORMANCE=1` as well as the real-backend env, so ordinary real-backend runs do not time pages.
- The record names this host: macOS (Darwin 24.6.0), with its Node, pnpm, Next, Strapi, Playwright and Chromium versions read at run time. CSRM's baseline was taken on Windows, so the record warns against comparing absolute numbers across hosts.

## 4. Deferred Phase 8 warnings (P9-08)

`08-REVIEW.md` holds three review sets (A: backend exam links and admin routes; B: admin authoring; C: exam web page), and each set restarts its WR numbering. The deferred ones, with the review section that gives the file and fix:

| ID | Review section (line) | Lane | Contract change? |
|---|---|---|---|
| A-WR-02 | 128 | backend exam routes, LMS-off path | no: answer the uniform 404 when LMS is off |
| A-WR-03 | 139 | backend delivery-field guard (`createMany`) | no |
| A-WR-04 | 152 | backend admin send before window | no: admin route only, keeps the token routes' uniform 404 |
| B-WR-02 | 303 | backend DOCX import | no |
| B-WR-03 | 321 | admin authoring page | no: the payload already carries delivery mode and order |
| B-WR-04 | 331 | backend test delete lifecycle | no: refuse delete while assignments exist, or cascade-expire tokens |
| B-WR-06 | 354 | admin offline import page | no |
| B-WR-07 | 366 | admin MathInput | no |
| B-WR-08 | 381 | backend assignment lookup | no |
| B-WR-10 | 402 | backend `parseConfirmBody` | no |
| C-WR-06 | 613 | web exam page | **full image support would need a token-scoped media operation in `specification.json`**. The fix that needs no contract is to warn the administrator at send (an admin route, outside `specification.json`). It also warns the taker before start, if the published exam schema already carries the image references: `apps/backend/src/lms/exam/controller.ts` populates question, passage and option images, but whether the projection passes them through is checked in plan 09-05 against `docs/references/specification.json`. If it does not, the taker warning would be a contract change, and it is deferred with the rest. Full support is deferred to v2 with this reason (P9-08, P9-12). |

The C set's WR-02..WR-05 (lines 580-607) were fixed in Phase 8 gap closure; only C-WR-06 is deferred. B-WR-09 (answer keys sent to the provider) matters only once a real provider is configured; it stays an operator note (P9-13).

## 5. Threat register (QA-04)

111 LMS plan files carry a `threat_model` section and `05-SECURITY.md` is the only audit. IDs follow `T-{phase}-NN` within a phase, so the register keeps the original IDs and adds a disposition column (mitigated, with evidence; open; transferred to the operator). Grouping: record scope, release gate, identity and tokens (Keycloak audiences, the exam-attempt token, the development identity), cross-application refusal, LMS-off posture, admin extensions, public endpoints (rate limits, uniform responses), private media, the AI provider, and secrets.

## 6. The milestone gate (P9-10)

The Phase 5 full gate's command set is defined in `scripts/lms/verify-phase5-evidence.mjs`:
- CORE: `backend`, `csrm-typecheck`, `csrm-unit`, `csrm-e2e`, `csrm-api`, plus `csrm-performance`.
- LMS: `lms-typecheck`, `lms-lint`, `lms-unit`, `lms-api`, `lms-build`, `lms-e2e`.
- FINAL: `lms-build-bproton`, `lms-e2e-oidc`, `lms-e2e-oidc-bproton`, `lms-e2e-shell`, `lms-theme-builds`, `lms-stale-schema`.
- Floors at Phase 5: `csrm-e2e` 285 passed / 40 skipped with exactly 9 allow-listed failures (decision 9); `csrm-performance` 12/0; `lms-e2e-oidc` 90/154; `lms-e2e-shell` 63/1.

Phase 9 reuses those command identities, adds the packages' tests, the journey-fixture and real-backend LMS runs, and the backend's PostgreSQL-gated cases against the compose PostgreSQL (recipe in the operator's notes for Phase 8: process environment only, credentials file under `$TMPDIR`, deleted after). The script lives at `scripts/lms/run-phase9-gate.mjs` and writes logs to `apps/lms/.tmp/gate/phase9/` (git-ignored). The expected wall time is several hours: backend 1-2 h, CSRM E2E 1-2 h, LMS E2E across four modes.

**Decision-9 check.** `ALLOWED_FAILURES` names the nine CSRM failures "until 17.1-18". CSRM's workstream is now in 17.2, so the nine may be fixed. The gate compares against the current CSRM state: a failure that is no longer present is good, and a new failure is investigated.

## Validation Architecture

| Requirement | Proof | Command family |
|---|---|---|
| QA-01 | milestone journey, real backend, both projects; isolation in journey-fixture mode; CSRM token regression through its capture script | `pnpm --dir apps/lms exec playwright test e2e/milestone-journey.spec.ts` with the real-backend env |
| QA-02 | inventory completeness unit test; the sweep in both themes and both projects | `vitest run e2e/route-inventory.test.ts`, `playwright test e2e/accessibility-sweep.spec.ts` |
| QA-03 | metric unit tests; performance spec; the record | `vitest run src/lib/testing/performance-metrics.test.ts`, `playwright test e2e/performance.spec.ts --project desktop` |
| QA-04 | `09-SECURITY.md` with no open threat | `/gsd-secure-phase 9 --ws lms` |
| QA-05 | `09-UI-REVIEW.md` pillars of at least 3/4; `09-UAT.md` accepted by the operator; milestone audit | `/gsd-ui-review`, `/gsd-verify-work`, `/gsd-audit-milestone` |
