---
phase: 07-tutor-journeys-and-ai-marking
plan: "12"
workstream: lms
status: complete
requirements: [TUT-03, TUT-04]
tasks_completed: 3
coordination_scope: "Option B (operator choice, 2026-11-13)"
---

# Plan 07-12 execution summary

The trusted completion path exists: one short transaction re-resolves the whole decision under coordinated locks and then stores the three validated advisory drafts and settles the exact job together, or changes nothing. Advisory fields are now writable only through two single-use capabilities. No provider call happens inside the transaction, no request or runner path is active yet (07-13 onward), and no public contract changed. TUT-03 and TUT-04 stay Pending.

## Coordination scope: Option B

The operator approved the completion record with **Option B**, so this plan implements the record without its global gate or identity and catalogue mutation wrappers. That replaces the parts of Task 1 that would have changed shared IAM and CSRM write paths: `platform/register-grant-invalidation.ts` and `index.ts` registration order are **unchanged**, and no wrapper sits on IdamBox User, Role, Function, FunctionAPI or Application writes.

- **SQLite** reserves the writer (the existing no-op UPDATE pattern) before the first deciding read, so every write serializes with the completion.
- **PostgreSQL** row-locks the deciding rows in one fixed order (`feedback-coordination.ts`): actor IdamBoxUser (FOR NO KEY UPDATE) → lms-class (+tutors, students, subjectLevel links) → lms-module (+lmsClass) → lms-subject-level (+subject, level) → lms-level → lms-writing-homework (+module, criteria) → lms-criterion by id (+tier component links) → lms.rubric-tier rows by id → lms-writing-ai-settings → lms-writing-submission (+student, writingHomework, aiDraftJob) → idambox-job. Subject level and level sit after the module; settings sit after the criteria. The human marking, publish and reset transitions already lock the subset they use in the same relative order, which the unit test asserts from both sources. Physical tables and link columns come from model metadata; missing metadata refuses.
- After the locks, everything is re-read; a changed parent chain refuses. The actor's account must be active, the actor must still be a Tutor of the class and the Student still a member, and the explicit LMS Tutor grant for `POST …/ai_feedback_jobs` is re-read **uncached** (`loadEffectiveGrants`) inside the transaction, rejecting registered source services and a disabled LMS application.
- **Accepted residual (recorded, as the operator approved):** a Role, Function, FunctionAPI or user-role revocation that commits after the uncached re-read and before the advisory commit can still let one private, Tutor-only draft bundle land. It cannot release anything, and the revoked Tutor can no longer read it. The coordination integration test demonstrates this boundary instead of a paused-IAM-mutation proof. Account deactivation and class membership changes are fully serialized, because those rows are locked.

## Delivered

- **`feedback-authority.ts`:** `request-link` (exactly aiDraftJob = the new job, aiRequestedAt, and the three drafts cleared) and `advisory-complete` (exactly the three non-blank drafts). Each capability is bound to host, transaction, submission id, documentId and revision, job, intent and the exact data object; it is consumed by exactly one single-row database update, then closed. Nesting, extra or reviewed fields, a changed data object, a second update and a stale revision refuse. A write that never reaches the guard is an error.
- **`model/writing.ts`:** advisory guards at both levels. Outside a capability, a Document Service or database create may leave advisory fields empty and an update may only restate current values; single and bulk database writes are covered. The human reset keeps its own reviewed allowance.
- **`register.ts`:** relation-only `attachRelations`/`updateRelations` writes of `aiDraftJob` (which bypass the submission lifecycle) pass only inside an already consumed trusted write of the same row, and otherwise may only restate the current link. `transitions.ts` gains one export so this wrapper recognizes the human reset's own unlink.
- **`feedback-coordination.ts`:** the locked snapshot, uncached authority re-check, canonical JSON (sorted keys, source-order arrays, no undefined or non-finite values) and the record's input digest (submission identity, state, time and exact text; task title, text, type and image reference; full parent chain and level value; criteria and tiers in source order; settings identity and the three templates; adaptation and schema versions; configuration digest; never reviewed marks, finalScore, markedAt, generic timestamps or credentials).
- **`feedback-completion.ts`:** the strict private payload v1 and dedupe key, and `completeWritingFeedback`. Under coordination it requires SUBMITTED with no release metadata, the current link to be this job, an unchanged input digest and configuration digest, and the exact processing job (generation, lease owner, lease live against fresh database time, application, type, payload, dedupe key, actor and job-user link). It re-parses the bundle against the locked criteria, writes through `advisory-complete`, then calls the existing `complete(authority, trx)`; anything but `completed` rolls every draft back. Signal and deadline are checked after lock waits and before and after settlement. A busy SQLite writer reruns the whole transaction (bounded). An optional `beforeWrite` hook is a test barrier only.

## Deviation: existing fixtures

Five existing fixture sites seeded advisory values through ordinary writes, which the record now forbids: `tests/lms-endpoints-writing-tutor.integration.test.ts`, `tests/lms-endpoints-concurrency.integration.test.ts`, `tests/lms-endpoints-writing-student.integration.test.ts` and two creates in `tests/helpers/lms-journey-runtime.ts` (also used by the LMS real-backend browser harness). They now seed through a new test helper, `tests/helpers/lms-writing-advisory-seed.ts`, which writes below the guards with raw SQL through model metadata (the same approach `lms-record-scope` already used). Assertions are unchanged. A second new helper, `tests/helpers/lms-writing-feedback-runtime.ts`, holds the completion fixtures; it loads the capability-holding modules from the booted instance's own `dist`, because a separately compiled copy has its own async context and is (correctly) not trusted.

## Changed paths

Plan paths: `apps/backend/src/lms/writing/feedback-coordination.ts`, `feedback-authority.ts`, `feedback-completion.ts`, `apps/backend/src/lms/register.ts`, `apps/backend/src/lms/model/writing.ts`, `apps/backend/src/lms/writing/transitions.ts`, and `apps/backend/tests/lms-writing-feedback-{coordination,completion}.{unit,integration}.test.ts`, `lms-writing-feedback-races.integration.test.ts`. Not changed under Option B: `apps/backend/src/platform/register-grant-invalidation.ts`. Outside the plan list (deviation above): the two new test helpers and the five fixture sites.

## Validation (targeted, on the macOS host, 2026-11-14)

Both engines were exercised: SQLite, and PostgreSQL 16 through the repository's disposable `iam_pg_gate` compose service (tmpfs, loopback only, throwaway credentials outside the repository) with `LMS_PG_GATE_REQUIRED=true`, so a missing PostgreSQL run would have failed rather than skipped.

| Check | Result |
| --- | --- |
| Approval assertion on `lms-writing-feedback-completion.md` | Pass (Option B named in the approval note) |
| `grading:build`, maintenance-switch refusal, source `tsc`, tests `tsc` | Pass |
| Selection: the five new suites; `lms-endpoints-concurrency`, `lms-domain-writing` (unit and integration), `lms-endpoints-writing-tutor`, `lms-endpoints-writing-student`, `lms-record-scope`, `lms-release-projection`; `authorization-matrix`, `lms-authorization-matrix`, `lms-policy-isolation` | 1071 tests: 1064 passed, 7 failed, 0 skipped. Every SQLite and PostgreSQL suite passed. The 7 failures were all `lms-domain-writing.unit` (its fake host has no entity manager, which the new relation guard assumed); fixed, then 7/7, and the completion integration re-run on both engines 14/14 after the fix. |
| CSRM typecheck; CSRM transport tests | Pass; 98 passed |
| LMS `student-real-backend.spec.ts` (real Strapi; uses the changed journey fixture) | 12 passed |

Race evidence (both engines): for task text, tier descriptors, template, level value, Tutor removal, Student removal and Tutor deactivation, a mutation started after the deciding reads commits only after the completion, and one committed before makes the completion refuse. Reset-first cancels and refuses; completion-first is then cleared by reset. Publish-first refuses; completion-first leaves the publish free and never adopts drafts. A superseded intent never completes or resurrects. An expired lease and the old generation after reclaim are fenced, and the new generation completes. Lost settlement after the advisory update rolls every draft back. Reviewed and release fields, including a valid zero, never change. Commit order is asserted directly; the short pause only gives a non-serialized mutation the chance to commit first.

Selection reasons: the change reaches the LMS writing model guards, human transitions (one export), LMS registration and job settlement, so the writing, concurrency, record-scope and release suites, the three authorization matrices and the real-backend Student journey ran. No shared IAM, CSRM, grant-invalidation, route, contract or measured performance path changed, so no IAM suites, API check or performance spec. Neither the backend suite nor any E2E suite was run in full.
