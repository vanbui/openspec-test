---
phase: 21-management-dashboards-and-metrics
plan: 09
subsystem: report-records-drill-down
status: complete
tags: [report-records, drill-down, closed-parameters, report-records-query-invalid, insight-policy, run-read, service-identity, human-only, lms-served-count, design-note-20, contract-delta, before-images, follow-up-amendment, ba-12, bt-05, typed-layer, parity, tdd]
requires:
  - "21-06: createCycleTimesRepository(strapi).stageRecords and roundMeasureRecords ({ figure, rows } from one read), EPISODE_STAGES, ROUND_MEASURES, ROUND_OUTCOME_FILTERS, StageEpisodeRecord, RoundMeasureRecord, RoundMeasureFigure, AcceptanceOutcomeFigure"
  - "21-08: REPORT_PARAMETERS, parsePeriod, parseScope, ReportQueryError, ReportNotFoundError, the reports controller's safeError/handleError; the served scope with every key, null where absent (21-08 executor decision 1); cycleTimesRecordsHref's link forms"
  - "21-03: REPORT_RECORDS_QUERY_INVALID in CONFLICT_REASONS and both workflow reason enums; PHASE21_CONTRACT_DELTA, phase21DeltaMissing, withoutPhase21Specification, withoutPhase21Catalogue, phase21-contract-before.json"
  - "12-10: CSRM_AI_RUN_OPERATIONS.getRun (function.ai_runs.read_api)"
provides:
  - "CSRM_ANALYST_INSIGHT_OPERATIONS.listReportRecords = GET:/api/v1/reports/{reportKey}/records, served from the new csrm-analyst-insight/routes/report-records.ts (idambox-keycloak), handler reports.records"
  - "report-query.ts: RECORDS_REPORT_KEYS (cycle-times), REPORT_RECORDS_PAGE_SIZES (5, 10, 25, 50), REPORT_RECORDS_DEFAULT_PAGE_SIZE 25, REPORT_RECORDS_MAX_PAGE 1,000,000, ReportRecordsQueryError (400, reason REPORT_RECORDS_QUERY_INVALID), ReportRecordsRequest, RecordsReportKey, parseReportRecordsRequest"
  - "services/report-records.ts: readReportRecords(strapi, request, today) -> { kind, figure, rows, pagination, scope }"
  - "csrm-authorization.ts: analystInsightRequiredReads(operation, reportKey) (exported); csrmAuthorization.analystInsightRunRead on every insight grant; the records operation in SERVICE_IDENTITY_REFUSED_OPERATIONS, refused in the insights' words"
  - "catalogue (both copies): function.reports.records_api (Report Records API) and .api.01 (List Report Records), role.security_analyst only; design note 20"
  - "specification: /v1/reports/{reportKey}/records (analyst-insights/list-report-records), ReportRecordsResponse, StageEpisodeRecords, RoundMeasureRecords, StageEpisodeRecord, RoundMeasureRecord, ReportRecordsPagination, ReportRecordsScope"
  - "follow-up amendment items 5 (BA-12) and 9 (BT-05) published, with six base images"
  - "web: report-schema.ts reportRecordsResponseSchema, reportRecordsRequestSchema, recordsReportKeys, roundMeasures, roundOutcomes, reportRecordsPageSizes, ReportRecords/StageEpisodeRecord/RoundMeasureRecord/ReportRecordsQuery types, parseReportRecordsPayload; report-service.ts getReportRecords(key, query), parity label reports.getReportRecords"
  - "lms: non-SCIM served 196, settings 133"
affects: ["21-10", "21-11", "21-14", "21-15", "21-18"]
tech-stack:
  added: []
  patterns:
    - "A drill-down is one repository read returning the figure and its rows; the route pages the rows in code, so pagination.total is the figure's sample (D-26)"
    - "A route that must not move lms's counted route files lives in a route file of its own; only the served inventory line rises"
    - "The insight policy's required reads are computed per operation and route reportKey; the granted state carries facts (analystInsightRunRead) a controller reads, never a query value"
key-files:
  created:
    - apps/backend/src/api/csrm-analyst-insight/routes/report-records.ts
    - apps/backend/src/api/csrm-analyst-insight/services/report-records.ts
    - apps/backend/tests/report-records.integration.test.ts
    - apps/backend/tests/report-records-query.unit.test.ts
  modified:
    - apps/backend/src/api/csrm-analyst-insight/operations.ts
    - apps/backend/src/api/csrm-analyst-insight/controllers/reports.ts
    - apps/backend/src/api/csrm-analyst-insight/services/report-query.ts
    - apps/backend/src/policies/csrm-authorization.ts
    - docs/references/idambox-csrm-role-function-api-catalogue.json
    - apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json
    - docs/references/served-operations.json
    - docs/references/specification.json
    - apps/csrm/src/lib/api/generated/schema.d.ts
    - apps/csrm/src/features/reports/report-schema.ts
    - apps/csrm/src/features/reports/report-service.ts
    - apps/csrm/src/features/reports/report-service.test.ts
    - apps/csrm/src/features/contract-response-parity.test.ts
    - apps/backend/tests/contract-catalogue.integration.test.ts
    - apps/backend/tests/fixtures/phase21-contract-before.json
    - apps/backend/tests/fixtures/authorization-matrix.ts
    - apps/backend/tests/lms-transport-identity.unit.test.ts
    - apps/backend/tests/analyst-insight-routes.unit.test.ts
    - apps/backend/tests/analyst-insight-authorization.unit.test.ts
    - apps/backend/tests/analyst-insight-catalogue-seed.integration.test.ts
    - apps/backend/tests/authorization-policy.unit.test.ts
decisions:
  - "21-09: the records read's service-identity refusal uses the insights' existing sentence, 'CSRM analyst insights require a human Security Analyst.', so every insight refuses automation in one wording and no new sentence is published (executor decision 1, pending the pilot)."
  - "21-09: a round measure's figure is one closed object { measure, roundOutcome, unit, median, p90, sampleSize, truncated }; an acceptance outcome's list serves its count as sampleSize with unit count and no median or percentile (executor decision 2, pending the pilot)."
  - "21-09: RoundMeasureRecord serves 21-06's executed row ({ assessment, request, title, round { kind, number } | null, value, unit, at }), not the plan's openedAt/closedAt, which the repository does not read (executor decision 3, pending the pilot)."
  - "21-09: meta.scope is { asAt, period, scope { assessmentType, division, businessUnit } } as the plan names it (record 1's 'Drill-downs' names it filters); every key present, null where absent (executor decision 4, pending the pilot)."
  - "21-09: item 5's wording is the plan's; the code admits a human analyst to every request but another person's draft, which 'every value' states loosely (executor decision 5, pending the pilot)."
metrics:
  duration: 125min
  completed: 2026-12-04
  tasks: 4
  files: 25
estimate:
  tokens: 190000
  tasks: 4
actuals:
  tokens: 33100
  tasks: 4
  commits: 9
---

# Phase 21 Plan 09: The Records Behind a Report Figure, Human Analyst Only Summary

`GET /api/v1/reports/{reportKey}/records` now serves the episodes behind each cycle-times stage figure, slowest first, and the rows behind each round measure or acceptance outcome, with `pagination.total` equal to the figure the report shows, from a route file of its own (`routes/report-records.ts`, so lms's settings stay 133 and its non-SCIM served count reads 196). Its query is closed (one 400 naming `REPORT_RECORDS_QUERY_INVALID`; a key with no drill-down is 404), it is granted to the human Security Analyst alone through `function.reports.records_api` (design note 20) and refused to every automation identity by both refusal sets, and the insight policy now computes each insight's required reads per operation and report key, adding Phase 12's run read for the AI assistance report and recording `analystInsightRunRead` on every insight grant. The web reads it through `getReportRecords`, parsed closed per kind. The Phase 20 follow-up amendment's items 5 and 9 are published with their base images.

## The base

Read by form 5 (21) from `21-PLAN-CHECK.md` "### The base" in every verify (`PHASE_21_BASE=4d34e541`; never copied from a summary). Every verify's base read and first-parent segment walk passed: no merge since the base.

## What was built

### Task 1 (tracer): the records behind a stage's figures, served, granted and published
- **Operation and route.** `CSRM_ANALYST_INSIGHT_OPERATIONS.listReportRecords` (the comment now says six). `routes/report-records.ts` declares `GET /v1/reports/:reportKey/records` → `api::csrm-analyst-insight.reports.records` with `strategies: ["idambox-keycloak"]`, `global::csrm-app-enabled`, then `global::csrm-authorization` with `{ operation, requireAnalystInsightScope: true }`, the form `routes/reports.ts` uses; `routes/reports.ts` and `routes/csrm-risk.ts` are unchanged since the base (the verify's check).
- **Parser.** `parseReportRecordsRequest(reportKey, query)`: a key outside `RECORDS_REPORT_KEYS` is `ReportNotFoundError`; the query keys are the key's selectors (`stage`, `measure`, `roundOutcome`), `period` and the scope where `REPORT_PARAMETERS` takes them, `page`, `pageSize`; values exact text from their closed lists. (Task 2 completed the closure.)
- **Service.** `readReportRecords` dispatches by kind to `stageRecords` or `roundMeasureRecords`, pages `rows` in code (`total = rows.length`, the figure's sample), and projects each row to the published record (no round documentId, no stage).
- **Controller.** `records(ctx)`: `assertAnalystInsightScope` first, parse, one read with `utcToday(new Date())`, `{ data: { kind, figure, rows }, meta: { pagination, scope } }`; `handleError` maps `ReportRecordsQueryError` to 400 with `details` from `conflictDetails(error.reason)` (`safeError` gains an optional `details`).
- **Policy.** The literal joins `SERVICE_IDENTITY_REFUSED_OPERATIONS` and the matrix fixture's mirror; `serviceIdentityDenialMessage` answers any analyst insight in that set with the insights' sentence; `HUMAN_ANALYST_ONLY_OPERATIONS` grows through the insight spread (literal still 73).
- **Catalogue (both copies, `cmp` identical).** `function.reports.records_api` (`Report Records API`, the plan's description, `roleIds: ["role.security_analyst"]`, source entities `CsrmAssessmentRequest`, `CsrmAssessment`, `CsrmRisk`), `.api.01` `List Report Records` at `GET:/api/v1/reports/{reportKey}/records`, appended to `role.security_analyst`'s grants; design note 20, starting `Phase 21 `, naming the Function and the read, appended last.
- **Specification.** The path (after the report export's), its ten parameters (`reportKey`, `stage`, `measure`, `roundOutcome`, `period`, `assessmentType`, `division`, `businessUnit`, `page` 1 to 1,000,000, `pageSize` 5/10/25/50), 200 `ReportRecordsResponse`, an inline 400 naming `400 REPORT_RECORDS_QUERY_INVALID`, 403 `AnalystInsightForbidden`, 404 `ReportNotFound`; the seven components, closed and fully required, rows `maxItems` 50. Committed alone (`cd111cd5`) before any Strapi run read it (X6).
- **Inventory.** `served-operations:write` regenerated the inventory after the probe (`T1-served-write.log`, `EXIT=0`): the operation served on `idambox-keycloak`, web caller `src/features/reports/report-service.ts`; lms's non-SCIM served line 195 → 196, settings 133.
- **Web.** `reportRecordsResponseSchema` (closed, `discriminatedUnion('kind')`, the contract's own bounds), `reportRecordsRequestSchema` (exactly one of stage or measure, the outcome with `acceptance-rounds` only, page 1 to 1,000,000, the four sizes), `getReportRecords(key, query)` through `client.GET('/v1/reports/{reportKey}/records', …)`, registered as `reports.getReportRecords` (component `ReportRecordsResponse`) and listed in the parity inventory's held labels.
- **Tracer gate.** Task 1's verify ran end to end on the committed tracer (`EXIT=0`) before Task 2's first file entered the tree.

### Task 2: the closed drill-down parameters
Exactly one of `stage` or `measure`; `roundOutcome` only with `measure=acceptance-rounds`; `page` at most 1,000,000 (seven digits); a period or scope value the report refuses becomes the drill-down's own 400 (`asRecordsQuery`), so every refusal names `REPORT_RECORDS_QUERY_INVALID`. Before this, both selectors read the stage, an outcome on another measure reached the repository's error (a 500), and a bad period was the report's reasonless 400.

### Task 3: per-key underlying reads and the run-read state
`analystInsightRequiredReads(operation, reportKey)` returns the four underlying reads, plus `CSRM_AI_RUN_OPERATIONS.getRun` when the route's `reportKey` is `ai-assistance` and the operation is the report read, its records or its export. The insight branch reads `policyContext.params.reportKey` (the policy context's `params` type gains it), refuses a missing read with the existing `deny(…, "CSRM analyst insight access is denied.")` (no reason), and sets `analystInsightRunRead` (the run read held through the human Security Analyst role) beside `analystInsightScope` on every grant, the dashboard summary's included (granted without it). Over HTTP, Bob without the register read gets the report read's own 403 body on the records; without the run read the AI report's records are 403 while cycle-times' stay 200 (with it they are the read's 404 until 21-14 serves the key).

### Task 4: the follow-up amendment's items 5 and 9 (ruling 17)
- **Item 5 (BA-12), both copies:** the suggestions Function reads `Suggests division and business-unit values already in use as a request is written: every value for a human Security Analyst, and otherwise only values on the requests the caller raised. This API-only Function intentionally has no menuPath.`; its `.api.01` `Lists at most eight division or business-unit values in use that contain the typed text: every value for a human Security Analyst, and otherwise only values on the requests the caller raised.`
- **Item 9 (BT-05):** in close, reopen, residual review and control delivery, `before release it is 409 RISK_NOT_RELEASED, and a stale base 409 TREATMENT_CHANGED.` became `before release it is 409 RISK_NOT_RELEASED, a risk withdrawn before its assessment's release 409 RISK_WITHDRAWN, and a stale base 409 TREATMENT_CHANGED.`. The placement table says "the treatment acts"; `risk-people.ts`'s `stateRefusal` returns the reason for exactly these four analyst acts, so these are the operations.
- `request-suggestions.integration` passed in the guard list (the suggestions' behaviour unchanged). For 21-18's record: items 5 and 9 are built; the amendment record's status is not edited here.

## Contract delta and before-images (form 7 (21); ruling 4)

- `PHASE21_CONTRACT_DELTA` gains `paths: ["/v1/reports/{reportKey}/records"]`, the seven schemas, `functionIds: ["function.reports.records_api"]`, `functionApiIds: ["function.reports.records_api.api.01"]` and `roleGrants["role.security_analyst"]`; design note 20 is now checked by `phase21DeltaMissing` and the strip test's note branch. The operation is asserted by `PHASE21_USER_BEARER_get_…` and joins `phase21Operations`, which `servedHuman` leaves out.
- Task 1 modifies no existing key, so it adds no before-image. Task 4 adds six, each by script from `git show "$BASE":…` (`$S/write-before-images.sh`, `$S/write-catalogue-images.sh`): the four description pointers (`after` `summary`), listed as `PHASE21_AMENDMENT_ACT_DESCRIPTIONS` in `PHASE21_BEFORE_IMAGES_NOT_THIS_PLANS`; and the catalogue entries `{ functionId: "function.risk_assessment_requests.field_suggestions_api", before }` and `{ functionApiId: "…field_suggestions_api.api.01", before }`, the first entries of `PHASE21_CATALOGUE_BEFORE_IMAGES_NOT_THIS_PLANS`.
- **The design-note pins read through the 21 strip, values unchanged** (twelve lines): `PHASE20_NOTE_19_IS_LAST` in `phase20DeltaMissing` (`withoutPhase21Catalogue(catalogue).designNotes.length !== …`) and in the Phase 20 strip test (`assert.equal(withoutPhase21Catalogue(catalogue).designNotes.length, …, "PHASE20_NOTE_19_IS_LAST")`); and `withoutPhase20Catalogue(catalogue)` → `withoutPhase20Catalogue(withoutPhase21Catalogue(catalogue))` in `PHASE17_1_CATALOGUE_REMOVAL_NOTES`, `PHASE17_2_NOTE_17_IS_LAST`, `PHASE17_2_CATALOGUE_REMOVAL_NOTES`, `PHASE18_NOTE_18_IS_LAST` (`phase18DeltaMissing` and the Phase 18 test), `PHASE17_DESIGN_NOTE_LENGTH`, `PHASE17_ROUNDS_DESIGN_NOTE_LENGTH`, `PHASE17_RESPONSES_DESIGN_NOTE_LENGTH`, `PHASE17_DECISIONS_DESIGN_NOTE_LENGTH`, `PHASE17_RESIDUAL_DESIGN_NOTE_LENGTH`.
- **Positive pins (two new tests):** the records read as published (methods, operationId, bearer, tags, parameter names and closed schemas, the four responses, the seven components' keys and required lists, the union and its discriminator, the kinds, stages, measures and page sizes, rows ≤ 50, the Function exactly, its FunctionApi, the grant on `role.security_analyst` alone, note 20 naming the read); and items 5 and 9 in both catalogue copies and the four descriptions, each restored by the 21 strip, nothing but the description changed.
- **`phase20-contract-after.json` is unchanged:** both Phase 20 catalogue nodes and the four Phase 20 paths sit in BX-13's after-image map, which reads through the 21 strip (21-07), and the strip restores their base images. This supersedes the 20-REVIEW-DISPOSITION note that the amendment would regenerate the fixture (form 7 (21) never edits a closed delta's fixture), flagged for the pilot.
- `USER_BEARER_OPERATION_COUNT` 129 and both digests unchanged; the 19.1, 17, 17.1, 17.2, 18 and 20 delta blocks and fixtures unchanged since the base; each image equals its base node or entry (no `BEFORE_DRIFT`, `BEFORE_IMAGE_MISSING`, `CATALOGUE_BEFORE_DRIFT` or `CATALOGUE_BEFORE_IMAGE_MISSING`).

## lms's values (form 8 (21); ruling 6)

`lms-transport-identity.unit.test.ts`: `settings` 133 (unchanged; the new route file is not on lms 02-07's counted list), non-SCIM served 195 → **196** (the only changed line; form 8 with `NS` 0 and `NV` 1 passed in Tasks 1 and 4). `HUMAN_ANALYST_ONLY_COUNT` still reads `73 + insightOperations.size` (the literal 73; the insight set grew to six). For the pilot to carry to lms.

## Verification

`$S` is this worker's scratchpad `worker21/exec09`. Each verify was extracted byte for byte from the plan's `<automated>` blocks into `$S/21-09-T<k>-verify.sh` (with a leading `cd` to the repository root; `bash -n` clean) and run detached on the committed tree; a verify passes only on its log's last line `EXIT=0`. The listener probe printed nothing in any run. Task 4's command already compares the gate with `PHASE_21_GATE`'s copy (P21-E4), so it ran unchanged.

| Run | Log | EXIT | Counts | Duration |
|---|---|---|---|---|
| Task 1 RED (Strapi) | `T1-red.log` | 1 | tsc TS2307 (`routes/report-records` missing), TS2339 (`listReportRecords`) | ~1 min |
| Task 1 RED (web) | (console) | 1 | 4 failed, 360 passed | seconds |
| `served-operations:write` | `T1-served-write.log` | 0 | 15 tests, 14 passed, 1 skipped (`SERVED_OPERATIONS_WRITTEN`) | ~1 min |
| Task 1 GREEN pre-commit | `T1-green.log` | 1 | targeted 509/505/4/0 (deviation 1; the uncommitted inventory) | ~6 min |
| Task 1 GREEN pre-commit, again | `T1-green2.log` | 1 | 73/73/0/0; guards 86 files, 2,002/1,989/1/12 (only lms-transport-contract's HEAD comparison of the uncommitted inventory) | ~11 min |
| **Task 1 verify** | `21-09-T1.log` | **0** | web 13 files, 569; targeted 463/463/0/0; guards 2,002/1,990/0/12 | 921 s |
| Task 2 RED | `T2-red.log` | 1 | 9/7/2/0 (both selectors accepted; the unit's first refusal) | ~3 min |
| Task 2 GREEN pre-commit | `T2-green.log` | 0 | 28/28/0/0; guards 2,003/1,991/0/12 | ~12 min |
| **Task 2 verify** | `21-09-T2.log` | **0** | targeted 28/28/0/0; guards 2,003/1,991/0/12 | 780 s |
| Task 3 RED | `T3-red.log` | 1 | tsc TS2614 (`analystInsightRequiredReads` not exported) and TS2345 (a test typing slip, fixed in GREEN) | ~1 min |
| Task 3 GREEN pre-commit | `T3-green.log` | 1 | 428/425/3/0 (deviation 2) | ~5 min |
| Task 3 GREEN pre-commit, again | `T3-green2.log` | 0 | 37/37/0/0; guards 2,004/1,992/0/12 | ~12 min |
| **Task 3 verify** | `21-09-T3.log` | **0** | targeted 428/428/0/0; guards 2,004/1,992/0/12 | 859 s |
| Task 4 RED | `T4-red.log` | 1 | 51/49/2/0 (the items' wording; the images not named) | ~4 min |
| Task 4 web checks and form 17 | (console) | 0 | chain and parity 367 passed; typecheck; style 0 violations; `FORM17_OK` | seconds |
| **Task 4 verify** | `21-09-T4.log` | **0** | web 2 files, 367; targeted 80/80/0/0; guards 2,005/1,993/0/12; form 17's two groups | 828 s |

**The guards moved (form 6b).** The computed list rose from 85 files (21-08) to 86: `report-records.integration` joins it (it reads the specification with `readFileSync` and imports `../src`). Its tests rose 1,997 → 2,002 (Task 1: the records file's three tests and the two contract pins in `contract-catalogue.integration`), 2,003 (Task 2's integration test), 2,004 (Task 3's integration test) and 2,005 (Task 4's contract test). `analyst-insights.unit`, `analyst-insight-authorization.unit`'s neighbours, `served-operations.integration`, `authorization-matrix.integration`, `contract-catalogue.integration`, `lms-transport-identity.unit`, `request-suggestions.integration` and both `iam-write-discipline` files passed in every verify. No guard source changed.

**Route bytes:** none measured. The web change is the typed layer only (no component, no route), and F-B23 names no route for this plan.

**Form 17:** the two groups, extracted from the base's copy, with the gate compared to `PHASE_21_GATE`'s copy (P21-E4), passed before the last code commit (`FORM17_OK`) and in Task 4's verify.

## Deviations from Plan

1. **[Rule 3 - Test conformance] `authorization-policy.unit.test.ts` (outside the plan's files) names the records read's family sentence.** Its two family tables (`serviceIdentityRefusal`, `humanAnalystRefusal`) know every member of both refusal sets; the new member is answered in the insights' sentence, which joins the checked families. In `analyst-insight-authorization.unit`, the identity holding its underlying reads through a Security Analyst Agent role is, on the records read only, refused by the service-identity set first, in the insights' sentence.
2. **[Rule 1 - Test] Task 3's first GREEN run.** Two test identities held the run read through a Security Analyst Agent role, which the records read refuses before any read is counted; they now hold it through another role (`Risk Viewer`), which `hasHumanAnalystOperation` likewise ignores. Over HTTP a policy denial's body reads `Policy Failed` (Strapi's), not the policy's sentence, so the integration test compares the records' 403 body with the report read's own 403 body instead of a literal message.
3. **[Process] Task 1's lms-transport-contract failures before the commit** compared the regenerated, uncommitted `served-operations.json` with `HEAD`; it passed in the verify on the committed tree.
4. **[Process] Task 4's GREEN is contract-only,** so X6's order (commit a contract change before any Strapi run) put its commit before the targeted and guard runs; the verify ran them on the committed tree. The web checks, `cmp` and form 17 ran before the commit.
5. **[Process] RED at compile time.** Tasks 1 and 3's RED runs stopped at `tsc` (the missing route module, operation and export), as 21-08's did; their GREEN runs then exercised every behaviour.
6. **[Plan text] `RoundMeasureRecord`'s shape** follows 21-06's executed row (`requestDocumentId`, `requestNumber`, `at`) rather than the plan's `openedAt`/`closedAt` (executor decision 3).
7. **[Process] The verify scripts begin with `cd` to the repository root**; the command after it is the plan's, byte for byte.

## Executor decisions (pending the pilot)

1. The records read's service-identity sentence is the insights' existing `CSRM analyst insights require a human Security Analyst.` (no new published sentence; ruling 13's spirit).
2. A round measure's figure is one closed object `{ measure, roundOutcome, unit, median, p90, sampleSize, truncated }`; an acceptance-outcome list serves its count as `sampleSize`, `unit: "count"`, `median` and `p90` null.
3. `RoundMeasureRecord` = `{ assessmentDocumentId, assessmentNumber, requestDocumentId, requestNumber, title, round { kind, number } | null, value, unit, at }` (21-06's row; the round's outcome is the filter, so it is not served).
4. `meta.scope` = `{ asAt, period, scope { assessmentType, division, businessUnit } }` as the plan names it (record 1 says `filters`); every key present, null where absent, as 21-08's report scope.
5. Item 5's published wording is the plan's; the code admits a human analyst to every request except another person's draft, which "every value" states loosely. A one-line correction would be a further amendment.
6. A page past the last lists no record and keeps the total (`pageCount` 0 for an empty list).
7. `phase20-contract-after.json` is not regenerated for items 5 and 9 (the 21 strip restores both Phase 20 catalogue nodes and the four descriptions), superseding the 20-REVIEW-DISPOSITION note.

## For later plans

- **21-10** renders `/app/reports/cycle-times/records` with `getReportRecords('cycle-times', { stage | measure [+ roundOutcome], period?, assessmentType?, division?, businessUnit?, page?, pageSize? })`; the links 21-08 built (`cycleTimesRecordsHref`) carry exactly these keys. `reportRecordsRequestSchema` refuses anything else before a read. Strapi's 400 carries `details.reason` `REPORT_RECORDS_QUERY_INVALID` (family Z's list-filter copy can map it).
- **21-11 / 21-14** append their keys to `RECORDS_REPORT_KEYS` and `RECORDS_SELECTOR_KEYS` (Strapi) and `recordsReportKeys` (web), add their kinds to `ReportRecordsRequest`, `readReportRecords`, the `ReportRecordsResponse` union (a before-image is not needed: the component is Phase 21's own), and extend the `reportKey` parameter's description.
- **21-14**'s AI assistance read, records and export already require the run read (`analystInsightRequiredReads`); **21-15** reads `ctx.state.csrmAuthorization.analystInsightRunRead` on the dashboard summary.
- **21-18**: items 5 and 9 are built; lms's non-SCIM served is 196.

## Known Stubs

None.

## Threat Flags

None beyond the plan's register.
- **T-21-20:** `role.security_analyst`-only Function; the records read in both refusal sets; the matrix row (analyst 200; owner, other, riskOwner 403; serviceAgent 403; noIdentity 403; noToken 401) and the records test's seven refused identities.
- **T-21-21:** per-key required reads with the run read for the AI report; the unit and HTTP tests; the denial stays message-only (`INSIGHT_SCOPE_MISSING` still unpublished).
- **T-21-22:** exact closed parameters, page sizes 5 to 50 over capped samples; the unit's 29 refusals and the HTTP 400s and 404s.
- **T-21-B7:** the new route file; `routes/reports.ts` and `routes/csrm-risk.ts` unchanged since the base; served +1, settings 133.
- **T-21-B8:** item 9 names 409 `RISK_WITHDRAWN` on the four analyst acts; item 5's wording matches the served rule (decision 5's nuance).
- **T-21-SC:** no package added.

## Commits

| Commit | Kind | Subject |
|---|---|---|
| `d02401be` | RED | test(21-09): expect the records behind a cycle-times figure, served and granted |
| `cd111cd5` | contract | docs(21-09): publish the records behind a report figure and its human analyst-only Function |
| `4baa3f29` | GREEN (tracer) | feat(21-09): serve the records behind cycle-times figures |
| `e37d2174` | RED | test(21-09): pin the drill-down's closed parameters |
| `428048a7` | GREEN | fix(21-09): refuse every drill-down parameter outside the closed set |
| `11a825ac` | RED | test(21-09): expect per-key insight reads and the run-read state |
| `1a2acaca` | GREEN | feat(21-09): require each insight's underlying reads per report |
| `25a12cf9` | RED | test(21-09): expect the follow-up amendment's items 5 and 9 in the contract |
| `cbde7ad2` | GREEN (contract) | feat(21-09): say which requests the suggestions read and that a withdrawn risk takes no analyst act |
| (this file) | docs | docs(21-09): complete the report records plan |

## TDD Gate Compliance

Each task has a `test(21-09)` RED commit that failed for its stated reason, followed by its GREEN commit, whose runs and verify passed. No refactor commit was needed.

## Self-Check: PASSED

Every created file exists; the nine task commits exist on `csrm`; the verify logs `21-09-T1.log` to `21-09-T4.log` end with `EXIT=0`; the tree was clean after each commit and for each verify run.
