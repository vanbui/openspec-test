---
phase: 21-management-dashboards-and-metrics
plan: 12
subsystem: risk-register-heat-map
status: complete
tags: [heat-map, risk-matrix, position-filters, not-on-scale, exception, decision-review-confirmed, accepted-risks, list-filter-invalid, register-meta-scale, human-only, lms-served-count, design-note-20, contract-delta, before-images, route-budget, tdd]
requires:
  - "21-02: foldHeatMap, NOT_ON_SCALE, scalePosition, HeatMapRow, HeatMapSideCounts (heat-map-fold.ts); TREND_ID_CHUNK (insight-constants.ts); X69_CASES"
  - "21-03: RiskRegisterQueryError.reason (default LIST_FILTER_INVALID) and the risk controller's safeError passing it; PHASE21_CONTRACT_DELTA, withoutPhase21Specification, withoutPhase21Catalogue, phase21-contract-before.json"
  - "21-07: BX-13 reading through both 21 strips (asserted, not redone)"
  - "21-09: design note 20 (Phase 21 ), lms served 196, the records read's Function form"
  - "Phase 20: registerQuery/applyFilters/applyActiveRisk, applyDecisionReviewStatePredicate, projectRiskRegisterItem's accepted marker, the Accepted risks view"
provides:
  - "CSRM_RISK_OPERATIONS.heatMap = GET:/api/v1/risk_heat_map, served from the new csrm-risk/routes/risk-heat-map.ts (idambox-keycloak; requireAnalystRiskRegisterScope; underlyingRead the register list), handler csrm-risk.heatMap"
  - "risk-register.ts: riskHeatMapCounts({ repository, filters, today, cap? }) (below the scope check, for 21-16's report read), riskHeatMap({ repository, state, query, today }) (the route's read), RiskHeatMapCounts, RiskHeatMapRepository, RiskHeatMapPositionRow, the repository's heatMapPositions({ filters, today, afterId, limit }); meta.scale on the list"
  - "insight-constants.ts: HEAT_MAP_RISK_CAP (25,000)"
  - "risk-register-query.ts: RISK_REGISTER_POSITION_FILTERS, RISK_REGISTER_EXCEPTION_FILTERS, RISK_REGISTER_DECISION_REVIEW_FILTERS (the four states, then confirmed); the five keys in FILTER_AND_SORT_KEYS"
  - "decision-review.ts: applyConfirmedAcceptancePredicate(query)"
  - "export-views.ts: the chips Inherent likelihood, Inherent consequence, Residual likelihood, Residual consequence (label or Not on the scale), Exception (With an exception), Decision review: Confirmed"
  - "catalogue (both copies): function.risk_register.heat_map_api (Risk Heat Map API) and .api.01 (Get Risk Heat Map), role.security_analyst only; design note 20's heat-map sentence"
  - "specification: /v1/risk_heat_map (risk-register/get-risk-heat-map), RiskHeatMapResponse, RiskHeatMap, RiskMatrixCounts, RiskMatrixCell; the five filters on /v1/risks, /v1/risks/export and /v1/risk_heat_map; decisionReview's confirmed; RiskRegisterMeta.scale; three base images"
  - "web: risk-schema.ts riskHeatMapSchema, riskHeatMapResponseSchema, RiskHeatMap, parseRiskHeatMapPayload, registerRiskScaleSchema, the five query keys and meta.scale; risk-service.ts getRiskHeatMap (parity label risks.getRiskHeatMap); risk-domain.ts riskRegisterPositionFilterKeys, riskRegisterExceptionValues, registerPositionValue, confirmed/Confirmed; register-views.ts the Accepted risks view on decisionReview=confirmed and REGISTER_VIEW_FILTER_KEYS' five"
  - "lms: settings 133, non-SCIM served 197; HUMAN_ANALYST_ONLY_COUNT 74 + insightOperations.size"
affects: ["21-13", "21-15", "21-16", "21-17", "21-18"]
tech-stack:
  added: []
  patterns:
    - "One aggregate below the scope check (riskHeatMapCounts) on the register's own base query, keyset-paged by r.id, so every figure equals its register list (F-B11, D-26)"
    - "A position filter's SQL is the fold's one rule: LOWER(TRIM(column)) against bound, lower-cased served labels; not-on-scale is NULL or not among them"
    - "A route that must not move lms's counted route files lives in a route file of its own; only the served inventory line rises"
key-files:
  created:
    - apps/backend/src/api/csrm-risk/routes/risk-heat-map.ts
    - apps/backend/tests/risk-heat-map.integration.test.ts
  modified:
    - apps/backend/src/api/csrm-risk/operations.ts
    - apps/backend/src/api/csrm-risk/controllers/csrm-risk.ts
    - apps/backend/src/api/csrm-risk/services/risk-register.ts
    - apps/backend/src/api/csrm-risk/services/risk-register-query.ts
    - apps/backend/src/csrm/treatment/decision-review.ts
    - apps/backend/src/csrm/exports/export-views.ts
    - apps/backend/src/csrm/insights/insight-constants.ts
    - apps/backend/src/policies/csrm-authorization.ts
    - docs/references/idambox-csrm-role-function-api-catalogue.json
    - apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json
    - docs/references/served-operations.json
    - docs/references/specification.json
    - apps/csrm/src/lib/api/generated/schema.d.ts
    - apps/csrm/src/features/risks/risk-schema.ts
    - apps/csrm/src/features/risks/risk-service.ts
    - apps/csrm/src/features/risks/risk-domain.ts
    - apps/csrm/src/features/risks/register-views.ts
    - apps/backend/tests/fixtures/authorization-matrix.ts
    - apps/backend/tests/fixtures/phase21-contract-before.json
    - apps/backend/tests/contract-catalogue.integration.test.ts
    - apps/backend/tests/lms-transport-identity.unit.test.ts
    - apps/backend/tests/authorization-matrix.integration.test.ts
    - apps/backend/tests/authorization-policy.unit.test.ts
    - apps/backend/tests/risk-register.integration.test.ts
    - apps/backend/tests/saved-views.integration.test.ts
    - apps/csrm/src/features/contract-response-parity.test.ts
    - apps/csrm/src/features/risks/risk-schema.test.ts
    - apps/csrm/src/features/risks/risk-service.test.ts
    - apps/csrm/src/features/risks/risk-domain.test.ts
    - apps/csrm/src/features/risks/register-views.test.ts
    - apps/csrm/src/features/risks/risk-register.test.tsx
decisions:
  - "21-12: when the map is available, its total is the folded risks' count (the register's count read first decides the cap), so every risk lands exactly once per side even if a write lands between the count and the pages; a page read past the cap answers Not available (executor decision 1, pending the pilot)."
  - "21-12: riskHeatMapCounts takes an optional cap (HEAT_MAP_RISK_CAP by default) so the Not available path is proven without 25,001 fixtures, and refuses state=withdrawn itself (RiskRegisterQueryError) so a report read cannot count withdrawn risks either (executor decision 2, pending the pilot)."
  - "21-12: a position filter value must be a served label exactly as served (case and spacing), or not-on-scale; the stored values match after trim and case-fold. The web keeps a trimmed label of 1 to 64 letters and spaces (executor decision 3, pending the pilot)."
  - "21-12: the export chips for the five filters sit directly after Residual rating; Decision review's confirmed reads Confirmed (executor decision 4, pending the pilot)."
  - "21-12: the web's served-scale parser is a register copy in risk-schema.ts (labels as free text 1 to 64), because the analyst detail's riskScaleSchema is server-only and its labels are enumerated (executor decision 5, pending the pilot)."
  - "21-12: RiskMatrixCell's likelihood and consequence are free strings (1 to 64) in the specification, not enums, so Phase 22's configured labels need no contract change there; RiskScale still enumerates (executor decision 6, pending the pilot)."
metrics:
  duration: 190min
  completed: 2026-12-04
  tasks: 3
  files: 33
estimate:
  tokens: 200000
  tasks: 3
actuals:
  tokens: 42000
  tasks: 3
  commits: 9
---

# Phase 21 Plan 12: The Register's Heat Map, Position and Exception Filters, and Confirmed Acceptances Summary

`GET /api/v1/risk_heat_map` now serves, for any register query (its filters and sort, never a page), the matched total (equal to `GET /api/v1/risks`'s), the served scale and, per inherent and residual side, the 25 cells of the published scale with each cell's band and count and the not-on-the-scale counts per axis, from the register repository's own SQL (`applyActiveRisk` + `applyFilters`, keyset-paged by `r.id`, folded by 21-02's `foldHeatMap`); over 25,000 matched risks it is `available: false` with the total. It is served from the new `routes/risk-heat-map.ts` to human Security Analysts holding the register read only (lms settings 133, served 197; the human-only literal 74). The register, its export and saved views take `inherentLikelihood`, `inherentConsequence`, `residualLikelihood`, `residualConsequence` (a served label or `not-on-scale`) and `exception=yes` (`r.is_exempted`), so every heat-map cell and off-scale figure opens a register list of exactly its count; every list and heat-map 400 names `LIST_FILTER_INVALID`. `decisionReview=confirmed` lists exactly the rows whose `accepted` marker is true, and the `Accepted risks` view holds it. The web reads it all through `getRiskHeatMap`, the five filters and `meta.scale`.

## The base

Read by form 5 (21) from `21-PLAN-CHECK.md` "### The base" in every verify (`PHASE_21_BASE=4d34e541`; never copied from a summary). Every verify's base read and first-parent segment walk passed: no merge since the base.

## What was built

### Task 1 (tracer): the heat map, served, granted, published and counted
- **Route (ruling 5).** `routes/risk-heat-map.ts`: `GET /v1/risk_heat_map` → `api::csrm-risk.csrm-risk.heatMap`, `strategies: ["idambox-keycloak"]`, `global::csrm-app-enabled`, then `global::csrm-authorization` with `{ operation, requireAnalystRiskRegisterScope: true, underlyingRead: GET:/api/v1/risks }` (its own copy of `riskRegisterPolicies`). `routes/csrm-risk.ts` unchanged since the base (the verify's check).
- **Aggregate (F-B11; D-15, D-16).** The repository's `heatMapPositions` selects `r.id` and the four position columns from `applyFilters(applyActiveRisk(connection("csrm_risks as r")), …)`, `r.id > afterId`, ordered by `r.id`, `TREND_ID_CHUNK` rows a page. `riskHeatMapCounts` reads `repository.count` first, returns `{ available: false, total, scale }` above the cap, else folds the pages (`withdrawnAt: null`) into `{ available: true, total, scale, inherent, residual }`. `riskHeatMap` is `assertRiskRegisterScope`, `parseRiskRegisterExportQuery` (page and pageSize refused), then the counts; `state=withdrawn` is `RiskRegisterQueryError` (400 `LIST_FILTER_INVALID`). The controller's `heatMap` passes the error to 21-03's reasoned `handleError` (unchanged).
- **Policy.** The literal `"GET:/api/v1/risk_heat_map"` in `HUMAN_ANALYST_ONLY_OPERATIONS` and `SERVICE_IDENTITY_REFUSED_OPERATIONS`; its three refusals (service identity, human-only, the missing underlying read) read `CSRM Risk Register access is denied.` (`RISK_REGISTER_ACCESS_DENIED`), never the exports' or governance's wording.
- **Catalogue (both copies, `cmp` identical).** `function.risk_register.heat_map_api` (`Risk Heat Map API`, the plan's description, `role.security_analyst`, `CsrmRisk`), `.api.01` `Get Risk Heat Map` at `GET:/api/v1/risk_heat_map`, the role's grant after 21-09's, and design note 20 extended with the heat map's sentence naming the Function and the read.
- **Specification.** The path (after `/v1/risks/export`), its parameters exactly the list's without page and pageSize (the contract test pins the equality), 200 `RiskHeatMapResponse`, 400 `RiskRegisterBadRequest`, 403 `RiskRegisterForbidden`; the four closed components (`RiskMatrixCounts.cells` 25 to 25, cells' band `AssessmentRating`). Committed alone (`4942aaf5`) before any Strapi run read it (X6).
- **Inventory.** `served-operations:write` after the probe (`T1-served-write.log`, EXIT=0; 15 tests, 14 passed, 1 skipped): served on `idambox-keycloak` from `csrm-risk/routes/risk-heat-map.ts`, web caller `src/features/risks/risk-service.ts`.
- **Web.** `riskHeatMapResponseSchema` (closed; sides optional, as the parity guard's minimal instance requires), `getRiskHeatMap(query)` through `client.GET('/v1/risk_heat_map')` with the serialized register query minus page and pageSize (`display` is never a schema key), registered as `risks.getRiskHeatMap` and held in the parity guard's never-grandfathered list.
- **Tracer gate.** Task 1's verify ran end to end on the committed tracer (EXIT=0) before Task 2's first file entered the tree.

### Task 2: the position and exception filters, with one refusal shape
- **Parser.** `RISK_REGISTER_POSITION_FILTERS` (key → axis), `positionValue` (a label of `publishedRiskScale()` on that axis, exactly, or `not-on-scale`; else `RiskRegisterQueryError`), `RISK_REGISTER_EXCEPTION_FILTERS` (`yes`); the five keys appended to `FILTER_AND_SORT_KEYS`, so the list, `EXPORT_KEYS` and the saved-view parser take them (`saved-views.ts` unchanged).
- **SQL (F-W2).** `applyPositionFilters` inside `applyFilters`: a label filters `LOWER(TRIM(column)) = ?` (lower-cased); `not-on-scale` filters `(column IS NULL OR LOWER(TRIM(column)) NOT IN (?, ?, ?, ?, ?))`, the labels from the served scale, all bound, columns constants chosen by the key. `exception=yes` filters `r.is_exempted = TRUE`. No module spells a label.
- **Export chips** after Residual rating; **`meta.scale`** = `publishedRiskScale()` on the register list.
- **Web.** `registerPositionValue` (zod-free, in `risk-domain.ts`) is read by both the schema (`z.preprocess`) and `readRiskRegisterQuery`, so the two read alike; `serializeRiskRegisterQuery` (and so `exportRiskRegister` and `getRiskHeatMap`) sends the five; the payload parses `meta.scale` through `registerRiskScaleSchema`.
- **Stored-value parity (the recorded residual):** over the Task 2 test's database (every risk the heat-map file seeds), the stored position values whose JavaScript reading (`trim().toLowerCase()`) and SQL reading (`LOWER(TRIM(…))`) differ: **0** (`STORED_POSITION_READINGS_DIFFER 0`, asserted, in `T2-green.log` and `21-12-T2.log`).

### Task 3: confirmed acceptances and the Accepted risks view
- `applyConfirmedAcceptancePredicate(query)` (decision-review.ts): `RELEASED_PARENT_SQL`, `activeRiskSql("r")`, `closure_date IS NULL`, `treatment_action = 'Accept'` and the shared `CONFIRMABLE_SQL` (the existing confirmable clause, now one constant). `applyFilters` calls it for `confirmed` and the state predicate for the four states. `RISK_REGISTER_DECISION_REVIEW_FILTERS` (the four, then `confirmed`) is the parser's list; `RISK_REGISTER_DECISION_REVIEWS` and `DECISION_REVIEW_FILTERS` are unchanged. The export chip `Confirmed`.
- The specification's `decisionReview` enum on the list, the export and the heat map reads the four states, then `confirmed`, with the description's sentence.
- Web: `riskRegisterDecisionReviewFilters`/labels gain `confirmed`/`Confirmed` after `Reviewer needed` (the select offers All, Due soon, Overdue, Not confirmed, Reviewer needed, Confirmed; the chip reads `Decision review: Confirmed`); the `Accepted risks` view's filters are `stage=released`, `state=open`, `treatmentAction=Accept`, `decisionReview=confirmed`; `REGISTER_VIEW_FILTER_KEYS` appends the five keys in Strapi's order.

## Contract delta and before-images (form 7 (21); F-B4)

- `PHASE21_CONTRACT_DELTA` gains the path `/v1/risk_heat_map`, the schemas `RiskHeatMapResponse`, `RiskHeatMap`, `RiskMatrixCounts`, `RiskMatrixCell`, `functionIds`/`functionApiIds` for `function.risk_register.heat_map_api(.api.01)` and its `role.security_analyst` grant; the operation is asserted bearer-secured (`PHASE21_USER_BEARER_get_/v1/risk_heat_map`) and joins `phase21Operations`, outside `servedHuman`.
- **Before-image decisions.** Task 1 modifies no base key: no image. Task 2 modifies three base nodes, each imaged by `write-before-images.sh` (21-07's script) from `git show "$BASE":docs/references/specification.json`: `/paths/~1v1~1risks/get/parameters` (after `tags`), `/paths/~1v1~1risks~1export/get/parameters` (after `tags`), `/components/schemas/RiskRegisterMeta` (after `RiskRegisterPagination`); they are `PHASE21_REGISTER_IMAGES` in `PHASE21_BEFORE_IMAGES_NOT_THIS_PLANS`. Task 3 changes only the two parameter nodes again (no new image). The verify proved each image equal to the base (no `BEFORE_IMAGE_MISSING_OR_DRIFTED`), and the new positive pin test proves the strip restores them.
- **BX-13** reads through both 21 strips (21-07); it held unchanged. `phase20-contract-after.json` untouched. `USER_BEARER_OPERATION_COUNT` 129 and both digests unchanged; the 19.1, 17, 17.1, 17.2, 18 and 20 delta blocks unchanged since the base (each verify's loop).
- **Positive pins (three new tests):** the heat map as published (methods, operationId, bearer, tag, the parameters equal to the list's without paging, responses, the four closed components, the Function in both copies, its grant, note 20); the five filters on the three operations in the list's order with their schemas, `exception`'s `yes`, `decisionReview`'s enum with `confirmed` (Task 3), `RiskRegisterMeta.scale` and the three images restored.

## lms's values and the human-only count (form 8 (21); ruling 6)

`lms-transport-identity.unit.test.ts`: `settings` **133** (unchanged; `routes/csrm-risk.ts` untouched), non-SCIM served 196 → **197** (form 8: base 195 + 2, the only changed line). `HUMAN_ANALYST_ONLY_COUNT` reads **`74 + insightOperations.size`** with `  // 21-12 to 74 (the Risk register heat map).` after 20-12's line; no other line of `authorization-matrix.integration.test.ts` changed. For the pilot to carry to lms (record 1's "Affected Workstreams").

## Verification

`$S` is this worker's scratchpad `worker21/exec12`. Each verify was extracted byte for byte from the plan's `<automated>` blocks into `$S/21-12-T<k>-verify.sh` (a leading `cd` to the repository root; `bash -n` clean) and run detached on the committed tree; a verify passes only on its log's last line `EXIT=0`. The listener probe printed nothing in any run. Task 3's command already compares the gate with `PHASE_21_GATE`'s copy (P21-E4), so it ran unchanged.

| Run | Log | EXIT | Counts | Duration |
|---|---|---|---|---|
| Task 1 RED (web) | (console) | 1 | 4 failed, 662 passed | seconds |
| Task 1 RED (Strapi) | `T1-red.log` | 1 | 366/355/11/0 (the heat map's three tests, the matrix rows, the policy's families, the delta and pins) | ~5 min |
| `served-operations:write` | `T1-served-write.log` | 0 | 15 tests, 14 passed, 1 skipped | ~1 min |
| Task 1 GREEN pre-commit | `T1-green.log` | 1 | targeted 387/385/2/0 (deviation 2's test bug; the uncommitted inventory) | ~7 min |
| Task 1 GREEN pre-commit, again | `T1-green2.log` | 1 | 50/50/0/0; guards 86 files, 2,012/1,999/1/12 (only lms-transport-contract's HEAD comparison of the uncommitted inventory) | ~13 min |
| **Task 1 verify** | `21-12-T1.log` | **0** | web 14 files, 668; targeted 387/387/0/0; guards 2,012/2,000/0/12 | 886 s |
| E-1 before Task 2 (`b7962549`, clean) | `e1-t2.log` | 0 | performance 22 passed | ~3 min |
| Task 2 RED (web) | (console) | 1 | 7 failed, 296 passed | seconds |
| Task 2 RED (Strapi) | `T2-red.log` | 1 | 95/89/6/0 (cells, export, meta, saved view, the delta's images and pins) | ~6 min |
| Task 2 GREEN pre-commit | `T2-green.log` | 1 | targeted 191/190/1/0 (Phase 5's parameter-name pin, deviation 3) | ~8 min |
| Task 2 GREEN pre-commit, again | `T2-green2.log` | 0 | 54/54/0/0; guards 2,014/2,002/0/12 | ~13 min |
| Web suite before the Task 2 commit | (console) | 0 | 369 files, 10,347 passed | ~4 min |
| **Task 2 verify** | `21-12-T2.log` | **0** | web 18 files, 882; targeted 191/191/0/0; guards 2,014/2,002/0/12; performance 22 passed | 982 s |
| Task 3 RED (web) | (console) | 1 | 4 failed, 303 passed | seconds |
| Task 3 RED (Strapi) | `T3-red.log` | 1 | 90/87/3/0 (confirmed 400, the enum pin, the saved view) | ~5 min |
| Task 3 web suite, typecheck, style, lint, form 17 | (console) | 0 | 369 files, 10,351 passed (after deviation 4); `FORM17_OK` | ~5 min |
| Task 3 GREEN pre-commit | `T3-green.log` | 0 | 205/205/0/0; guards 2,015/2,003/0/12 | ~14 min |
| **Task 3 verify** | `21-12-T3.log` | **0** | web 13 files, 668; typecheck, style, lint; targeted 205/205/0/0; guards 2,015/2,003/0/12; performance 22 passed; form 17's two groups | 983 s |

**The guards moved (form 6b).** The computed list is 86 files (84 found plus both `iam-write-discipline` files), unchanged in membership (`risk-heat-map.integration` reads no file from disk). Its tests rose from 2,010 (21-11's end) to 2,012 in Task 1 (the heat map's matrix row in `authorization-matrix.integration`, the heat map's pin in `contract-catalogue.integration`), 2,014 in Task 2 (the filters' pin; `risk-register.integration`'s meta test) and 2,015 in Task 3 (`risk-register.integration`'s confirmed test). `active-risk-readers.unit` passed every run (the new reader applies `applyActiveRisk` on its own line), as did `served-operations.integration`, `authorization-matrix.integration`, `contract-catalogue.integration`, `lms-transport-identity.unit`, `lms-transport-contract.unit` (on the committed tree) and both `iam-write-discipline` files. `authorization-policy.unit` (not a guard) gained the heat map's family sentences and one test, run in Task 1's pre-commit and RED.

## Route bytes (forms 14 and 15; E-1; F-B23)

E-1 before Task 3 is Task 2's verify measurement on its committed GREEN (`3ebb612a`), taken before Task 3's RED commit, as 21-11 did.

| Route | E-1 before T2 (`b7962549`) | T2 verify (`3ebb612a`) = E-1 before T3 | T3 verify (`63d9415f`) | Limit |
|---|---|---|---|---|
| `/app` (Requestor; Security Analyst) | 234,679 | 234,679 | 234,679 | 300,000 |
| `/app/requests` | 272,434 | 272,434 | 272,434 | 300,000 |
| `/app/requests/{documentId}` | 283,380 | 283,386 | 283,387 | 300,000 |
| the editor | 413,961 | 413,961 | 413,961 | 460,000 |
| the Risks route | 299,995 | 299,996 | 299,998 | 460,000 |
| **`/app/risks`** | **298,482** | **298,655 (+173)** | **298,721 (+66)** | 300,000 |
| `/app/risks/{documentId}` | 274,182 | 274,183 | 274,181 | 295,000 |
| `/app/reports/risk-exposure` | 275,249 | 275,247 | 275,251 | 300,000 |
| `/app/assessments/{documentId}` | 284,851 | 284,853 | 284,854 | 300,000 |
| `/app/my-risks` | 278,838 | 278,838 | 278,838 | 300,000 |
| `/app/my-risks/{documentId}` | 286,311 | 286,310 | 286,314 | 300,000 |
| `/app/reports/cycle-times` | 275,249 | 275,247 | 275,251 | 300,000 |
| `/app/reports/{reportKey}/records` | 263,849 | 263,849 | 263,849 | 300,000 |
| `/app/reports/risk-trend` | 275,249 | 275,247 | 275,251 | 300,000 |

No route over its limit, no `HEADROOM_FAIL`, no budget or override changed, no shared first-load module changed, no client island added, `risk-schema.ts` (zod) still loaded by client modules as types only. **`/app/risks` rose 239 bytes over the plan (298,482 → 298,721): 1,279 bytes of headroom remain** (`risk-domain.ts`'s position reader and vocabulary, and `register-views.ts`'s keys and view filter, both on the register).

## Deviations from Plan

1. **[Rule 3 - Test conformance] Files outside the plan's lists.** `authorization-policy.unit.test.ts` (its two family tables know every member of both refusal sets; the heat map joins in the register's sentence, plus a test of its three refusals), `contract-response-parity.test.ts` (the new label in the never-grandfathered list, as 21-09 did). Neither is pinned, an lms fixed input or an e2e helper.
2. **[Rule 1 - Test] Task 1's denial loop** read through a helper whose identity parameter defaults to the analyst, so the "no identity" case was sent as the analyst (200). The GREEN commit sends each identity as is. Code unchanged.
3. **[Rule 3 - Contract pins] Phase 5's register parameter-name pin** (`contract-catalogue.integration`, "Phase 5 Risk Register list has a closed generated contract …") lists the served names and now reads the five after `decisionReview` (values only, with a comment), as 21-11 moved earlier pins with their keys. Every strip and digest test unchanged.
4. **[Rule 3 - Test conformance] `risk-register.test.tsx`'s Accepted risks view test** expected the view's address without `decisionReview=confirmed`; it now expects it (the plan's new view). The dashboard's and report's Accepted links still use `treatmentAction=Accept` alone: 21-15 and 21-16 move them (hand-off below).
5. **[Process - X6] Each task's contract change was its own commit** (`4942aaf5`, `5f0aab7d`, `7bbeeab7`) between RED and GREEN, before any Strapi run read it; the delta's test edits were committed in RED.
6. **[Process] Task 1's lms-transport-contract failure before its commit** compared the regenerated, uncommitted `served-operations.json` with `HEAD` (as 21-09 recorded); it passed in the verify on the committed tree.
7. **[Process] Task 2's refusal test passed in RED**: the five keys were unknown keys before GREEN, already refused with `LIST_FILTER_INVALID`; it pins that the same values stay refused after the keys exist. The rest of Task 2's RED failed for its stated reasons.
8. **[Process] The verify scripts begin with `cd` to the repository root**; the command after it is the plan's, byte for byte.

## Executor decisions (pending the pilot)

1. An available map's `total` is the folded risks' count (the register's count decides the cap), so every risk lands once per side even if a write lands between the count and the pages; a page read past the cap answers Not available.
2. `riskHeatMapCounts` takes an optional `cap` (default `HEAT_MAP_RISK_CAP`) and refuses `state=withdrawn` itself, so a report read cannot count withdrawn risks.
3. A position value is a served label exactly as served, or `not-on-scale`; `likely` and another axis's label are 400. Stored values match after trim and case-fold. The web keeps a trimmed 1-to-64 letters-and-spaces value and lets Strapi refuse an unknown label.
4. The five export chips sit directly after Residual rating; `confirmed` reads `Confirmed`.
5. The web's served-scale parser for the register is a copy in `risk-schema.ts` with free-text labels (the analyst detail's is server-only and enumerates labels, which F-W17 keeps out of this plan's modules).
6. `RiskMatrixCell`'s likelihood and consequence are free strings (1 to 64), not enums; `RiskScale` still enumerates.
7. The heat map's description and `RiskHeatMap.description` state the 25,000 cap in words.

## For later plans

- **21-13** draws the heat map with `getRiskHeatMap(query)` (the register query without page or display); `data.total` is the matched total to show after the scope line (pilot amendment item 2); `meta.scale` on the list gives the position filters' options and chips; Strapi refuses an unknown label with 400 `LIST_FILTER_INVALID` (family Z). A cell links with `{side}Likelihood={label}&{side}Consequence={label}`, an off-scale axis with `{side}Likelihood=not-on-scale` (or `Consequence`). **`/app/risks` has 1,279 bytes of headroom.**
- **21-15 and 21-16 (hand-off):** the Accepted figures count with `createStrapiRiskRegisterRepository(strapi).count({ stage: 'released', state: 'open', treatmentAction: 'Accept', decisionReview: 'confirmed', ...scope }, today)` (proven equal to the list, with `residualRating`, `exception: 'yes'` and `assessmentType`, and each review state with `exception: 'yes'`) and link with `decisionReview=confirmed`; the dashboard's (`analyst-dashboard-presentation.ts`) and report's (`report-presentation.ts`) current Accepted links still use `treatmentAction=Accept` alone. A link to another review state replaces `confirmed` (one key, one value). 21-16's `riskExposure.heatMap` calls `riskHeatMapCounts({ repository: createStrapiRiskRegisterRepository(strapi), filters: { stage: 'released', state: 'open', ...scope }, today })`.
- **21-18:** lms settings 133, non-SCIM served 197; human-only literal 74.

## Known Stubs

None.

## Threat Flags

None beyond the plan's register.
- **T-21-27:** `role.security_analyst`-only Function, the literal in both refusal sets, `underlyingRead` the register list, the matrix row (analyst 200; owner, other, riskOwner, serviceAgent 403; noIdentity 403; noToken 401) and the integration test's refused identities and withdrawn read.
- **T-21-28:** exact single values bound as parameters, columns chosen by the parsed key, operator objects and repeated keys refused (the refusal test).
- **T-21-29:** a count first; keyset pages of five fields up to the cap; Not available beyond it.
- **T-21-C3:** one base query for the list, the count, the export and the heat map; per-cell and per-axis equality tests; `state=withdrawn` refused.
- **T-21-C4:** a new route file; served +2 since the base, settings unchanged; the human-only literal with its history line only; base images proven equal; 129 and both digests unchanged.
- **T-21-C5:** `decisionReview=confirmed` equals the rows' `accepted` marker by test; the Accepted risks view holds it.
- **T-21-SC:** no package added.

## Commits

| Commit | Kind | Subject |
|---|---|---|
| `d23e7a1f` | RED | test(21-12): expect the heat map over the register's filters |
| `4942aaf5` | contract | docs(21-12): publish the register's heat map and its human analyst-only Function |
| `b7962549` | GREEN (tracer) | feat(21-12): serve the likelihood and consequence heat map for the register's filters |
| `5d24444a` | RED | test(21-12): expect position and exception filters equal to heat-map cells |
| `5f0aab7d` | contract | docs(21-12): publish the register's position and exception filters and its served scale |
| `3ebb612a` | GREEN | feat(21-12): filter the register by likelihood and consequence positions and exceptions |
| `2b362495` | RED | test(21-12): expect confirmed acceptances as a register filter |
| `7bbeeab7` | contract | docs(21-12): publish decisionReview=confirmed on the register, its export and its heat map |
| `63d9415f` | GREEN | feat(21-12): list confirmed acceptances and show them as Accepted risks |
| (this file) | docs | docs(21-12): complete the register heat map plan |

## TDD Gate Compliance

Each task has a `test(21-12)` RED commit that failed for its stated reason (deviation 7 notes the one Task 2 test that already held), followed by its contract commit and its `feat(21-12)` GREEN commit, whose pre-commit runs and verify passed. Task 1's GREEN also corrected one RED test's identity handling (deviation 2). No refactor commit was needed.

## Self-Check: PASSED

Every created file exists; the nine task commits exist on `csrm`; the verify logs `21-12-T1.log`, `21-12-T2.log` and `21-12-T3.log` end with `EXIT=0`; the tree was clean after each commit and for each verify run.
