---
phase: 07-tutor-journeys-and-ai-marking
plan: "13"
workstream: lms
status: complete
requirements: [TUT-03]
tasks_completed: 2
---

# Plan 07-13 execution summary

The `lms/writing-feedback` job handler exists and runs one complete deterministic attempt through the real platform runner: snapshot under coordination, three parallel generators, strict validation, then the 07-12 atomic completion. It is defined and safe to register, but **not registered at startup**; no request path enqueues work yet (request and registration plans follow). TUT-03 stays Pending.

## Delivered

- **`feedback-payload.ts`:** the strict private payload version 1 (identifiers, intent and digests only), its dedupe key, the job identity constants, and a handler parser that refuses with the platform's own `JOB_PAYLOAD_SCHEMA_INVALID` without echoing values. The platform envelope keeps its version check and 65536-byte bound. `feedback-completion.ts` now re-exports these instead of defining them.
- **`feedback-generation.ts`:** `resolveWritingFeedbackSnapshot` resolves one immutable input in a short coordinated transaction (SUBMITTED and unreleased, the current link is this job, unchanged input and configuration digests) and releases every lock before any provider call. `runWritingFeedbackAttempt` starts feedback, correction and rubric together through `generateWritingFeedback` (07-11), validates all three, refuses to complete after cancellation or past the deadline however late the generators settle, and hands the bundle to `completeWritingFeedback` once. Outcomes: completed; discarded (stale: reset, release, supersession, changed input, scope or configuration), where only the exact still-owned job is cancelled under submission-before-job locks; lost-authority (lease loss or cancellation), with no write; and failure (transport or validation), which throws an allowlisted code so the platform's bounded retry, backoff and dead-letter stay the only retry loop. Observations carry only outcome, failure category and duration.
- **`feedback-handler.ts`:** `createWritingFeedbackHandler` through the existing `defineJobHandler` (lms, writing-feedback, version 1, attemptMs 30000). The writing configuration is read and frozen once from `ai.writingFeedback` against the runner configuration. Eligibility fails closed: LMS enabled, a valid configuration whose deadline fits the runner budget, and the advisory guards installed on this instance. It calls no provider and enqueues nothing. Before any work the handler requires the database job to match the payload exactly (application, type, dedupe key, the original actor as job user, a lease owner). After the handler settles atomically, the runner's own redundant `complete` returns a harmless lost-authority, as in IAM; the generic runner is unchanged.

## Decisions

- An `output-invalid` refusal at completion is treated as a failure (platform retry), not as stale input; changed criteria are already caught by the input digest.
- Stale work is cancelled under the still-owned authority only; a lost authority during that cancel means another owner or a reset already settled it.
- A transport that ignores an already-aborted signal must not hold an attempt open. `generateWritingFeedback` (07-11) now races each generator against the attempt's abort (`untilAborted`), consumes the abandoned call's late rejection, and arms its own deadline timer, cleared in `finally`. The change is additive; the default path is unchanged.
- The deterministic rubric follows the context's canonical criterion order (by document ID, `feedback-context.ts`), not fixture creation order; the integration test now asserts that order. It had passed on SQLite only by chance, because document IDs are random.

## Changed paths

`apps/backend/src/lms/writing/feedback-payload.ts`, `feedback-generation.ts`, `feedback-handler.ts`, `apps/backend/tests/lms-writing-feedback-handler.unit.test.ts`, `lms-writing-feedback-handler.integration.test.ts`, `lms-writing-feedback-generation.unit.test.ts` (the plan's paths), plus `apps/backend/src/lms/writing/feedback-completion.ts` (re-export of the moved payload contract), `apps/backend/src/lms/writing/feedback-provider.ts` (abort race for transports that ignore their signal) and `apps/backend/tests/lms-writing-feedback-provider.unit.test.ts` (its regression test).

## Validation (targeted)

Change set: the paths above. Reached: the writing feedback modules (provider, generation, completion, coordination, eval), the platform job runner, store, transitions, replacement and lifecycle that the handler runs through, and the shared AI provider layer the writing provider builds on. No route, policy, grant, catalogue, permission, content type or contract change, so no authorization matrix, served-operation or API check was selected.

Host macOS, 2026-11-14. Build prefix (`grading:build`, maintenance-switch refusal, source `tsc`, tests `tsc`): pass. PostgreSQL 16 through the disposable `iam_pg_gate` compose service with `LMS_PG_GATE_REQUIRED=true`, so a missing PostgreSQL run fails rather than skips.

| Selection | Result |
| --- | --- |
| `lms-writing-feedback-provider.unit`, `lms-writing-feedback-generation.unit`, `lms-writing-feedback-handler.unit` | 45/45 |
| `lms-writing-feedback-handler.integration` (SQLite and PostgreSQL), `--test-timeout=180000` | First run 10/12: the PostgreSQL dispatch case expected fixture criterion order (test fault, see Decisions). After the fix 12/12, 0 skipped, 163 s. The shutdown hang and the retry dead-letter case from the stopped earlier gate both pass. |
| `lms-writing-feedback-eval.unit`, `-transport.unit`, `-config.unit`; `platform-job-{runner,transitions,replacement,lifecycle}` unit and integration; `ai-provider-*` unit (8 files) | 750/750, 0 skipped, 937 s |
| CSRM `typecheck`; CSRM AI-assistance unit (`ai-assistance-service`, `ai-assistance-actions`) | exit 0; 35/35 (recorded before the pause) |

Substitution: 07-13 changes no shared runner code and only an additive LMS-local path in the writing provider, so the CSRM AI E2E specs and the Phase 8 performance spec named by the plan's standing gate were replaced by the CSRM typecheck and AI unit checks above. Not run in full: the backend suite, CSRM unit and E2E suites, LMS suites. This is a targeted pass, not the full gate.
