---
phase: 22-admin-role-and-configurable-lists
plan: 10
subsystem: backend
status: complete
tags: [strapi, configuration, request-lists, divisions, business-units, change-log, seed, playwright, node-test]

requires:
  - phase: 22-02
    provides: "checkRequestListValues, normaliseListLabel, listLabelKey, findLabelClash, retireDivisionCascade, reinstateDivisionCascade, movePosition"
  - phase: 22-03
    provides: "CsrmDivision and CsrmBusinessUnit (no core router); the four list reasons in CONFLICT_REASONS; PHASE22_CONTRACT_DELTA"
  - phase: 22-04
    provides: "role.admin, requireAdminScope, ADMIN_ONLY_OPERATIONS, the matrix's admin actor, design note 21"
  - phase: 22-05
    provides: "writeConfigurationChanges (area request-lists)"
  - phase: 22-09
    provides: "the served-count and policy-literal forms; non-SCIM served 202"
provides:
  - "CSRM_REQUEST_LIST_OPERATIONS; routes/controllers/services request-lists.ts in api/csrm-division (ten operations)"
  - "function.configuration.request_lists_api (role.admin only) with nine FunctionApis; the form metadata served through the Requestor birthright"
  - "The request field rule in the request controller and the three preparation functions (DIVISION_NOT_ON_LIST / BUSINESS_UNIT_NOT_ON_LIST with details.field)"
  - "seedRequestLists, SEED_REQUEST_LIST_PAIRS, BROWSER_REQUEST_LIST_PAIRS; the bootstrap call and the seed-plan line"
affects: [22-11, 22-12, 22-20, 22-25, 22-29]

actuals:
  tokens: 58491
  tasks: 3
  commits: 7

tech-stack:
  added: []
  patterns:
    - "List acts in one strapi.db.transaction behind an in-process queue, the division rows locked forUpdate; multi-row acts share one batchId"
    - "Requests read the lists without a lock before their own request lock (no lock cycle)"

key-files:
  created:
    - apps/backend/src/api/csrm-division/operations.ts
    - apps/backend/src/api/csrm-division/routes/request-lists.ts
    - apps/backend/src/api/csrm-division/controllers/request-lists.ts
    - apps/backend/src/api/csrm-division/services/request-lists.ts
    - apps/backend/src/bootstrap/seed-request-lists.ts
    - apps/backend/tests/configuration-lists.integration.test.ts
    - apps/backend/tests/request-lists-seed.integration.test.ts
  modified:
    - apps/backend/src/api/csrm-assessment-request/controllers/csrm-assessment-request.ts
    - apps/backend/src/api/csrm-assessment-request/services/request-workflow.ts
    - apps/backend/src/policies/csrm-authorization.ts
    - apps/backend/src/bootstrap/seed-request-details.ts
    - apps/backend/src/bootstrap/seed-plan.ts
    - apps/backend/src/index.ts
    - docs/references/specification.json
    - docs/references/idambox-csrm-role-function-api-catalogue.json
    - apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json
    - docs/references/served-operations.json
    - apps/csrm/src/lib/api/generated/schema.d.ts
    - apps/csrm/e2e/post-release-tracking.spec.ts

key-decisions:
  - "Every list id and path parameter is the entry's documentId (plan decision)"
  - "A rename to the label the entry holds is 200 with no row; any other rename of an entry a request holds is 409 LIST_LABEL_IN_USE, case-only renames included"
  - "Retire closes the gap among active siblings without a row; reinstate appends at the end and records the position"
  - "The seed is create-only by label key, so a seeded label the Admin renamed is listed again on the next development boot"

requirements-completed: [ADMIN-07]

duration: about 2 h 50 min
completed: 2026-12-06
---

# Phase 22 Plan 10: Request lists the Admin keeps Summary

**The Admin now keeps the division and business unit lists through ten operations in `api/csrm-division`.** Every list act writes its change rows in the same transaction. Every active user reads the lists through the form metadata. A request takes a new division or business unit only from the lists, as the list's label, while a recorded value saves unchanged. A create-only development seed keeps every development and browser journey on listed values, and the full Playwright run passed with an empty allow-list.

## Performance

- **Duration:** about 2 hours 50 minutes, most of it the three background verifies (about 14, 14 and 75 minutes)
- **Completed:** 2026-12-06
- **Tasks:** 3 of 3
- **Files:** 27 changed (7 created)

## Accomplishments

- **Lists (Admin only).**
  - `GET/POST /api/v1/divisions` and `PATCH /api/v1/divisions/{divisionId}`, with retire and reinstate.
  - `POST /api/v1/divisions/{divisionId}/business_units` and `PATCH /api/v1/business_units/{businessUnitId}`, with retire and reinstate.
  - Each operation is a literal in `ADMIN_ONLY_OPERATIONS`, so the service identity is refused.
  - Every other caller gets 403 before the body is read, and the lists and change log stay unchanged.
- **Acts.** These follow the plan's "Service":
  - **Rename** writes a `renamed` row. It is refused 409 `LIST_LABEL_IN_USE` with `details.usedOn` (counted inside the transaction) or 409 `LIST_LABEL_TAKEN` (by label key; a unit only within its division).
  - **Move** renumbers the active siblings and writes one `moved` row per changed entry, in one batch.
  - **Division retire** carries its active units with it (`retiredWithDivision`). **Division reinstate** restores exactly those units. Both write their rows in one batch.
  - A **repeat retire or reinstate** is 200 with no row.
- **Form metadata.** `GET /api/v1/assessment_requests/form_metadata` is served to every active identity (the service identity included) and serves no other keys.
- **Request rule.** Create, the Requestor's update and the analyst's update all apply `checkRequestListValues`. A refusal is 400 with `details { reason, field }` and stores nothing.
- **Seed.** `seedRequestLists` runs after `seedManagementMetrics` and before `seedLmsData`, and writes no change row. It lists:
  - the ten development pairs;
  - `Phase 21 Metrics › Metrics Office`;
  - `Digital Services › Customer Platforms`, `Corporate › People and Finance` and `PD20 Division › PD20 Unit`.
- **F-W20.** Exactly two lines of `post-release-tracking.spec.ts` changed.

## Task Commits

1. **Task 1 (tracer): lists, create and form metadata, the request rule**: `0a1d7124a` (test, RED), `beb746a7b` (feat, GREEN; served non-SCIM 202 to 206)
2. **Task 2: rename, move, retire, reinstate and the cascade**: `59d9b026b` (test, RED), `e4641ca3c` (feat, GREEN; served non-SCIM 206 to 212)
3. **Task 3: development list seed and F-W20**: `11ff03149` (test, RED), `0bb9bb0da` (feat, GREEN)

RED results:
- **Task 1:** 4 of 4 list tests failed with 405, plus the matrix rows.
- **Task 2:** 12 tests failed: 5 list tests, 6 matrix rows and the matrix inventory. Bob's analyst test passed in RED, because Task 1 had already applied the rule to all three preparation functions, as the plan places it.
- **Task 3:** failed at `tsc -p tests/tsconfig.json` (TS2307 module not found, TS2305 missing export).

## Verification

| Verify | Exit | Targeted Strapi run | Form 6b guards |
| --- | --- | --- | --- |
| Task 1 | `EXIT=0` | 478 tests: 478 passed, 0 failed | 2,059 tests: 2,047 passed, 0 failed, 12 skipped |
| Task 2 | `EXIT=0` | 450 tests: 450 passed, 0 failed | 2,065 tests: 2,053 passed, 0 failed, 12 skipped |
| Task 3 | `EXIT=0` | 38 tests: 38 passed, 0 failed | 2,065 tests: 2,053 passed, 0 failed, 12 skipped |

- **Web, Task 3.** 373 files with 10,580 tests passed. Typecheck, lint and the semantic-style check (0 violations) passed. The contract vitest passed 374 of 374 in Tasks 1 and 2.
- **Form 17.** The `lms-fixed-inputs` and `e2e-helpers` groups passed with exit 0, before the last commit and again inside the verify.
- **Playwright** (form 12, desktop 346 and mobile 79 test lines, empty allow-list): 381 expected, 0 unexpected, 0 flaky, 40 skipped (54.7 minutes). 22-26's changed hint assertion in `review-and-acceptance.spec.ts` ran and passed for the first time.
- **ROUTE_BYTES** (all within limits):

| Route | As | Bytes |
| --- | --- | --- |
| `/app` | Requestor | 239975 |
| `/app` | Security Analyst | 239975 |
| `/app/requests` | Requestor | 272434 |
| `/app/requests/{documentId}` | Requestor | 283378 |
| `/app/review/assessments/{documentId}` | Security Analyst | 414087 |
| `/app/review/assessments/{documentId}/risks` | Security Analyst | 300300 |
| `/app/risks` | Security Analyst | 285947 |
| `/app/risks/{documentId}` | Security Analyst | 274088 |
| `/app/reports/risk-exposure` | Security Analyst | 276209 |
| `/app/assessments/{documentId}` | Requestor | 284900 |
| `/app/my-risks` | Secondary Requestor | 278837 |
| `/app/my-risks/{documentId}` | Secondary Requestor | 286170 |
| `/app/risks?display=heat-map` | Security Analyst | 285947 |
| `/app/reports/cycle-times` | Security Analyst | 276209 |
| `/app/reports/{reportKey}/records` | Security Analyst | 269127 |
| `/app/reports/risk-trend` | Security Analyst | 276209 |
| `/app/reports/ai-assistance` | Security Analyst | 276209 |
| `/app/reports` | Security Analyst | 267227 |

- **Counts.**
  - Served non-SCIM: 202 before this plan, 206 at `beb746a7b`, 212 at `e4641ca3c` (233 served in all).
  - Unserved: 30, then 29.
  - lms settings: 133 (unchanged).
  - Human-analyst-only literal: unchanged.
  - Bearer: 129. Both digests are unchanged.
- **Environment.** Every Strapi and Playwright run started with ports 1337 and 3000 free.

## Deviations from Plan

1. **[Rule 3] `tests/helpers/strapi-http-harness.ts`** (not in files_modified). `seedAdministrationFixtures` gains `requestLists { division, businessUnit }` ("Fixture Matrix Division" and "Fixture Matrix Unit"), because the matrix rows need list ids and the matrix test file must not change.
2. **[Rule 3] `tests/configuration-schema.integration.test.ts`** (not in files_modified). Its `API_ROUTER_MOUNTED_csrm-division` probe expected no routes. It now expects exactly the ten request-list routes, as 22-05 did for its settings.
3. **[Rule 1] `served-operations.integration.test.ts`'s floor.** The floor `unserved.length >= 30` became `>= 29`. Serving the form metadata (the plan's own act) leaves 29 unserved, so the old floor could not hold.
4. **[Rule 1] `contract-catalogue.integration.test.ts`.** The 22-05 settings check required design note 21 to end with its sentence. The plan appends 22-10's sentence after it, so the check now reads `includes`, with the full sentence still required.
5. **Request create answers 200** as built, not 201. The core create route is unchanged.

## Executor decisions pending the pilot's confirmation

1. A rename to the label the entry already holds is 200 with no row. A case-only rename of an entry a request holds is refused `LIST_LABEL_IN_USE`.
2. An update body with both `label` and `position` is `{ path: "", code: "not-allowed" }`. One with neither is `{ path: "", code: "required" }`. A position that is not an integer is `not-integer`, and a negative one is `out-of-range`. Moving a retired entry is `position` `not-allowed`.
3. Retire and reinstate accept no body or `{}`. Any key is `not-allowed`, and a body that is not an object is `{ path: "", code: "not-allowed" }`. The spec marks their bodies optional.
4. Retire closes the gap among the active siblings without a row (the retired entry keeps its stored position).
5. Reinstate appends at the end and records `position` in its row.
   - A division's cascade row for a unit carries `isActive`, `retiredWithDivision` and `position`.
   - A separate unit reinstate adds `retiredWithDivision` only when the mark was set.
6. A `batchId` (randomUUID) is set only when an act writes two or more rows (a move or a cascade).
7. A unit's `created` row carries a `division` field (null to the division's label).
8. Division create, update, retire and reinstate lock every division row, because they check clashes and renumber. Unit acts lock their division's row. An in-process queue serialises acts. There is no physical unique index (as in 22-05 decision 18).
9. Request writes read the lists only when the body names `division` or `businessUnit`. Otherwise the preparation functions get `[]` and never read them (fail-closed default).
10. The service identity reads the form metadata (plan decision). An identity no IdamBox User resolves is 403.
11. The seed is create-only by label key: a seeded label the Admin renamed is listed again at the next development boot. The renamed entry itself is left as it is, and the seed test pins both. New seed entries join the end of the active entries.
12. `SEED_REQUEST_LIST_PAIRS` is derived with exact-string de-duplication in first-seen order.
13. Request create keeps answering 200 (see deviation 5). The core create and update 400 descriptions in the spec are not reworded; `details.field` and `details.usedOn` are added to `AssessmentWorkflowErrorResponse`, which 22-03 imaged whole.
14. The tracer gate did not stop for a human check, per the common brief. Tasks 2 and 3 followed the tracer's `EXIT=0`.

## Known Stubs

None.

## Next Phase Readiness

- 22-11 can wrap `seedRequestLists` in its seed change source. The list seed writes no row of its own.
- 22-29 can narrow the suggestions read. The F-W20 block now names the seeded `PD20 Division`.

## Self-Check: PASSED

- All seven created files exist.
- Commits `0a1d7124a`, `beb746a7b`, `59d9b026b`, `e4641ca3c`, `11ff03149` and `0bb9bb0da` are in `git log`.
- The verify logs end `EXIT=0`, in the scratchpad's `worker22/exec10/`: `verify-t1.log`, `verify-t2.log` and `verify-t3.log`.
