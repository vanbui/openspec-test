---
phase: 22-admin-role-and-configurable-lists
plan: 09
subsystem: backend
status: complete
tags: [strapi, administration, risk-type-retirement, status-filter, ai-library, risk-table, risk-import, ai-proposals, owner-read, decision-review, node-test, vitest]

requires:
  - phase: 22-08
    provides: "referenceChangeEntries (retired and reinstated rows for Risk Types); isActive on Administration reads"
  - phase: 22-04
    provides: "role.admin, requireAdminScope, ADMIN_ONLY_OPERATIONS, the matrix admin actor, function.administration.risk_types_manage_api .api.01 to .api.06"
  - phase: 22-03
    provides: "RISK_TYPE_RETIRED in CONFLICT_REASONS and both specification enums; AssessmentWorkflowErrorResponse imaged whole; PHASE22_CONTRACT_DELTA"
  - phase: 22-26
    provides: "the whole before-images of OwnerRiskDetail and RiskDetail; reviewerPart and reviewerName"
provides:
  - "POST /api/v1/risk_types/{riskTypeId}/retire and /reinstate (Admin only, function.administration.risk_types_manage_api.api.07 and .api.08), one retired or reinstated change row per act, none for a no-op"
  - "the Risk Type Administration list's status filter (active, retired, all) with meta.statusCounts { active, retired }"
  - "an active-only picker (GET /api/v1/risk_types with no query) and an active-only AI library (assessment-context-loader)"
  - "409 RISK_TYPE_RETIRED with details.riskTypeId on risk create and update, bulk risk changes and AI proposal acceptance; the risk import's RISK_TYPE_RETIRED row issue"
  - "the owner read's category, riskType { id, name, isActive } and mitigationControls; earlierReviews and earlierReviewCount on both decision reviews; both web strict parsers"
affects: [22-10, 22-11, 22-12, 22-20, 22-22]

actuals:
  tokens: 47600
  tasks: 4
  commits: 10

tech-stack:
  added: []
  patterns:
    - "A retired reference value is refused only as a new choice: a write naming the value the record already holds is no change"
    - "A refusal reason that names a record carries its id in details, served by each controller through one details reader (riskTypeRetiredDetails)"

key-files:
  created:
    - apps/backend/src/api/csrm-administration/routes/risk-type-retirement.ts
    - apps/backend/tests/risk-type-retirement.integration.test.ts
    - .planning/workstreams/csrm/phases/22-admin-role-and-configurable-lists/22-09-SUMMARY.md
  modified:
    - apps/backend/src/api/csrm-administration/operations.ts
    - apps/backend/src/api/csrm-administration/controllers/csrm-administration.ts
    - apps/backend/src/api/csrm-administration/services/administration-workflow.ts
    - apps/backend/src/api/csrm-administration/services/administration-query.ts
    - apps/backend/src/api/csrm-administration/services/administration-repository.ts
    - apps/backend/src/api/csrm-risk/services/risk-workflow.ts
    - apps/backend/src/api/csrm-risk/controllers/csrm-risk.ts
    - apps/backend/src/api/csrm-assessment/controllers/risk-table.ts
    - apps/backend/src/api/csrm-assessment/controllers/csrm-assessment.ts
    - apps/backend/src/api/csrm-assessment/services/risk-import-workflow.ts
    - apps/backend/src/csrm/risk-table/risk-changes.ts
    - apps/backend/src/csrm/risk-table/risk-import.ts
    - apps/backend/src/csrm/ai/assessment-context-loader.ts
    - apps/backend/src/csrm/ai/risk-proposals/risk-proposal-decisions.ts
    - apps/backend/src/csrm/treatment/owner-risk-read.ts
    - apps/backend/src/policies/csrm-authorization.ts
    - apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json
    - docs/references/idambox-csrm-role-function-api-catalogue.json
    - docs/references/served-operations.json
    - docs/references/specification.json
    - apps/csrm/src/lib/api/generated/schema.d.ts
    - apps/csrm/src/features/administration/administration-schema.ts
    - apps/csrm/src/features/risks/risk-post-release-schema.ts
    - apps/csrm/src/features/treatment/treatment-schema.ts
    - apps/backend/tests/fixtures/authorization-matrix.ts
    - apps/backend/tests/fixtures/phase22-contract-before.json
    - apps/backend/tests/contract-catalogue.integration.test.ts
    - apps/backend/tests/lms-transport-identity.unit.test.ts
    - apps/backend/tests/authorization.integration.test.ts
    - apps/backend/tests/administration-admin-role.integration.test.ts
    - apps/backend/tests/authorization-policy.unit.test.ts
    - apps/backend/tests/assessment-context.integration.test.ts
    - apps/backend/tests/risk-proposal-decisions.integration.test.ts
    - apps/backend/tests/my-risks.integration.test.ts
    - apps/backend/tests/decision-review.integration.test.ts
    - apps/csrm/src/features/administration/administration-schema.test.ts
    - apps/csrm/src/features/administration/administration-service.test.ts
    - apps/csrm/src/features/contract-operation-chain.test.ts
    - apps/csrm/src/features/treatment/owner-risk-view.test.tsx
    - apps/csrm/src/features/risks/post-release/post-release-panel.test.tsx
    - apps/csrm/src/features/risks/post-release/residual-review-sheet.test.tsx

key-decisions:
  - "RISK_TYPE_RETIRED carries details.riskTypeId on every refusing path, inside 22-03's AssessmentWorkflowErrorResponse image (pending the pilot)"
  - "The status filter joins the canonical Administration query (q, sort, page, pageSize still required); meta.statusCounts counts what the search finds whatever status is shown (pending the pilot)"
  - "A stored null isActive reads as active in the filter, the picker and the AI library (pending the pilot)"
  - "The import reads the retired types at the preview and rejects the row; a type retired between preview and commit refuses the commit through the bulk core's 409 (pending the pilot)"
  - "Earlier reviews whose outcome, part or time do not read are left out of the list but counted (pending the pilot)"

requirements-completed: [ADMIN-07]

duration: 125min
completed: 2026-12-06
---

# Phase 22 Plan 09: Risk Type retirement, its refusals, the active library and the owner read's facts Summary

**The Admin retires and reinstates Risk Types as their own acts; a retired type stays on every risk that holds it and in Administration under a status filter, but no write path, human or AI, can newly choose it, and the AI is offered the active library only. The owner read also gains the risk's category, Risk Type and mitigation controls, and both decision reviews their earlier reviews.**

## Performance

- **Duration:** about 125 minutes, most of it five background verify runs (about 15 to 17 minutes each)
- **Started:** 2026-12-06T02:30Z (first commit 13:59 +11:00)
- **Completed:** 2026-12-06
- **Tasks:** 4 of 4
- **Files modified:** 43 (1,753 insertions, 50 deletions), plus this summary

## Accomplishments

- **Retire and reinstate (Task 1).** `retireRiskType` and `reinstateRiskType` in `CSRM_ADMINISTRATION_OPERATIONS`, served by `routes/risk-type-retirement.ts` (`idambox-keycloak`, `global::csrm-app-enabled`, then `global::csrm-authorization` with `requireAdminScope: true`). The body is empty (absent or `{}`); anything else is 400; a missing type 404. The act and its one `retired` or `reinstated` row (22-08's `referenceChangeEntries`) share one `repository.transaction`, serialized with the kind's other writes; a no-op answers 200 with no row. Both literals join `ADMIN_ONLY_OPERATIONS` (so `SERVICE_IDENTITY_REFUSED_OPERATIONS` refuses the service identity) and the matrix mirror; FunctionApis `.api.07` (Retire Risk Type) and `.api.08` (Reinstate Risk Type) in both catalogue copies (`cmp`-equal).
- **The risk workflow's refusal (Task 1).** Create and the inner update refuse 409 `RISK_TYPE_RETIRED` (`details.riskTypeId`) when the written `riskType` differs from the stored one and is retired; naming the held type again saves.
- **Status filter, picker and library (Task 2).** `parseAdministrationQuery` takes `status` (`active`, `retired`, `all`; default `all`) for Risk Types only; the repository filters `is_active`; `listAdministration` serves `meta.statusCounts` for Risk Types. The picker (`listRiskTypeDocuments`) and the AI context loader read active types only.
- **Every other write path (Task 3).** `risk-changes.ts` refuses the whole act under the request lock (`assertNoRetiredRiskTypeChosen`); `risk-import.ts` rejects a row newly choosing a retired type with the issue `RISK_TYPE_RETIRED`, so `risk-import-workflow.ts` never applies it; `risk-proposal-decisions.ts` refuses accepting a proposal whose named type is retired. The risk table and AI decision handlers serve `details.riskTypeId`.
- **Owner facts and earlier reviews (Task 4).** `projectOwnerRiskFacts` serves `category`, `riskType: { id, name, isActive } | null` and `mitigationControls` (one per control implementation: `{ id, control: { id, label }, controlOwner, status, implementationDueDate, implementedDate }`, ordered by label; no effectiveness, evidence or review date). `projectDecisionReview` serves `earlierReviews` (newest first, at most 50) and `earlierReviewCount` on both reads. The web's strict parsers accept the keys; nothing renders them yet (22-22).

## Task Commits

1. **Task 1 (tracer): retire, reinstate and the risk write refusal**: `364d6bea6` (test, RED), `bd836ef77` (feat, GREEN; served non-SCIM 200 to 202)
2. **Task 2: status filter, picker and AI library**: `35a833935` (test, RED), `2b0c15bc1` (feat, GREEN)
3. **Task 3: bulk, import and AI acceptance refusals**: `20ad10371` (test, RED), `d0501fe86` (feat, GREEN), `b58e33235` (fix, verify run 1)
4. **Task 4: owner facts and earlier reviews**: `68cc2e1fb` (test, RED), `fc3e77548` (feat, GREEN)

The RED runs:
- **Task 1:** the three retirement cases failed with 405 (no route yet).
- **Task 2:** web 1 failed, 20 passed (`Unrecognized key: "statusCounts"`); backend 2 of 12 failed (`A_RETIRED_TYPE_OFFERED_TO_THE_AI`, `THE_ADMIN_LIST_DEFAULT_COUNTS`).
- **Task 3:** 3 of 7 failed (the bulk and AI refusals lacked `riskTypeId`; the import preview had no rejected rows).
- **Task 4:** web 2 failed, 45 passed; backend 3 of 3 failed (`CATEGORY`, `owner_COUNT`, `owner_NONE`).

## Verification

| Verify | Recorded exit | Log | Web | Targeted node --test | Static guards |
| --- | --- | --- | --- | --- | --- |
| Task 1 | `EXIT=0` | exec09/verify-t1.log | 8 files, 528 passed | 394 passed, 0 failed | 2,055: 2,043 passed, 0 failed, 12 skipped |
| Task 2 | `EXIT=0` | exec09/verify-t2.log | 7 files, 519 passed | 151 passed, 0 failed | 2,055: 2,043 passed, 0 failed, 12 skipped |
| Task 3, run 1 | `EXIT=1` | exec09/verify-t3-attempt1.log | n/a | 118 passed, 0 failed | 2,055: 2,042 passed, 1 failed, 12 skipped |
| Task 3, run 2 | `EXIT=0` | exec09/verify-t3.log | n/a | 118 passed, 0 failed | 2,055: 2,043 passed, 0 failed, 12 skipped |
| Task 4 | `EXIT=0` | exec09/verify-t4.log | 36 files, 1,476 passed | 111 passed, 0 failed | 2,055: 2,043 passed, 0 failed, 12 skipped |

The logs are under `/private/tmp/claude-501/s/247669947511/scratchpad/worker22/exec09/`.

- **Task 3 run 1** failed `contest-rules.unit`'s TS-02 guard: the AI decisions module's pinned import bindings from `risk-workflow.ts` gained `riskTypeRetired`. `b58e33235` builds the same refusal from `AssessmentWorkflowError` (already imported) instead (fix attempt 1 of 3).
- **Task 4's verify** also ran form 17's `lms-fixed-inputs` and `e2e-helpers` groups from the frozen gate; both passed.
- A separate run of the tests Task 1 touched beyond its verify (`authorization.integration`, `administration-admin-role.integration`, `catalogue-reseed.integration`): 43 passed, 0 failed (exec09/t1-extra.log).
- **Before every run,** nothing listened on 1337 or 3000.

**Counts.** lms's non-SCIM served figure read 200 before this plan and 202 after `bd836ef77` (Task 1's GREEN, with `served-operations.json` and the two matrix rows); lms's settings stay 133; the human-only literal and `authorization-matrix.integration.test.ts` are unchanged. Bearer 129 and both digests are unchanged.

## Before-image decisions

- **Task 1:** no image. The two paths and FunctionApis are delta keys; the Risk Type manage Function is Phase 22's own; `AssessmentWorkflowErrorResponse.details.riskTypeId` sits inside 22-03's whole image.
- **Task 2:** two images from `PHASE_22_BASE`, listed in `PHASE22_CONTRACT_IMAGES`: `/paths/~1v1~1risk_types/get/parameters` (after `tags`) and `/components/schemas/RiskTypesAdministrationListResponse` (after `RiskTypesAdministrationUpdateInput`). The shared `AdministrationListMeta` is untouched: the Risk Type list's meta is now inline.
- **Task 4:** no image. `EarlierDecisionReview` and `OwnerMitigationControl` are delta schemas; `OwnerRiskDetail` and `RiskDetail` keep 22-26's one whole image each, unchanged, and the delta's Task 4 comment says so.

## Deviations from Plan

**[Rule 3] Files outside `files_modified`:**
- `api/csrm-risk/controllers/csrm-risk.ts`: serves `details.riskTypeId` (Task 1) and lets the canonical Administration query carry `status` (Task 2).
- `api/csrm-assessment/controllers/risk-table.ts` and `csrm-assessment.ts` (the AI decisions handler): serve `details.riskTypeId` (Task 3).
- `authorization.integration.test.ts` (Administration operations 36 to 38, the retirement router in its inventory), `administration-admin-role.integration.test.ts` (the Admin's 42 reference operations), `authorization-policy.unit.test.ts` (the retirement URLs' automation sentence).
- `contract-operation-chain.test.ts` (import roleIds `role.admin` only, stale since 22-04) and `administration-service.test.ts` (FunctionApi count 24 + 12 + 4 + 2).

**[Rule 1] Task 3 verify run 1:** the contest guard's pinned imports; fixed in `b58e33235`.

**Planned but unchanged:** `decision-review.test.tsx` and `owner-risk-page.test.tsx`. Their fixtures are component props or a mocked service, not schema-typed decision reviews, so they need no new key; 22-22 extends them when it renders.

## Executor decisions pending the pilot's confirmation

1. Retire and reinstate sit in `CSRM_ADMINISTRATION_OPERATIONS`; `authorization.integration`'s Administration count moves 36 to 38 with the retirement router in its route inventory.
2. `RISK_TYPE_RETIRED` carries `details.riskTypeId` on all four refusing paths (risk create and update, bulk, AI acceptance), inside 22-03's `AssessmentWorkflowErrorResponse` image. The 409 descriptions of `risk_changes` and `ai_proposal_decisions` are not reworded.
3. The retire and reinstate body is empty: absent or `{}` is accepted, any field or an array 400 (`requestBody` required, `maxProperties: 0`).
4. The matrix's admin 200 retires the seeded `unchanged` Risk Type and the next row (reinstate) reverts it; the matrix has no per-row teardown hook.
5. The Risk Type manage Function's description is unchanged (22-04's regrant test pins it).
6. `riskTypeRetired` is a factory, not a subclass (`risk-workflow.ts` and `assessment-workflow.ts` import each other).
7. A stored null `isActive` reads as active in the status filter, the picker and the AI library.
8. `status` joins the canonical Administration query: q, sort, page and pageSize stay required, so `?status=retired` alone is 400 like any non-canonical query; `all` adds no filter; other kinds refuse `status`.
9. `meta.statusCounts` counts the active and retired types the search finds, whatever status is shown. It is required in the spec's (now inline) Risk Type list meta and optional in the web parser, so picker-shaped and older payloads parse.
10. The picker still serves no `isActive`; it lists active types only.
11. Bulk checks retired types after the cell validation (a 400 `RISK_CHANGES_INVALID` comes first) and names the first newly chosen retired type in the record's order.
12. The import preview reads every retired type (bounded at 65,536) into `RiskImportAssessment.retiredRiskTypeIds`; the row issue is `RISK_TYPE_RETIRED` on the `Risk type` column. A type retired between preview and commit refuses the whole commit with the bulk core's 409 `RISK_TYPE_RETIRED`, not `RISK_IMPORT_DRIFTED`.
13. The AI acceptance refusal is built in `risk-proposal-decisions.ts` from `AssessmentWorkflowError` with the factory's message and shape, because contest-rules TS-02 pins that module's risk-workflow imports.
14. `mitigationControls` are ordered by control label (en-AU), then id; the label follows 10-UI-SPEC §16.1 server-side (the web's `controlLabel` rule); an unknown stored status serves null.
15. Earlier reviews whose outcome, part or time do not read are left out of the list but counted; `rationale` is nullable; `earlierReviewCount` is every `decision-reviewed` row but the latest.
16. `EarlierDecisionReview` and `OwnerMitigationControl` are named schemas (delta keys) rather than inline objects, so both decision reviews share one entry shape.

## Identifiers that differ from the plan

The plan names none beyond the operations, which match (`retireRiskType`, `reinstateRiskType`). New: `riskTypeRetired` and `riskTypeRetiredDetails` (`risk-workflow.ts`), `RISK_TYPE_STATUSES` (`administration-query.ts`), `assertNoRetiredRiskTypeChosen` (`risk-changes.ts`), `retiredRiskTypeIds` and `loadRetiredRiskTypeIds` (import), `projectOwnerRiskFacts`, `EarlierDecisionReview`, `OwnerMitigationControl` and `EARLIER_REVIEWS_LIMIT` (`owner-risk-read.ts`).

## Known Stubs

None. The new read keys are parsed but not rendered on the web by design: 22-22 renders them (22-UI-SPEC pilot amendments 2 and 3).

## Next Phase Readiness

- 22-22 can render the owner facts and `Earlier reviews ({k})` from the parsed keys.
- The Administration UI can offer the status filter and retire/reinstate through `status`, `meta.statusCounts` and the two operations.
- Not edited: STATE.md, ROADMAP.md, REQUIREMENTS.md, `.env.example`, `22-gate-static.sh` and the allow-list.

## Self-Check: PASSED

The created files (the retirement route, the retirement test and this summary) exist, and the nine task commits (364d6bea6, bd836ef77, 35a833935, 2b0c15bc1, 20ad10371, d0501fe86, b58e33235, 68cc2e1fb, fc3e77548) are in the history.
