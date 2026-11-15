# Phase 8 Exit Evidence

Phase 8 (Enrolment, exam links and admin authoring) of the `lms` workstream. Validation is targeted (`SingleAgentPrompt.md`, "Validation scope"; D-21 as amended). **This is a targeted pass, not a full gate.** Phase start: `734a6ad3` (planning commit). Final code commit checked: see "Phase union".

## Success criteria

| # | Criterion (ROADMAP Phase 8) | Evidence | Status |
|---|---|---|---|
| 1 | A visitor who is not signed in submits an enrolment on the public enrolment page, choosing from the public campuses and classes. | 08-02: `e2e/enrol.spec.ts` 10/10 per theme (EdBright and BProton, 1440 and 375) on the loopback fixture; enrolment feature unit 8/8; related unit 223/223. 08-03 and 08-07: public campus and class reads and the create route in the LMS matrix and `lms-endpoints-approval`. | True (automated). |
| 2 | An administrator approves a pending enrolment, and the person becomes an IdamBox User who reaches Keycloak through ADR 0002 and holds the Student birthright. | 08-07: the approval panel (pending lead only, axe 0), `lms-endpoints-approval` integration in the phase union below: one linked IdamBox User with exact initial identity values and no explicit roles (the Student birthright is implicit), the ADR 0002 provisioning seam (stubbed) rolling back on failure, audit rollback, and admission refusals. | **Server path true (automated). The live journey (P8-06) is NOT verified**: see "Live approval journey". |
| 3 | The holder of an exam link sits one test through `exam/[token]` with a Strapi-issued, single-test, short-lived exam-attempt token, and that token opens no other test and no signed-in page. | 08-04/08-05: token unit, `lms-exam-links` and `lms-exam-redemption` integration on SQLite and PostgreSQL (678/678 at 08-05), second test unreachable, uniform 404 for every unusable token, no bearer and no session. 08-06: `e2e/exam-link.spec.ts` 88/88 per theme on fixtures and 2/2 per theme against real Strapi with a backend-issued link. 08-10: admin assign, send, resend and revoke live. | True (automated, plus the live admin half). |
| 4 | With LMS enabled, Strapi admin offers online-test authoring, DOCX import, OMR import, test assignments and the `math-markdown` custom field, with their LLM calls through the CSRM provider layer and settings from config; with LMS disabled, none is registered. | 08-07 (`math-markdown`, panel, menu links by action), 08-08 (authoring, DOCX), 08-09 (OMR), 08-10 (assignments), each with an LMS-off 404 test and a live browser check. DOCX enrichment calls the shared compatible client under `LMS_AI_DOCX_*`. OMR settings `LMS_AI_OMR_*` go through the same parser; recognition is unavailable on every setting because the shared client is text-only, and manual entry works (08-09 decision 1). | True, with the OMR note. |

## Live approval journey

**Not verified in this session.** P8-06 needs Keycloak flags turned on in the git-ignored `apps/backend/.env` (and the LMS app's local env) against the `iam` compose stack, then put back. This session runs under a secret-file guard that refuses to read or edit any `.env` file, and the Keycloak client secrets and the disposable PostgreSQL gate credentials live only in those files. Working around the guard was not attempted.

What the operator needs to run (about 15 minutes):
1. With the `iam` compose stack up, set `IDAMBOX_KEYCLOAK_PROVISIONING=true` and `IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION=true` in `apps/backend/.env`, and the LMS OIDC flag in `apps/lms/.env.local`.
2. Submit an enrolment on `/enrol`, approve it in Strapi admin (Content Manager, LMS enrolment, approval panel), complete the password setup, sign in to `apps/lms` and reach the Student pages.
3. Optionally, assign an online test in LMS test assignments, send the link with a capturing mail provider, sit it, and confirm a second test is unreachable.
4. Put the flags back to `false` (or unset).

## Phase union

**Change set** (`git diff --name-only 734a6ad3..HEAD`): 94 files in `apps/backend/src`, 43 in `apps/backend/tests`, 25 in `apps/lms/src` and 3 in `apps/lms/e2e`; `docs/references/specification.json` and `served-operations.json`; the generated CSRM client type (`apps/csrm/src/lib/api/generated/schema.d.ts`, contract regeneration in 08-05); both apps' Playwright configs; the Phase 4 contract checker; the three `lms-` contract-gap records; and `pnpm-lock.yaml`. `docker/` and `docs/iam-self-service-early-research/` came from other workstreams' merges.

**Backend union, once at `094a4774`** (the final product code; `e007ca3e` after it changes one test file only) (build steps kept, `--test-concurrency=1`). This was every backend test file Phase 8 added or changed, plus the CSRM `authorization-matrix` and `lms-endpoints-approval` integration files: 39 files. The result was 2324 tests: **2317 pass, 1 fail, 6 skipped**, in 15 min 8 s.
- **The failure** was `lms-endpoints-contract` "mounted LMS routes equal the ledger". Its expected route tables predated the 08-05 exam operations and the 08-08/08-09/08-10 admin routes, and the file was in neither the 08-05 nor the 08-08 selection. Its `/admin` alias probe also failed whenever an admin build existed, because Strapi then serves its admin shell for unknown `/admin/*` GETs. That was proven by re-running with the git-ignored `dist/build` moved aside: 83/83. Fixed in `e007ca3e` (expected tables taken from the approved records and the contract checker; the probe accepts only the HTML admin shell). The whole file was re-run with the admin build present: **84/84**.
- **The six skips are all PostgreSQL cases** (approval ×3, exam link lifecycle, public exam redemption, UAT Tutor journey): "Disposable PostgreSQL gate is not configured". Their credentials live in the protected docker env file. A skip is not a pass, so **these are not run** in this session. 08-05 ran exam links and redemption on PostgreSQL, 678/678, with no change to those paths since apart from admin route registration.

Earlier per-plan selections whose files did not change after they passed were not repeated: LMS web unit and E2E (08-02, 08-06; `apps/lms` untouched since), and both `api:check`s (08-05; contract unchanged since).

## CSRM Phase 8 performance re-run

`pnpm --dir apps/csrm exec playwright test e2e/performance.spec.ts` at `e007ca3e`, 2026-11-16 00:26–00:29. The machine was quiet: no dev server, test run or build in progress (checked ports 1337/3000/3001 and processes first). Result: **12 passed (3.1 min), no budget breach.** It ran once, because nothing looked noisy. Medians of five samples, from `apps/csrm/.tmp/performance/baseline-desktop.json` (git-ignored):

| Route | Actor | Delivered JS / budget (bytes) | TTFB (ms, budget 500) | LCP (ms, budget 2,500) |
|---|---|---|---|---|
| `/app` | Requestor | 232,651 / 300,000 | 20.8 | 460 |
| `/app/requests` | Requestor | 265,222 / 300,000 | 17.8 | 172 |
| `/app/requests/{documentId}` | Requestor | 292,497 / 300,000 | 15.4 | 468 |
| `/app/questionnaires/{documentId}` | Requestor | 367,304 / 500,000 | 15.8 | 452 |
| `/app/notifications` | Requestor | 243,216 / 300,000 | 16.2 | 140 |
| `/app` | Security Analyst | 232,651 / 300,000 | 18.3 | 468 |
| `/app/review/assessments/{documentId}` | Security Analyst | 438,164 / 460,000 | 19.5 | 476 |
| `/app/risks` | Security Analyst | 273,925 / 300,000 | 21.3 | 180 |
| `/app/risks/{documentId}` | Security Analyst | 265,943 / 300,000 | 15.9 | 444 |
| `/app/reports/risk-exposure` | Security Analyst | 259,782 / 300,000 | 18.3 | 468 |
| `/app/admin/controls` | Security Analyst | 254,673 / 300,000 | 16.2 | 464 |

Phase 8's shared-backend request-path additions are three anchored path tests per request: the 08-05 exam paths in `idambox-app-enabled`, the 08-08 authoring boundary, and the 08-09/08-10 admin path boundary. Every TTFB median stays under 22 ms, under 5% of its budget. Delivered JavaScript is a CSRM build property that Phase 8 did not change; the closest to its budget is `/app/requests/{documentId}` at 97.5%, and CSRM owns that watch item.

## Not run in full

Full backend suite, full CSRM E2E, full LMS E2E (by design; Phase 9 closes the milestone with them). Also not run in this session: the PostgreSQL cases of the 08-09/08-10 files and of `lms-exam-links` (gate credentials are in the protected docker env file); `api:check` for both apps (the contract last changed in 08-05, which ran both clean); LMS web unit and E2E (no `apps/lms` change since 08-06 passed).
