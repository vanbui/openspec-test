---
phase: 21-management-dashboards-and-metrics
plan: 15
subsystem: analyst-dashboard
status: complete
tags: [analyst-home, dashboard-summary, failed-ai-runs, queue-ageing, reviews-due, confirmed-acceptances, governing-date, follow-up-amendment, wa-05, wa-07, contract-delta, before-images, pinned-specs, gate-amendment, route-budget, sc4, dash-04, dash-05, tdd]
requires:
  - "21-06: createAiAssistanceRepository(strapi).failedRunCount({ today }); createCycleTimesRepository(strapi).queueAgeing({ today, viewerId, scope }) → QueueAgeingFigures"
  - "21-08: QueueAgeing (queue-ageing.tsx, the client island) and queueAgeingViews; AgeingTable"
  - "21-09: the policy's analystInsightRunRead on the granted state"
  - "21-12: the register's decisionReview=confirmed (applyConfirmedAcceptancePredicate), RISK_REGISTER_DECISION_REVIEWS, createStrapiRiskRegisterRepository(strapi).count(filters, today)"
  - "21-14: aiRunsHref, REPORT_DEFAULT_PERIODS['ai-assistance']"
  - "Phase 20 (G-16): TREATMENT_GOVERNING_DATE_SQL in treatment-due-state.ts"
provides:
  - "GET /api/v1/dashboard/summary: failedAiRuns { count, windowStart } (only with the run read; null when its read fails), queueAgeing (21-06's figure whole, null when its read fails), reviewsDue { overdue, dueSoon, notConfirmed, reviewerMissing } (null when its read fails)"
  - "riskExposure.releasedAccepted: confirmed acceptances only, five register counts (follow-up amendment item 1, the dashboard half)"
  - "DashboardRiskRow.governingDate (optional, always served) and the High and Critical order by it (item 2)"
  - "specification: DashboardFailedAiRuns, DashboardQueueAgeing, DashboardReviewsDue; DashboardSummary, DashboardRiskExposure, DashboardHighCriticalRisks, DashboardRiskRow and the summary operation's description modified under five before-images"
  - "web: the Review queue's `Failed in the last 7 days` row, the `Queue ageing` unit (QueueAgeing with Show), the `Reviews due` unit, the confirmed accepted links, `Resolve by {date}` / `No resolve date` on the High and Critical rows; LinkRowItem"
affects: ["21-16", "21-17", "21-18"]
tech-stack:
  added: []
  patterns:
    - "A Home figure that opens a register list is the register's own count with the link's filters (createStrapiRiskRegisterRepository(strapi).count), never a parallel query"
    - "Each new summary part is its own promise ending .catch(() => null), outside the Promise.all of the existing figures, so it fails alone"
    - "An optional published field the web may not receive maps to no phrase at all, never to a phrase derived from another field"
key-files:
  created: []
  modified:
    - apps/backend/src/api/csrm-analyst-insight/services/dashboard-summary.ts
    - apps/backend/src/api/csrm-analyst-insight/controllers/dashboard.ts
    - docs/references/specification.json
    - apps/csrm/src/lib/api/generated/schema.d.ts
    - apps/backend/tests/contract-catalogue.integration.test.ts
    - apps/backend/tests/fixtures/phase21-contract-before.json
    - apps/backend/tests/analyst-dashboard.integration.test.ts
    - apps/csrm/src/features/analyst-dashboard/analyst-dashboard-schema.ts
    - apps/csrm/src/features/analyst-dashboard/analyst-dashboard-presentation.ts
    - apps/csrm/src/features/analyst-dashboard/analyst-dashboard.tsx
    - apps/csrm/src/features/analyst-dashboard/analyst-dashboard-service.ts
    - apps/csrm/src/features/analyst-dashboard/analyst-dashboard-service.test.ts
    - apps/csrm/src/features/analyst-dashboard/analyst-dashboard-presentation.test.ts
    - apps/csrm/src/features/analyst-dashboard/analyst-dashboard.test.tsx
    - apps/csrm/src/features/reports/queue-ageing.tsx
    - apps/csrm/e2e/analyst-insights.spec.ts
    - apps/csrm/e2e/request-pick-up.spec.ts
    - apps/csrm/e2e/design-system-conformance.spec.ts
    - .planning/workstreams/csrm/phases/21-management-dashboards-and-metrics/21-gate-static.sh
decisions:
  - "21-15: decisions 1 to 11 confirmed by the pilot (P21-E9); decisions 12 to 15 and deviations 6 to 9 confirmed by the pilot (P21-E10)."
  - "21-15: Home's Accepted figure counts the register's decisionReview=confirmed list (an acceptance that stands: never reviewed, or reviewed with any outcome but not-confirmed), so an acceptance whose review is due but not yet held still counts; the link opens the Accepted risks view's filters treatmentAction=Accept&decisionReview=confirmed (executor decision 12, confirmed by the pilot, P21-E10)."
  - "21-15: releasedAccepted.total is the sum of the five rating counts, which partition the confirmed list (executor decision 13, confirmed by the pilot, P21-E10)."
  - "21-15: a High and Critical row served without governingDate states no date at all, never the target date as a resolve date and never `No resolve date` (executor decision 14, confirmed by the pilot, P21-E10)."
  - "21-15: the published wording of items 1 and 2 (the summary operation's description, DashboardRiskExposure, DashboardHighCriticalRisks) is pinned positively in Phase 7's dashboard contract test (executor decision 15, confirmed by the pilot, P21-E10)."
metrics:
  duration: 230min
  completed: 2026-12-05
  tasks: 4
  files: 19
estimate:
  tokens: 170000
  tasks: 4
actuals:
  tokens: 31600
  tasks: 4
  commits: 16
---

# Phase 21 Plan 15: The Analyst Home's Failed AI Runs, Queue Ageing and Reviews Due, with Confirmed Acceptances and the Governing Date Summary

The analyst dashboard summary now serves failed AI runs of today and the six days before (21-06's `failedRunCount`, equal to the AI assistance report's count), computed only when the policy's granted state carries `analystInsightRunRead` and absent otherwise; queue ageing, 21-06's `queueAgeing` whole for the team and for the viewer by the numeric IdamBox User id; and reviews due, the Risk Register's own count of released open acceptances in each decision review state. Each new part is its own promise ending `.catch(() => null)`, so a failed read serves `null` while every other figure is served. The follow-up amendment's dashboard items are built: `riskExposure.releasedAccepted` counts confirmed acceptances only (five register counts with `decisionReview=confirmed`, the `treatmentAction=Accept` interim removed), and each High and Critical row serves `governingDate` (`TREATMENT_GOVERNING_DATE_SQL`) and sorts by it. Home shows `Failed in the last 7 days` {n} after `Generation in progress`, `Queue ageing` after `Review queue` (the Cycle times island with `Show`, `Open cycle times`), `Reviews due` after `Treatments due`, accepted links to the confirmed list, and `Resolve by {date}` or `No resolve date` on each High and Critical row. `/app` measures 239,214 of 300,000.

## The base

Read by form 5 (21) from `21-PLAN-CHECK.md` "### The base" in every verify (`PHASE_21_BASE=4d34e541`; never copied from a summary). Every verify's base read and first-parent segment walk passed: no merge since the base. Form 17 read `PHASE_21_GATE` from its single line (`028aa800` after P21-E8).

## What was built

### P21-E8 (before Task 1): the Review queue's twelfth row against the pinned specs
- `69cea07c` (the row's spec RED): `request-pick-up.spec.ts` and `design-system-conformance.spec.ts` assert 12 Review queue links (`eleven` → `twelve`; the comment names 21-UI-SPEC §8); `analyst-insights.spec.ts` the same. Nothing else in either pinned file changed.
- `028aa800`: the gate's third amendment. Request-pick-up's and design-system-conformance's pins (in `pinned-specs` and `lms-fixed-inputs`) are the SHA-256 of each file's whole changed-line diff against the base: `108c2ccaf67482b93e4275682b0c55dfa38490a08921dc03be2ccabcc6e64111` and `b14d9e147c2d8c715ede484275fea9cd389ec69e0a77f6333bbf4f5975f4f3f6`, the worker's proposed values, reproduced from the committed files. Proven both ways on a clone (`exec15/gate-proof.log`): the amended tree passes both groups; one more changed line in either spec, a changed `risk-owner-journey`, and the P21-E7 tree each fail as they should.
- `f76d083e`: `PHASE_21_GATE=028aa80001ce29a34fc57546adbb46c31584deda`, still the only matching line.

### Task 1 (tracer): Failed in the last 7 days
- `summaryViewer` returns `{ id, humanAnalyst, runRead }` (`runRead` is `csrmAuthorization.analystInsightRunRead === true`); `computeDashboardSummary`'s viewer is `UnreadNotesViewer & { runRead }` and `assertViewer` checks the boolean; the queue counts read a narrowed `{ id, humanAnalyst }`.
- `failedAiRuns` is read only with `runRead` (`readFailedAiRuns`: `failedRunCount({ today })` and `failedWindowStart(today)`), on its own promise; without the run read the key is absent.
- Spec `DashboardFailedAiRuns` (closed), `DashboardSummary.failedAiRuns` published and not required; `PHASE21_DASHBOARD_IMAGES` images `DashboardSummary`.
- Home: the Review queue's `Failed in the last 7 days` row after `Generation in progress`, named `Failed in the last 7 days: {n} AI {run|runs}`, linking to `aiRunsHref({}, REPORT_DEFAULT_PERIODS['ai-assistance'])` (21-14's tile's builder); zero renders; absent figure, no row; `null`, the unit's compact error for that row.

### Task 2: Queue ageing
- `queueAgeing` is `createCycleTimesRepository(strapi).queueAgeing({ today, viewerId: viewer.id, scope: {} })` whole, on its own promise. Spec `DashboardQueueAgeing` (`recordedFrom`, `predatingOpen`, `team`, `yours`, the tables 21-08's `AgeingTable`), required and nullable.
- Home: `Queue ageing` (Timer) after `Review queue`, §8's description, the history line through `formatHistoryLine`, `QueueAgeing` with `Show` (`Team`, `Yours`), footer `Open cycle times`; the island's own cleared state `No open requests`.

### Task 3: Reviews due
- `readReviewsDue`: four `createStrapiRiskRegisterRepository(strapi).count({ stage: "released", state: "open", treatmentAction: "Accept", decisionReview }, today)` over `RISK_REGISTER_DECISION_REVIEWS`; no list read. Spec `DashboardReviewsDue` (closed), required and nullable.
- Home: `Reviews due` (CalendarClock) after `Treatments due`, rows `Overdue`, `Due soon`, `Not confirmed`, `Reviewer needed`, each a link to `/app/risks?stage=released&state=open&treatmentAction=Accept&decisionReview={state}` named `{state}: {n} {review|reviews}`; cleared `No reviews due` · `Accepted risks appear here as their review date nears.`; the list named by the widget heading (`266fa67d`).
- `analyst-insights.spec.ts`'s `dashboardWidgets` reads `Queue ageing` after `Review queue` and `Reviews due` after `Treatments due`.

### Task 4: confirmed acceptances and the governing date (the follow-up amendment's items 1 and 2; ruling 17)
- **Item 1, the dashboard half.** `readConfirmedAcceptances`: five register counts with `{ stage: "released", state: "open", treatmentAction: "Accept", decisionReview: "confirmed", residualRating }` (`Critical`, `High`, `Moderate`, `Low`, `none` into `notRated`), the total their sum. The `.where("r.treatment_action", "Accept")` interim and its WA-05 comment are gone. Each `{n} accepted` link opens `…&treatmentAction=Accept&decisionReview=confirmed`, the Accepted risks view's own filters.
- **Item 2.** The High and Critical read selects `TREATMENT_GOVERNING_DATE_SQL AS governing_date` (`connection.raw` with a bound alias) and orders by it after Critical first (`CASE WHEN … IS NULL THEN 1 ELSE 0 END`, then ascending), then Risk number and documentId. No `COALESCE` is written outside `treatment-due-state.ts`. `DashboardRiskRow.governingDate` (`["string","null"]`, date) is published as optional and always served; `targetDate` stays served and is no longer read by the web.
- **Web.** The parser takes `governingDate` as optional and nullable; `highCriticalRiskRows` builds `resolveDate`: `Resolve by {date}` (`<time>`) or `No resolve date`, and no phrase when the field is absent; `ResolveDateLine` replaces `TargetDateLine`. The `Target date` / `No target date` interim and its WA-07 comment are gone.
- **Tests.** Strapi: the exposure and withdrawal tests read the accepted lists with `decisionReview=confirmed`; the WA-05 interim test is replaced by item 1's (an acceptance not confirmed is left out, a confirmed one and one whose review is due but not held count, each equal to the confirmed list, and the not-confirmed one is still on the `treatmentAction=Accept` list); the truncation test's E2 gains a resolve date 9 days ago before its target date in 20 days and leads the High rows; every row carries `governingDate`. Web: the accepted hrefs, the rows' `Resolve by` and `No resolve date` (a governing date before the target date read), no `Target date` on the widget, the absent-field row, and the parser's optional, nullable and refused forms.

## Contract delta and before-images (form 7 (21); F-B4)

- `PHASE21_CONTRACT_DELTA.schemas` gains `DashboardFailedAiRuns` (Task 1), `DashboardQueueAgeing` (Task 2), `DashboardReviewsDue` (Task 3). Task 4 adds no key. No path, parameter, response, Function or grant.
- **Before-image decisions** (`PHASE21_DASHBOARD_IMAGES`, each copied by script from the base): Task 1 `/components/schemas/DashboardSummary` (after `DashboardSummaryResponse`; Tasks 2 and 3 modify it again and add no image); Task 4 `/paths/~1v1~1dashboard~1summary/get/description` (after `summary`; decision 11, confirmed), `/components/schemas/DashboardRiskExposure` (after `DashboardReviewQueueMine`), `/components/schemas/DashboardHighCriticalRisks` (after `DashboardRiskExposure`) and `/components/schemas/DashboardRiskRow` (after `DashboardHighCriticalRisks`). Five images in all; the removal test proves the 21 strip restores each.
- **Pins that moved:** Phase 7's dashboard contract test (the closed components' keys, `optionalKeys` `{ DashboardSummary: ["failedAiRuns"], DashboardRiskRow: ["governingDate"] }`, `DashboardRiskRow.properties`, the new components' properties); positive pins on items 1 and 2's published wording (decision 15).
- BX-13 was already rewired by 21-07 Task 1 and is asserted, not redone. `USER_BEARER_OPERATION_COUNT` 129 and both digests unchanged; the 19.1, 17, 17.1, 17.2, 18 and 20 delta blocks and their fixtures unchanged since the base (each verify's check). No route changed, so lms's counts and the served inventory did not move.

## Verification

`$S` is the worker's scratchpad `worker21/exec15`. Each verify was extracted byte for byte from the plan's `<automated>` blocks into `$S/21-15-T<k>-verify.sh` (`bash -n` clean; re-extracted and compared with `cmp` this session) and run detached on the committed tree; a verify passes only on its log's last line `EXIT=0`. The listener probe printed nothing in any run.

| Run | Log | EXIT | Counts | Duration |
|---|---|---|---|---|
| Task 1 RED (Strapi) | `T1-red-strapi.log` | 1 | 108/96/12/0 | ~6 min |
| **Task 1 verify** (`96d7b0a2`) | `21-15-T1.log` | **0** | vitest 5 files, 930; targeted 108/108/0/0; guards 86 files 2,022/2,010/0/12; performance 24 passed | ~15 min |
| Task 2 RED (Strapi) | `T2-red-strapi.log` | 1 | 109/96/13/0 | ~6 min |
| **Task 2 verify** (`bc8ca546`) | `21-15-T2.log` | **0** | vitest 938; targeted 109/109/0/0; guards 2,023/2,011/0/12; performance 24 passed | ~14 min |
| Task 3 RED (Strapi) | `T3-red-strapi.log` | 1 | 110/96/14/0 | ~6 min |
| Task 3 verify as extracted (`37f20b3d`) | `21-15-T3.log` | **1** | vitest 944; lint; targeted 110/110/0/0; guards 2,024/2,012/0/12; analyst-insights.spec alone 17 passed, 1 failed (`:1038`, the D-24 stop P21-E9 ruled on) | ~15 min |
| E-1 after Task 3 | `T3-e1-after.log` | 0 | performance 24 passed | ~3 min |
| **Task 3 verify, P21-E9 form** (`969a769a`, covers `266fa67d`) | `21-15-T3-p21e9.log` | **0** | vitest 944; lint; targeted 110/110/0/0; guards 2,024/2,012/0/12; `SPEC expected=17 unexpected=0 flaky=0 skipped=0` (1.3 min); performance 24 passed | ~18 min |
| Task 4 RED (web) | (console) | 1 | 21 failed | seconds |
| Task 4 RED (Strapi), attempt 1 | `T4-red-strapi-attempt1.log` | 3 | tsc: the RED commit's leftover lines (deviation 7) | ~1 min |
| Task 4 RED (Strapi) (`955a7167`) | `T4-red-strapi.log` | 1 | 110/96/14/0 (every summary read: the rows' keys; the confirmed lists; the order) | ~6 min |
| Task 4 GREEN pre-commit (web) | `T4-web-precommit.log` | 0 | vitest 5 files, 946; web suite 372 files, 10,451; api:check, typecheck, style, lint | ~6 min |
| Task 4 GREEN pre-commit (Strapi) | `T4-precommit-strapi.log` | 1 | targeted 110/110/0/0; guards 2,024/2,011/1/12: `lms-transport-contract.unit` compares the working spec with `HEAD:`'s, so it fails until the spec is committed (as in Tasks 1 to 3) | ~19 min |
| Task 4 form 17 pre-commit | (console) | 0 | `FORM17_OK` | seconds |
| **Task 4 verify** (`81eb5110`) | `21-15-T4.log` | **0** | api:check; vitest 5 files, 946; web suite 372 files, 10,451; typecheck, style, lint; targeted 110/110/0/0; guards 86 files 2,024/2,012/0/12; the summary, presentation and spec checks; form 17 `lms-fixed-inputs` and `e2e-helpers`; full run `E2E expected=375 unexpected=0 flaky=0 skipped=40 allowed=0 listed=0` (52.9 min, empty allow-list); form 14 with no `HEADROOM_FAIL`; the closed delta blocks; clean tree | ~66 min |

The Task 3 verify in the P21-E9 form is the extracted script with one change: its isolated run takes `--grep-invert "a Security Analyst goes from the dashboard to an alert to its source record, and from a tile to its equal list"` (`exec15/21-15-T3-verify-p21e9.sh`; word diff in `21-15-T3-verify-p21e9.diff`). Task 4's full run proves that test in order.

**The guards moved (form 6b).** The computed list is 86 files throughout. Its tests went 2,021 (21-14) → 2,022 (Task 1) → 2,023 (Task 2) → 2,024 (Task 3), one new test per task; Task 4 adds assertions to existing tests, not tests (2,024 in its verify). `active-risk-readers.unit` holds without an exemption (the new `csrm_risks` reads are the register's own count). No guard source changed.

**Targeted Strapi substitution** (phase-executor-rules "Validation scope"): `analyst-dashboard.integration`, `analyst-insight-authorization.unit`, `analyst-insight-routes.unit`, `active-risk-readers.unit`, `contract-catalogue.integration` (the plan's list; the change set is the summary service, its controller, the contract and its fixture), with `grading:build` and the tests' `tsc` first, then form 6b's guards.

## Route bytes (forms 14 and 15; E-1; F-B23)

`/app` is the same for the Requestor and the Security Analyst at every point.

| Point | `/app` | `/app/reports/risk-exposure` | `/app/risks` |
|---|---|---|---|
| Before Task 1 GREEN (21-13 T3 verify at `02617a8e`, the bundle-identical tree) | 234,703 | — | 286,009 |
| After Task 1 (T1 verify) | 234,702 (−1) | 275,387 | 286,008 |
| After Task 2 (T2 verify) | 239,213 (+4,511, the QueueAgeing island) | 275,370 | 285,984 |
| After Task 3 (`T3-e1-after.log`) | 239,217 (+4) | 275,376 | 285,988 |
| After `266fa67d` (P21-E9 T3 verify) = before Task 4 GREEN | 239,214 (−3) | 275,367 | 285,985 |
| After Task 4 (T4 verify) | 239,214 (0) | 275,375 | 285,985 |

Every form 14 route after Task 4:

| Route | Bytes | Limit |
|---|---|---|
| `/app` (Requestor) | 239,214 | 300,000 |
| `/app` (Security Analyst) | 239,214 | 300,000 |
| `/app/requests` (Requestor) | 280,695 | 300,000 |
| `/app/requests/{documentId}` (Requestor) | 283,383 | 300,000 |
| `/app/review/assessments/{documentId}` (Security Analyst) | 414,051 | 460,000 |
| `/app/review/assessments/{documentId}/risks` (Security Analyst) | 300,296 | 460,000 |
| `/app/risks` (Security Analyst) | 285,985 | 300,000 |
| `/app/risks/{documentId}` (Security Analyst) | 274,179 | 295,000 |
| `/app/reports/risk-exposure` (Security Analyst) | 275,375 | 300,000 |
| `/app/assessments/{documentId}` (Requestor) | 284,892 | 300,000 |
| `/app/my-risks` (Secondary Requestor) | 279,394 | 300,000 |
| `/app/my-risks/{documentId}` (Secondary Requestor) | 286,193 | 300,000 |
| `/app/risks?display=heat-map` (Security Analyst) | 285,985 | 300,000 |
| `/app/reports/cycle-times` (Security Analyst) | 275,375 | 300,000 |
| `/app/reports/{reportKey}/records` (Security Analyst) | 269,031 | 300,000 |
| `/app/reports/risk-trend` (Security Analyst) | 275,375 | 300,000 |
| `/app/reports/ai-assistance` (Security Analyst) | 275,375 | 300,000 |

No route was over its limit, there was no `HEADROOM_FAIL`, and no budget, override or shared first-load module of form 15 changed.

## Deviations from Plan

All deviations up to the stop are confirmed by the pilot (P21-E9); deviations 6 to 9 are confirmed by the pilot (P21-E10).

1. **[P21-E8] Widened file list** (confirmed by the pilot, P21-E9). `apps/csrm/e2e/request-pick-up.spec.ts` and `apps/csrm/e2e/design-system-conformance.spec.ts` (the Review queue count 11 → 12, in `69cea07c`), `analyst-dashboard-service.ts` (the `failedAiRuns`, `queueAgeing` and `reviewsDue` units), and the gate's third amendment (`028aa800`, `f76d083e`).
2. **[Rule 2, accessibility] `queue-ageing.tsx`'s `role="list"`** (confirmed by the pilot, P21-E9). The below-`@xl` `AgeingCards` `<ul>` states its role, as the Home's list-role rule requires (WebKit drops list semantics from an unmarked list); the Home list-role test includes it (`bc8ca546`).
3. **[Rule 3, 20-22 precedent] E-1's before figures from the bundle-identical tree** (confirmed by the pilot, P21-E9). Next's build type-checks the RED tests, so the webServer fails at a RED commit (`T1-e1-before.log`, `T1-e1-before-2.log`, EXIT=4). Each before figure is the previous verify's: Task 1 from 21-13 T3 at `02617a8e`; Task 2 from Task 1's verify; Task 3 from Task 2's; Task 4 from the P21-E9 Task 3 verify at `969a769a` (Task 4's RED commits change only tests, so that tree's bundle is the RED tree's).
4. **[Rule 2, unapproved copy] `266fa67d`** (confirmed by the pilot, P21-E9). The Reviews due list is named by its widget heading (`aria-labelledby`), not by `Reviews due by review state`, which no UI-SPEC holds.
5. **Existing Home tests updated inside the plan's files** (confirmed by the pilot, P21-E9): the Review queue has 12 links, the team group 5 items, the skeleton 10 widgets; the `dashboardWidgets` order moved.
6. **[P21-E9] Task 3's verify reran in the ruled form.** (confirmed by the pilot, P21-E10) Its isolated `analyst-insights.spec.ts` run excludes test `:1038` by `--grep-invert` on its title; every other line of the extracted script is unchanged; EXIT=0 (`21-15-T3-p21e9.log`). The test is proven in order by Task 4's full run. The spec's order dependence is fixed in the verifier's gap closure, per P21-E9.
7. **[Process] Task 4's RED commit left five lines of the replaced WA-05 test** after its successor, so the tests did not compile (the first Strapi RED ended at `tsc`, EXIT=3, `T4-red-strapi-attempt1.log`). `955a7167` removes them (test-only); the RED then ran as intended (110/96/14). Confirmed by the pilot (P21-E10).
8. **[Process] `api:check` before the commit compares the regenerated `schema.d.ts` with the index**, so the first web pre-commit run stopped there (`T4-web-precommit-attempt1.log`); the regenerated file was staged (it is part of the GREEN commit) and the run repeated green. Nothing else changed. Confirmed by the pilot (P21-E10).
9. **Existing Strapi tests changed inside the plan's files (Task 4):** (confirmed by the pilot, P21-E10) the WA-05 interim test (an acceptance not confirmed counts) is replaced by item 1's, as the amendment's rule removes the interim; the truncation test's E2 gains a resolve date so the order is proven by the governing date.

## Executor decisions

Decisions 1 to 11 are **confirmed by the pilot (P21-E9)**:

1. The refusal test also covers the risk owner identity.
2. The Failed row links to `aiRunsHref({}, REPORT_DEFAULT_PERIODS['ai-assistance'])` (`/app/reports/ai-assistance/records?period=6`), 21-14's tile's builder.
3. The Failed row's compact-error noun is `failed AI runs`; unavailable, it shows as an error item in the team group.
4. `emptyAnalystDashboard` leaves out `failedAiRuns`, so the guarded empty Home has no AI row.
5. The Phase 7 contract pin reads an `optionalKeys` map (`DashboardSummary.failedAiRuns`, and from Task 4 `DashboardRiskRow.governingDate`).
6. The queue counts receive a narrowed `queueViewer` (`{ id, humanAnalyst }`); the viewer type is `UnreadNotesViewer & { runRead }`.
7. Queue ageing: the history line from `formatHistoryLine` (null before the history starts); the footer `Open cycle times` always drawn; the island draws its own cleared state, so the widget sets no `isEmpty`.
8. Reviews due: no footer link (§8 names none); zero rows render; cleared only when all four counts are zero; the rows reuse the Review queue's markup through `LinkRowItem`.
9. Reviews due's failure test makes only the four review-state counts reject, delegating `decisionReview=confirmed` to the real register, so it holds with Task 4's Accepted counts.
10. `DashboardSummary`'s description names queueAgeing and reviewsDue; it stays one before-image.
11. Task 4 images the summary operation's description as well as the three schemas (five images in all).

New in Task 4, each an executor decision, **confirmed by the pilot (P21-E10)**:

12. The Accepted figure counts the register's `decisionReview=confirmed` list (an acceptance that stands: never reviewed, or reviewed with any outcome but `not-confirmed`), so an acceptance whose review is due or overdue but not yet held still counts; the link carries the Accepted risks view's filters, `treatmentAction=Accept&decisionReview=confirmed`.
13. `releasedAccepted.total` is the sum of the five rating counts, which partition the confirmed list, not a sixth count.
14. A High and Critical row served without `governingDate` (an earlier server) states no date at all, never the target date as a resolve date and never `No resolve date`.
15. Items 1 and 2's published wording (the summary operation's description, `DashboardRiskExposure`, `DashboardHighCriticalRisks`) is pinned positively in Phase 7's dashboard contract test, since the digests cannot see it (the 21 strip restores the base's).

## For later plans

- **21-16** (risk-exposure report, item 1's other half): count the Accepted figures as Home now does, `createStrapiRiskRegisterRepository(strapi).count({ stage: 'released', state: 'open', treatmentAction: 'Accept', decisionReview: 'confirmed', residualRating, ...scope }, today)` per rating (`readConfirmedAcceptances` in `dashboard-summary.ts` is the pattern), and move `report-presentation.ts`'s Accepted links to `…&treatmentAction=Accept&decisionReview=confirmed`. The review-state table keeps `Not confirmed` as its own row. Image any report schema you modify; the dashboard's are imaged here.
- **21-17** (leadership view): `QueueAgeing` on Home is the Cycle times island with `Show`; the Reviews due rows' links are `/app/risks?stage=released&state=open&treatmentAction=Accept&decisionReview={state}`.
- **21-18 / the verifier's gap closure (P21-E9):** `analyst-insights.spec.ts:1038` (cycle-times `Time in each stage`) passes only after other specs recorded stage transitions; make the spec record its own transitions and one completed round through `e2e/strapi-api.ts`, with no helper or seed change, passing alone in both projects.
- **Routes:** `/app` 239,214 (QueueAgeing island +4,511 in Task 2); `/app/risks` 285,985; the report routes 275,375.
- `PHASE_21_GATE=028aa80001ce29a34fc57546adbb46c31584deda`; the Review queue holds 12 links for the Security Analyst.

## Known Stubs

None.

## Threat Flags

None beyond the plan's register.
- **T-21-34:** `failedAiRuns` is computed only when `analystInsightRunRead` is true; the integration test asserts the key's absence without it and with it false.
- **T-21-35:** Jane, Riley, the risk owner and the service agent are refused the summary (403) with no figure leaked.
- **T-21-D1:** `failedAiRuns`, `queueAgeing` and `reviewsDue` each fail alone (`null`, every other figure equal), proven by a thrown read each; Home renders the unit's compact error alone.
- **T-21-D2:** the delta, five before-images by script, BX-13 through the 21 strip, 129, both digests and the closed fixtures checked in every verify.
- **T-21-SC:** no package added.

## Commits

| Commit | Kind | Subject |
|---|---|---|
| `69cea07c` | RED (P21-E8 spec) | test(21-15): expect the Review queue's twelfth row, Failed in the last 7 days |
| `028aa800` | gate | test(21): amend the frozen gate a third time for the Review queue's twelfth row (P21-E8) |
| `f76d083e` | docs | docs(21): move PHASE_21_GATE to the P21-E8 gate amendment 028aa800 |
| `b57e72b4` | RED | test(21-15): expect failed AI runs on the analyst Home |
| `96d7b0a2` | GREEN (tracer) | feat(21-15): show failed AI runs of the last seven days on Home |
| `077989eb` | RED | test(21-15): expect queue ageing on the analyst Home |
| `bc8ca546` | GREEN | feat(21-15): show queue ageing by stage on the analyst Home |
| `9dd17834` | RED | test(21-15): expect reviews due on the analyst Home |
| `37f20b3d` | GREEN | feat(21-15): show accepted risks and exceptions due for review on Home |
| `266fa67d` | fix | fix(21-15): name the Reviews due list by its widget heading |
| `a3e6e180` | RED | test(21-15): expect confirmed acceptances and the governing date on Home |
| `955a7167` | RED fix | test(21-15): drop the interim accepted test's leftover lines |
| `81eb5110` | GREEN | feat(21-15): count confirmed acceptances and show the governing date on Home |
| (this file) | docs | docs(21-15): complete the analyst Home additions plan |

The worker's STATE records of the two stops (`f3659d4a` and the one before it) and the pilot's rulings P21-E8 (`6567b7b4`) and P21-E9 (`969a769a`) are not this plan's commits.

## TDD Gate Compliance

Each task has a `test(21-15)` RED commit that failed for its stated reason (Strapi 12, 13, 14 and 14 failures; web failures each time), followed by its GREEN commit, whose verify then passed (Task 3's in the P21-E9 form). Task 3 has one fix commit after its GREEN; Task 4's RED has one test-only fix. No refactor commit.

## Self-Check: PASSED
