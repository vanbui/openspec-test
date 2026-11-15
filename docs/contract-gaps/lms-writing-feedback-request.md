# LMS writing feedback request and intent

Status: approved for Phase 7; dependent plans may implement exactly this record
Operator approval: approved — vanbui — 2026-11-13
Approval note: approved in session by the operator.
Affected workstreams: csrm, lms
Approval batch: 07-07; review with lms-tutor-marking-queue.md and the runner, provider and completion records in this directory.

## Problem and existing-contract proof

G7-03: `requestWritingFeedback(host, ctx)` in `apps/backend/src/lms/writing/feedback-jobs.ts` validates/admit-checks an explicit Tutor, refreshes class scope, then deliberately throws 503 ServiceUnavailableError without enqueueing. The shared specification's `LmsRequestWritingFeedbackResponse` aliases `LmsError`; x-lms-projection is literally `closed unavailable error after admission/scope; no success/job payload`. Delivering success changes a public contract. `getLatestWritingFeedback` already projects a linked LMS job through `projectForCaller("job",...)` with only documentId/status/createdAt/completedAt.

## Exact paths and before/after schemas

Retain `POST /v1/lms/writing_submissions/{submissionId}/ai_feedback_jobs`, server `/api`, operationId `lms/request-writing-feedback`, wire `/api/v1/lms/writing_submissions/{submissionId}/ai_feedback_jobs`. Keep the existing bearer and app → FunctionAPI → record-scope policies, operation key and grant. submissionId matches `^[a-z0-9]{24}$`; query remains closed and empty.

Amend `LmsRequestWritingFeedbackRequest` only by making data the following mutually exclusive strict alternatives; the outer object still requires data and rejects other keys:

```json
{
  "type":"object","additionalProperties":false,"required":["data"],
  "properties":{"data":{"oneOf":[
    {"type":"object","additionalProperties":false,"properties":{},"required":[]},
    {"type":"object","additionalProperties":false,"required":["retryOfJobId"],
     "properties":{"retryOfJobId":{"type":"string","pattern":"^[a-z0-9]{24}$"}}}
  ]}}
}
```

Replace `LmsRequestWritingFeedbackResponse`'s error alias with this strict success envelope (inline data schema; no new named job entity):

```json
{
  "type":"object","additionalProperties":false,"required":["data"],
  "properties":{"data":{
    "type":"object","additionalProperties":false,
    "required":["documentId","status","createdAt","completedAt"],
    "properties":{
      "documentId":{"type":"string","pattern":"^[a-z0-9]{24}$"},
      "status":{"type":"string","enum":["pending","processing","completed","cancelled","dead-letter"]},
      "createdAt":{"type":"string","format":"date-time"},
      "completedAt":{"type":["string","null"],"format":"date-time"}
    }
  }}
}
```

Return HTTP 202 only after a new intent/enqueue/link transaction commits. Return HTTP 200 for reconciliation of that current intent. Both use exactly this envelope and the existing four-field safe projection, with server UTC strings and null completedAt for active jobs; terminal jobs have a completion time. No public intent/generation/payload/lease/attempt/error/provider/result fields. Refresh the persisted job's documentId/timestamps after enqueue: `StoredJob` from the raw store contains numeric id and operational fields, not documentId or createdAt, so returning it directly is forbidden. The raw store insert also does not supply framework createdAt/updatedAt. For a newly created writing intent only, feedback-intent.ts must initialize those existing timestamp columns in the same transaction using metadata-resolved JOB_UID attributes and database time if they were not supplied by database defaults, then reread them. Do not backfill reconciled jobs, invent a creation time on replay, assume a schema default, or change generic store/IAM behavior. Missing/unparseable persisted identity/times roll back a new request or give safe 503 on reconciliation. Normalize actual database datetime values to UTC strings at this boundary; retain null completedAt. Add both-engine timestamp assertions.

Keep `GET .../ai_feedback_jobs/latest`, operationId `lms/get-latest-writing-feedback`, and its nullable data/no-job semantics. **Observed schema gap and proposed compatibility correction:** the current `LmsGetLatestWritingFeedbackResponse` inline completedAt property permits string only, while the projector can emit null. Widen only that property to `["string","null"]` in spec and snapshot; preserve its existing optional fields, unconstrained status string and all other latest-schema bytes. Runtime still emits the five actual statuses above. This is an explicit proposal, not a claim that the present schema already supports null. It requires reconciliation with 07-15's “latest status schema unchanged” wording before implementation; no planning file is amended here.

Document response entries 200 (reconciled) and 202 (new committed intent) referencing `LmsRequestWritingFeedbackResponse`. Retain existing error entries, add 409 referencing `LmsError`, and replace the POST's unavailable-only x-lms-projection/description with the safe-summary plus staged-availability semantics. `LMS_SCHEMAS` and `LMS_INPUTS["lms/request-writing-feedback"]` in `http/schemas.ts` must exactly mirror these amendments. Do not remove LmsError from actual error responses.

| Failure | Existing envelope / name | Effect |
| --- | --- | --- |
| Malformed id/body, extra fields, mixed retry keys, nonstring or invalid retry id, unexpected/repeated query | 400 LmsError / ValidationError | No enqueue/provider/domain/audit effect |
| Scope, foreign record, inactive/revoked Tutor, owner-first self, wrong application or service identity | 403 LmsError / ForbiddenError | Non-enumerating refusal; no effects |
| Wrong submission state, released metadata, stale/mismatched retry, changed current input identity | 409 LmsError / ConflictError | No replacement or overwrite |
| Missing/invalid prerequisite, provider configuration, unregistered/ineligible/incompletable handler | 503 LmsError / ServiceUnavailableError | Manual marking remains usable; no enqueue |

Preserve missing-credential 401 and existing generic 404 handling. Do not disclose provider exceptions, job internals, validation values or prompt text through error.message/details. No new public failed status or generic job endpoint is introduced.

## Intent, transaction and unattended choices

Use the completion record's coordination for both admission and settlement. Fresh active actor, explicit LMS Tutor graph for this POST, linked Tutor class, non-self Student, intact parents, SUBMITTED state and entirely absent release authority are mandatory. An inconsistent release tuple (any of published true, releasedAt or publishedBy present) refuses new assistance, even though the queue uses the counts-compatible release predicate. Reject missing templates/criteria/tiers/year/type/config before new enqueue; never invent defaults or truncate writing.

| Body/current link | Result under submission coordination |
| --- | --- |
| Empty/no link | Validate complete context; mint a new private random intent, enqueue/link once; 202 |
| Empty/pending or processing | Same valid current input/config identity: return current safe summary 200; do not reset backoff/attempts |
| Empty/completed | Same valid identity: return current safe summary 200; no new work |
| Empty/cancelled or dead-letter | 409; explicit retry is required |
| retryOfJobId equals linked cancelled/dead-letter job | Validate fresh context, create new intent/job with private retriedFromJobId; atomically replace link/clear drafts; 202 |
| retryOfJobId equals the current successor's private retriedFromJobId | Reconcile that successor 200, including after it becomes terminal; do not create a second successor |
| Any other retry, including foreign id, old ancestor, completed predecessor or retry without link | 409, unless record/application authority itself requires 403 |
| Reset has removed link | Old retry discriminator is 409; a fresh explicit empty request can create a new intent |

Unattended choice: reconciliation requires the current canonical identity to remain valid, and never silently refreshes inputs of an existing job. Changed input/config is 409; use reset then a fresh request. Repeat retry reconciliation can return a terminal successor; retrying that successor requires its own documentId. Check authorization before classifying a retry, and never globally look up the supplied id to reveal its existence.

Private payload version 1 is shared verbatim across runner/provider/completion: strict `{submissionDocumentId,actorDocumentId,intent,inputDigest,configDigest,adaptationVersion,schemaVersion,retriedFromJobId?}`. Both document IDs and optional predecessor match `^[a-z0-9]{24}$`; intent is 32 random bytes encoded as 64 lowercase hex characters; digests are SHA-256 lowercase hex; adaptationVersion and schemaVersion are literal 1. Envelope payloadVersion is 1 (not duplicated in JSON). Use dedupeKey `writing-feedback:<submissionDocumentId>:<intent>` (below 255 characters), application lms/type writing-feedback; preserve scopedJobDedupeKey. No essay, template, secret, learner name, provider output or general submission updatedAt in payload. Bind the original requesting actor as userDocumentId; authorized other Tutors may reconcile the same intent without changing its actor. New intent uses the retrying Tutor.

One outer Strapi transaction reserves SQLite writing or PostgreSQL deciding rows, then locks submission before job. Resolve the canonical snapshot; `createJobRunner(...).enqueue(input,trx)` validates the registered handler and forwards to `createJobStore(...).enqueue(input,trx)`. Link aiDraftJob/aiRequestedAt and clear all three old aiDraft fields using the separate single-use request-link capability in that transaction. Set monotonic updatedAt, preserve reviewed/release fields, and return acknowledgement only after commit. Any enqueue/link failure rolls back everything including user/job relation; simultaneous/replayed requests serialize to one intent. Each automatic worker retry retains intent/backoff identity but gets the platform's new claim generation. Availability remains 503 until registration, config, guards and atomic completion are all coherent, including on staged deployments.

## Exact paths

Proposed implementation changes:

- `docs/references/specification.json`; `apps/backend/src/lms/http/schemas.ts`; both `apps/{lms,csrm}/src/lib/api/generated/schema.d.ts` (actual individual paths expanded below).
- `apps/backend/src/lms/writing/feedback-jobs.ts`; `feedback-intent.ts` and `feedback-payload.ts` (the last two are proposed new modules in 07-15/07-13).
- `apps/backend/tests/lms-transport-contract.unit.test.ts`; `apps/backend/tests/lms-endpoints-writing-tutor.integration.test.ts`; proposed `lms-writing-feedback-intent.unit.test.ts`, `lms-writing-feedback-intent.integration.test.ts`, `lms-writing-feedback-request.integration.test.ts` under `apps/backend/tests/`.
- `apps/lms/src/lib/api/generated/schema.d.ts`; `apps/csrm/src/lib/api/generated/schema.d.ts`, regenerated by their existing scripts.
- **Required path reconciliation before implementation:** `apps/backend/src/lms/http/academic.ts` defines `AcademicContext` without status. The controller directly returns the service promise in `apps/backend/src/api/lms-writing-submission/controllers/tutor-writing.ts`. Add a typed status seam to AcademicContext (optional HTTP status property) and have the request service set 202/200 explicitly, or equivalently type the controller's status assignment. These two real files must be added to the owning plan's allowed paths before use; a JSON body alone cannot set HTTP 202. This record proposes that narrow context/service approach, without changing unrelated controllers.

Read-only dependencies: existing Tutor router, `scope/projection.ts`, `scope/operations.ts`, `platform/jobs/store.ts`, `platform/jobs/runner.ts`, `platform/jobs/transitions.ts`, `platform/jobs/database-invariants.ts`, catalogue and served-operation inventory. No route/grant row is added. The completion record owns the new request-link guard; runner/provider records own readiness. No content-type/schema migration.

## Compatibility

Normal strict empty requests remain syntactically valid; their success is a reviewed extension of deliberate unavailability. Existing failures remain safe. The latest completedAt correction adds null acceptance without narrowing its response. Admission still checks explicit grants and fresh record scope; no role or cached read becomes authorization. The completion contract is identical across this batch: all three validated aiDraft fields plus `complete(authority,trx)` commit together, never reviewed/release fields. Provider diagnostics stay private and disabled for writing. No CSRM success/error schema, token, grant or runtime default changes.

## Tests

Preparation runs document assertions only. Future acceptance requires backend build/refusal/source-and-test compilation, then the named request/intent/Tutor/transport suites serially with --test-timeout=600000; real Strapi admission, `authorization-matrix.integration.test.ts`, `lms-authorization-matrix.integration.test.ts`, `lms-policy-isolation.integration.test.ts`, `served-operations.integration.test.ts`, `contract-catalogue.integration.test.ts` and existing writing Student/projection suites.

Assert real HTTP 202 versus 200 (including response status assignment), exact body/schema and LmsError names; all table branches, concurrent empty requests/retries, retry-of-successor/ancestor, reset then stale retry/fresh empty, changed context, staged 503, wrong-app job and original actor revocation. Inject failure between enqueue and link and before commit: zero orphan/partial state. Denied cases have zero provider/job/domain/audit effects. Verify job documentId/timestamp reread and null-safe latest schema against served responses. No payload/generation/provider/error leakage to Students, Tutor acknowledgements, nested/RSC/stream/DOM or logs.

Regenerate both clients with api:generate and run both api:check scripts; include a stale generated-schema negative proof. Keep historical ledgers unchanged and use only narrowly scoped additive expectations in current contract tests. CSRM typecheck and reached unchanged transport tests remain gates. Runner/provider performance and AI gates are mandatory when their shared paths are implemented, as those records specify. No product, engine, browser or provider result is claimed by this preparation.

## Rollback

First close new admission back to 503, then fence outstanding writing work under submission-before-job coordination and drain/shut down writing dispatch safely while preserving eligible IAM. Restore the previous strict empty request/error alias, unavailable metadata and service behavior together; regenerate both clients. Coordinate any rollback of the explicit latest null correction with its consumers. Preserve human marking, default reads, IAM jobs, all content types, tables and records. Do not restore stale links/drafts, reset attempts, delete durable jobs or rewind unrelated revisions. Keep completion guards installed until outstanding leases/results cannot write.

## Execution condition

Only attributable operator review can unlock this proposal and the other records used by dependent implementation. Preparation ends at 07-07 Task 3 with pending lines intact. The two identified plan/path reconciliations are documented here, not silently applied. No code/spec/client/state/dependency change, commit, push, install or provider activation is authorized by preparing this record.
