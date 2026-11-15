# LMS Tutor marking queue

Status: approved for Phase 7; dependent plans may implement exactly this record
Operator approval: approved — vanbui — 2026-11-13
Approval note: approved in session by the operator.
Affected workstreams: csrm, lms
Approval batch: 07-07; review together with lms-writing-feedback-request.md, lms-writing-feedback-runner.md, lms-writing-feedback-provider.md and lms-writing-feedback-completion.md.

## Problem and existing-contract proof

G7-01: `serveWritingReads(host, ctx, action)` in `apps/backend/src/lms/writing/reads.ts` lists scoped submissions, including drafts and released records. `LMS_INPUTS["lms/list-writing-submissions"]` in `http/schemas.ts` accepts only page, pageSize and classId. Student and Tutor branches can union. Filtering a fetched page cannot produce an accurate queue or total. Counts in `writing/feedback-jobs.ts` are already full scoped aggregates of SUBMITTED work; unreleased includes saved, unpublished marking.

This proposal follows P7-05/P7-20 and UI7 queue states: add one literal server filter; retain the unavailable-queue state until implemented. G7-10 remains closed through the existing unavailable-knowledge-point-name/table presentation; there is no labels record.

## Exact paths and before/after contract

Existing operation: `GET /v1/lms/writing_submissions`, operationId `lms/list-writing-submissions`, server `/api`, wire `GET /api/v1/lms/writing_submissions`. Keep the existing route, bearer, policy order, catalogue grant and operation descriptor.

Add one optional query property to this operation only:

```json
{"name":"queue","in":"query","required":false,"schema":{"type":"string","enum":["awaiting-marking"]}}
```

The backend closed query object gains the same property in `LMS_INPUTS`; additionalProperties stays false. Absence preserves today's mixed list. Unknown, blank, array, repeated or alternative queue values refuse with 400 ValidationError. No search, status, sort, homework or release parameter is added. Preserve page default/minimum 1, pageSize default 25/minimum 1/maximum 100 and classId pattern `^[a-z0-9]{24}$`. A body is still forbidden.

For queue mode require an admitted explicit LMS Tutor FunctionAPI for this GET and freshly resolve Tutor class membership. Recompute collection scope using only the Tutor branch; never reuse the Student/Tutor union. Before count and page intersect:

1. An intact submission → writingHomework → module → lmsClass chain in current tutorClassIds, optionally restricted by classId.
2. submissionStatus exactly SUBMITTED.
3. NOT(published is true AND releasedAt is non-null). Express the complement with explicit null-safe branches (published false/null OR releasedAt null); SQL three-valued negation must not accidentally discard missing release times. Persisted datetime columns cannot contain the projector's empty-string sentinel.
4. Exclude the caller's own submission from queue mode, even in a class they tutor. This unattended fail-closed choice follows P7-11 and the owner-first projection: self-marking rows must not appear actionable or inflate its total.

Recheck each returned row through the Tutor detail rule and retain the recursive owner-first projector. A Student-only caller supplying queue gets 403, with no data/count leakage; a valid Tutor selecting an unlinked class gets a scoped empty page, never that class's rows. Maintain `lmsStableOrder()` (documentId ascending), overflow-safe offsets and identical filters for both queries. No page scan or client filtering.

Response remains HTTP 200 `LmsListWritingSubmissionsResponse`: `{data:[...],meta:{pagination:{page,pageSize,pageCount,total}}}`. Its existing item alternatives `LmsWritingSubmissionSafe`, `LmsWritingSubmissionReleasedSafe`, `LmsWritingSubmissionTutorSafe` and their recursive field allowlists remain unchanged. Do not make currently optional schema properties required. Update the operation description/x-lms-scope documentation to describe the conditional Tutor branch without changing its default branches. `GET /writing_submissions/counts`, `LmsGetWritingSubmissionCountsResponse` and `{submitted,unreleased,released}` stay unchanged; queue totals can differ from counts for a self-owning Tutor and must not be relabelled as the same population.

Future implementation paths:

- `docs/references/specification.json`: this GET parameter and conditional-scope description only.
- `apps/backend/src/lms/http/schemas.ts`: `LMS_INPUTS` snapshot for this GET; preserve `LMS_SCHEMAS` response definitions.
- `apps/backend/src/lms/writing/reads.ts`: conditional fresh Tutor scope and database predicates.
- `apps/backend/tests/lms-transport-contract.unit.test.ts`, `apps/backend/tests/lms-endpoints-writing-tutor.integration.test.ts`.
- `apps/backend/tests/lms-writing-queue.integration.test.ts` (proposed new file in 07-08).
- `apps/lms/src/lib/api/generated/schema.d.ts` and `apps/csrm/src/lib/api/generated/schema.d.ts`: regenerate through each application's existing api:generate script; no handwritten declarations.

Read-only compatibility consumers: `apps/backend/src/lms/scope/operations.ts`, `scope/predicates.ts`, `scope/projection.ts`, `scope/membership.ts`, `scope/filters.ts`, `apps/backend/src/api/lms-writing-submission/routes/tutor-writing.ts`, `docs/references/served-operations.json`, `apps/backend/src/bootstrap/idambox-lms-role-function-api-catalogue.json`, `scripts/lms/check-phase4-contract.mjs`. No new operation, grant, content type, field, JDL entity or migration is proposed.

## Compatibility and batch dependencies

Default Student/Tutor reads and all CSRM behavior remain unchanged. Current counts are not redefined to AI-pending, unreviewed or overdue. The self-exclusion above is queue-only and does not narrow ordinary reads. No identity startup change belongs to this record.

The feedback records use one coherent contract: strict `{data:{}}` or terminal retry `{data:{retryOfJobId:<24 lowercase alphanumeric>}}`; a committed new opaque intent returns 202, reconciliation 200, with only `{data:{documentId,status,createdAt,completedAt}}`. Statuses are pending/processing/completed/cancelled/dead-letter; no public intent, generation, payload or lease. Empty replay reconciles active/completed; terminal requires explicit retry, whose successor records private retriedFromJobId; reset clears the link and a fresh empty request creates a new intent. All three validated aiDraft fields and `complete(authority,trx)` commit together. Queue delivery does not itself enable feedback admission.

## Tests

Preparation is documentation-only: check required sections, one pending approval line and exactly the five permitted new paths. No product suite is run or claimed passing here.

After separate approval, run the backend's grading:build, maintenance-switch refusal, source tsc and tests/tsconfig.json compilation in that order. Run the compiled queue and Tutor endpoint suites above with node --test, --test-concurrency=1 and --test-timeout=600000. Include existing `lms-authorization-matrix.integration.test.ts`, `authorization-matrix.integration.test.ts`, `lms-policy-isolation.integration.test.ts`, `served-operations.integration.test.ts`, `contract-catalogue.integration.test.ts`, `lms-transport-contract.unit.test.ts`, and the Phase 4 contract checker/tests unchanged except narrowly reviewed additive expectations.

Assertions: submitted/unreleased versus draft/released and inconsistent release metadata; more than 100 rows, empty/out-of-range pages, deterministic ties, class filter, fresh removal, two Students, Tutor-only, enrolled Tutor with unrelated own work, self-owned work, dual Tutor/CSRM Analyst, foreign/inactive/disabled/cross-application callers; strict repeated/unknown query rejection. Ordinary no-queue reads must match before behavior. Verify scope before count/page and no denied-request mutations or audits. Real Strapi evidence is required, not only a UI stand-in.

Regenerate both clients, run both api:check scripts, CSRM typecheck and the reached unchanged transport units. Follow P7-22 changed/reached selection for downstream LMS queue service/browser checks; no measured shared provider/runner path changes here, so this record alone does not require their performance run. Full backend/E2E suites remain milestone/operator work.

## Rollback

Disable the opt-in queue consumer first; show the unavailable state. Remove only queue query handling, predicate and its spec/snapshot entry together, then regenerate both clients. Preserve default list/count semantics, routes/grants, memberships and records. Rerun the selected compatibility checks. Do not unregister types, drop tables, delete submissions or revert unrelated changes. Feedback admission and worker rollback follow their own records.

## Execution condition

This record is an unapproved proposal. 07-07 stops at Task 3 with all five records pending; no manifest, verifier, product code, install, planning-state update or commit is part of preparation. A later implementation must first verify attributable operator approval and reconcile any uncovered path/behavior with its owning plan; unattended decisions grant no approval.
