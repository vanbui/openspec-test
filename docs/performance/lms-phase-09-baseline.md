# IdamBox LMS performance baseline (Phase 9, production build)

- **Date:** 2026-11-18
- **Decisions:** P9-06 (`.planning/workstreams/lms/phases/09-hardening-and-uat/09-CONTEXT.md`): the CSRM Phase 8 method, unchanged (`docs/performance/phase-08-baseline.md`, D-24).
- **Evidence:** `apps/lms/e2e/performance.spec.ts` (the measurement) and `apps/lms/src/lib/testing/performance-metrics.ts` (median and budget arithmetic, ported from CSRM with its unit tests, 15 pass).
- **Measured on:** the working tree of commit `9321c37a` plus the class-page fix below, committed with this record.

**These figures are a baseline for this host, not a production SLA.** Browser, web server and API share one laptop. Do not compare absolute numbers with CSRM's Phase 8 baseline, which was measured on a different host (a Windows desktop); compare a later LMS run with this record, on comparable hardware.

## Scope and environment

| Item | Value |
|---|---|
| Host | macOS 15.7.9 (Darwin 24.6.0), Intel Core i7-8750H at 2.20 GHz (6 cores, 12 threads), 16 GB RAM |
| Co-location | `next start`, the real-backend Strapi and Chromium on one machine; no dev server, background test run or build running (quiet machine) |
| Runtime | Node 24.20.0, pnpm 11.24.0 |
| Web | Next 16.3.6 production build (`next build`, then `next start` with its default gzip), React 19.2.4, theme `edbright` |
| API | Strapi 5.51.0 `develop` from the real-backend journey runtime (`apps/backend/tests/helpers/lms-journey-runtime.ts`): a run-isolated SQLite database with the LMS seed and fixtures, the deterministic AI provider, signed OIDC tokens |
| Browser | Playwright 1.58.2, Chromium 145.0.7632.6, `desktop` project, viewport 1440×900, HTTP cache disabled over CDP |

## Method

Exactly the CSRM Phase 8 method (`phase-08-baseline.md`, "Method"): five samples per route, each in a fresh browser context. The sample signs in (the LMS session for the route's actor), lands on the dashboard, leaves for `about:blank`, then opens the route and waits for it to settle and show populated content (the URL, a level-one heading, nothing busy, no load failure, refusal or sign-in page). It runs the completeness self-check (every `/_next/static/` script and stylesheet the document references has a counted response with non-zero delivered bytes) and asserts zero CSP violations. First load is attributed by the document's own references. Post-hydration prefetch is recorded apart and never budgeted. Trace recording is off.

**Adaptations, none of which changes a measurement:** sign-in uses the real-backend session helper instead of the CSRM sign-in helper; CSP violations are collected with an inline `securitypolicyviolation` listener (LMS has no CSP test helper); one Strapi instance serves all routes (`beforeAll`), since it only supplies data and every sample still uses its own fresh browser context.

**Routes.** The plan named ten routes including `/tests/[testId]/result`. The result route needs a submitted attempt per sample, which would change the data under measurement, so it was replaced by `/tests` and `/submissions/[submissionId]`: eleven routes in all.

## Results

Run on 2026-11-18: 11 passed, 1.8 min. Medians of five samples.

| Route | Actor | Scripts | Delivered JS (bytes) | Decoded JS (bytes) | Delivered CSS (bytes) | TTFB (ms) | DOMContentLoaded (ms) | Load (ms) | LCP candidate (ms) |
|---|---|---|---|---|---|---|---|---|---|
| `/dashboard` | Student | 12 | 249,992 | 887,805 | 8,318 | 31.4 | 119.3 | 171.3 | 144 |
| `/classes` | Student | 12 | 249,992 | 887,805 | 8,318 | 30.4 | 121.6 | 170.7 | 144 |
| `/classes/[classId]` | Student | 12 | 250,181 | 888,527 | 8,318 | 28.8 | 121.0 | 177.9 | 152 |
| `/homework` | Student | 12 | 251,760 | 893,028 | 12,510 | 28.7 | 121.5 | 172.2 | 144 |
| `/homework/[homeworkId]` | Student | 12 | 255,949 | 907,986 | 12,510 | 29.8 | 121.1 | 174.5 | 152 |
| `/submissions/[submissionId]` | Student | 12 | 255,949 | 907,986 | 12,510 | 26.9 | 125.4 | 176.4 | 156 |
| `/tests` | Student | 12 | 250,226 | 888,065 | 8,318 | 25.9 | 116.9 | 181.7 | 156 |
| `/tests/[testId]` | Student | 13 | 260,041 | 920,694 | 12,510 | 27.1 | 118.5 | 171.9 | 152 |
| `/progress` | Student | 12 | 253,251 | 899,568 | 8,318 | 25.6 | 116.8 | 176.2 | 156 |
| `/marking` | Tutor | 12 | 253,055 | 899,541 | 8,318 | 24.6 | 116.3 | 171.7 | 148 |
| `/marking/[submissionId]` | Tutor | 13 | 264,616 | 940,165 | 12,510 | 29.3 | 120.5 | 170.4 | 140 |

Post-hydration prefetch: 0 bytes in every sample of every route.

## Budgets

Every route uses CSRM's ceilings unchanged: delivered JavaScript 300,000 bytes, TTFB 500 ms, LCP 2,500 ms (a value equal to its budget passes). No route needed an override (the CSRM rule for one: 1.5 × the measured median, rounded up, with a stated reason). Headroom at these medians: delivered JavaScript uses 83% to 88% of its budget; TTFB and LCP are far below theirs on this host.

## Findings

1. **Fixed: a module with more than 100 tests failed the whole class page.** The first run failed `/classes/[classId]` with "We couldn't load module summaries". Strapi answered 200, but the web client's module schema capped each resource list at 100 entries, while the contract (`LmsModuleSafe.onlineTests`) bounds none, and the journey fixture deliberately creates more than 100 tests in one module. The cap was removed (the module list itself stays paginated) and a unit test covers 150 tests in one module. The backend populates every related row of a module; that is unbounded and is noted for v2.
2. **Most first-load JavaScript is the shared shell.** Every route delivers about 250 KB, varying by at most 15 KB. Route-level splitting is already effective; any future reduction has to come from the shared shell.

## Re-running

```bash
LMS_E2E_PERFORMANCE=1 LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 pnpm --dir apps/lms exec playwright test e2e/performance.spec.ts --project desktop
```

Stop every dev server, background test run and build first, and repeat a run that looks noisy. Each run writes its medians and samples to `apps/lms/.tmp/performance/baseline-desktop.json` (git-ignored).
