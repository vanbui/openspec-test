---
phase: 20-oversight-registers-and-post-release-tracking
plan: 12
subsystem: backend administration usage reads, list counts, request field suggestions, contract chain
tags: [reference-usage, suggestions, D-22, D-24, ADMIN-06, F-W8, ruling-6, contract-delta]
status: complete
requires:
  - 20-10 the register's control and riskType filters and the queue's informationSystem and informationAsset filters
provides:
  - "reference-usage.ts: readInformationSystemUsage, readInformationAssetUsage, readControlUsage, readRiskTypeUsage, usageCountsFor"
  - "request-field-suggestions.ts: listRequestFieldSuggestions, parseRequestFieldSuggestionsQuery, REQUEST_FIELD_SUGGESTIONS_MAX"
  - "routes/reference-usage.ts and CSRM_REFERENCE_USAGE_OPERATIONS; four .api.03 usage FunctionApis; function.risk_assessment_requests.field_suggestions_api"
  - "lms's non-SCIM served count 195 (settings 133); the human-only count 73"
affects: [20-18, 20-19, 20-20, 20-23]
metrics:
  completed: 2026-11-30
actuals:
  tasks: 3
  commits: 5
---

# 20-12 Summary: "Used in" for the reference records, list counts, and request field suggestions

## What now exists

- **`GET /v1/information_systems/{id}/usage`** and **`/v1/information_assets/{id}/usage`** return:
  - `requests`: the review queue's own repository at `queue=all` with `informationSystem` or `informationAsset`. Drafts are never in it;
  - `openRisksByResidualRating`: Critical, High, Moderate, Low and Not rated, each through the register's own repository with `stage=released&state=open&system=` (or `asset=`)`&residualRating=`;
  - `underAssessment`: the register at `stage=under-assessment&state=open`.

  Every figure is counted by the list it opens, so it equals that list's total by construction. No count is a parallel join.
- **`GET /v1/controls/{id}/usage`** returns the open risks holding the control, by mitigation status (the register's `control=&mitigationStatus=&state=open`), and in all.
- **`GET /v1/risk_types/{id}/usage`** returns the type's released open risks by residual rating and, apart, its open risks under assessment.
- **The usage reads' refusals:** a missing record is the detail read's own 404, and any query is a 400. The reads take the administration scope, as every administration route does.
- **The administration lists carry each row's `usage`:** `openRisks` (both stages, `state=open`) and, for systems and assets, `requests`.
  - Usage is read only in `listAdministration`'s two administration callers: the inventory controller's list branch and the registered workflow service's `list`. Both run after the scope check.
  - The Requestor's selectors and the agent's pickers use other functions and never carry it (F-W8).
- **`GET /v1/request_field_suggestions?field=division|businessUnit&q=`** returns at most eight distinct trimmed values containing `q`, case-insensitively, alphabetical, with the oldest request's casing kept.
  - A human Security Analyst reads every request but another person's draft.
  - Anyone else reads only the requests they raised.
  - The service identity is 403.
- **The contract chain:**
  - five routes in the new `routes/reference-usage.ts`, on `idambox-keycloak`;
  - `.api.03` on each of the four Administration details Functions (human-only, so `HUMAN_ANALYST_ONLY_OPERATIONS` 69 → 73, with its history line);
  - `function.risk_assessment_requests.field_suggestions_api` with `.api.01`, granted to Requestor and Security Analyst, its name in note 19;
  - the five literals in `SERVICE_IDENTITY_REFUSED_OPERATIONS` and both matrix mirrors;
  - five paths and ten components, and the four records' optional `usage`;
  - before-images: four catalogue Functions and four record schemas, with the strip's pins extended;
  - the inventory regenerated, and lms's served count 190 → 195 (settings 133). The pilot carries these values to lms.

  129 and both digests hold.
- **The matrix:** five rows. The usage reads follow `humanAnalystOnly(200)`; the suggestions follow `everyPerson(200)`.
- **The web:** `administration-schema.ts` parses `usage` on list and detail rows (the detail shares the record schema) and the four usage payloads (`referenceUsagePayloadSchemas`).

## Commits

- `ddb8ce89` feat(20-12): show where each reference record is used, count it on the administration lists, and suggest request divisions and business units
- `5d142754` fix(20-12): accept a record's optional usage on the administration detail read and count the four usage FunctionApis
- `d376a0e8` fix(20-12): give the usage reads the administration scope their handlers assert
- `016549b1` fix(20-12): keep the oldest request's casing for a suggested value

## Validation (targeted)

- **Strapi, targeted, at `ddb8ce89`:** 473 tests, 466 passed, 7 failed. The selection: reference-usage.integration, request-suggestions.integration, administration.integration, active-risk-readers.unit, served-operations.integration, authorization-matrix.integration, authorization-policy.unit, contract-catalogue.integration, lms-transport-identity.unit, lms-transport-contract.unit and iam-write-discipline.unit.
  - All seven failures had one cause. The usage routes lacked the `requireAnalystAdministrationScope` policy config their handlers' scope check reads, so Bob was refused.
  - Fixed in `d376a0e8`, with the inventory regenerated.
- **Strapi, guard list, at `ddb8ce89`:** 1,941 tests, 1,925 passed, 4 failed (the same cause), 12 skipped, 35.5 min.
- **Strapi at `d376a0e8`:** reference-usage.integration, request-suggestions.integration, authorization-matrix.integration and served-operations.integration: 279 of 280 passed. The suggestions test kept the newest casing, because the scan read in documentId order. Fixed in `016549b1` (oldest first): 1/1.
- **Web:**
  - administration, contract-response-parity and api: 458/458 at `5d142754`, after the detail parser accepted the shared record's optional `usage` and the Phase 6 FunctionApi count moved 36 → 40;
  - typecheck clean, style check 0 violations.
- **E-1 at `016549b1`:** the performance spec passed 16, and all 13 routes are within their limits:
  - `/app/admin/controls`: 264,852;
  - the Risks route: 299,400 (floor 299,850);
  - `/app/risks`: 296,742;
  - `/app/risks/{id}`: 270,663;
  - requests: 283,057;
  - `/app`: 234,361;
  - the editor: 412,767;
  - import: 259,375;
  - the participant detail: 283,655, and its history 241,481;
  - risk-exposure: 272,519;
  - notifications: 245,389.
- **Form 17:** `FORM17_OK`.
- **Not run in full:** the Strapi suite and Playwright.

## Deviations

1. **One feature commit for the three tasks, and no RED commits.**
2. **The list counts are read per row** (at most 100 rows a page, one register count each, and one queue count for systems and assets), each through the register's and the queue's repositories. The plan's one grouped query per page would be a parallel join. Equality by construction was kept over the single query.
3. **The control's `controlImplementationsByStatus`** counts the open risks holding the control that have a mitigation control of each status (the register's `control=&mitigationStatus=&state=open`), so each figure equals the register list it opens. The name keeps the plan's.
4. **The UI-SPEC's `impactedSystem` link parameter** maps to the register's existing `system` and `asset` parameters, as the plan records.
