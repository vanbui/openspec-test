# Phase 4 lms-attempt-grading: proposed delta

Status: pending whole-batch approval. No implementation is authorized.
Affected workstreams: **csrm, lms, iam**.

lms receives only the operations and changes specified here. csrm retains its routes, grants, identity and release behavior; its generated shared types gain additive LMS declarations in 04-02. iam retains identity ownership and existing provisioning callers; the only identity seam change is the explicitly reviewed create-only approval intent in 04-15. All other iam behavior is NO_CHANGE.

Compatibility: additive content routes with explicit security; no legacy access alias, generated CRUD, third application Role or source numeric identifiers. Existing platform schemas, accepted Phase 3 records/controls and CSRM catalogues remain byte-identical. Lists filter before count/page/aggregate. All denied requests leave domain records, audit events, jobs, provider calls and private bytes untouched (the public limiter may consume its own abuse budget).

Rollback: the orchestrator can restore the pre-plan code and reviewed shared-contract/generated-type pair together after stopping affected writes. Retain persisted attempts, submissions, profiles and audit history; never delete identity accounts or rewrite history as a rollback. Pause traffic before reversing a schema or uniqueness constraint and preserve a restricted backup. Recovery must reconcile committed domain/audit state and retry keys before resuming. Material amendments return to whole-batch review.

Tests: each task below owns its exact automated command. These are future required proofs, not results. Real HTTP exercises admission, grant, complete parent scope, recursive projection and refusal side effects; SQLite and PostgreSQL concurrency proofs are mandatory before completion. Every plan's backend suite is owned by the orchestrator; the full standing gate is owned by 04-17. Historical exceptions are not waivers.

## 04-08: exact path and task ownership

### Task 1: Curate the grading workspace package and meaningful fixtures

- `packages/online-test-grading/package.json`
- `packages/online-test-grading/tsconfig.json`
- `packages/online-test-grading/src/index.ts`
- `packages/online-test-grading/src/grading.ts`
- `packages/online-test-grading/src/grading.test.ts`

Proposed delta: Implement P4-14, P4-15. Port only pure source grading logic/types needed by its public export, consolidate source type helpers into the two source files listed if needed without behavior loss. Package is @idambox/online-test-grading, strict workspace TypeScript config, CommonJS-compatible dist entry/types and node:test tests; use existing installed TypeScript/Node types. No external package download/install. Curate single/multiple-option all-or-nothing, empty/zero points, fractional/rounding and malformed option fixtures. Document internal numeric adapter never changes HTTP documentId identity.

Required test command:

```sh
pnpm --dir packages/online-test-grading build && pnpm --dir packages/online-test-grading test
```

### Task 2: Freeze ordered definitions when the first attempt starts

- `apps/backend/src/lms/model/online-test.ts`
- `apps/backend/src/lms/model/attempt.ts`
- `apps/backend/src/lms/register.ts`
- `apps/backend/tests/lms-endpoints-attempt-freeze.integration.test.ts`
- `apps/backend/src/lms/attempts/definition-lock.ts`

Proposed delta: Implement P4-14, P4-15. Implement reviewed no-snapshot freeze of duration, ordered question/option content, points, explanations/KP and passage content/relations once any attempt exists. Reuse definition-lock helper in attempt starts and every supported document/db/bulk/component/relation mutation path; acquire test-parent locks in stable order for shared question/passage parents. Reject add/remove/reorder/edit beneath frozen tests and parent-side inverse changes; direct component updates cannot bypass. Keep testType/deliveryMode guards. Prove attempt-start versus definition update race, restart persistence, shared-question mutation, option order, duration changes and ordinary authoring before attempt on SQLite/Postgres.

Required test command:

```sh
pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-attempt-freeze.integration.test.js
```

## 04-09: exact path and task ownership

### Task 1: List safe tests and start or resume one owned attempt

- `apps/backend/src/api/lms-online-test/routes/attempts.ts`
- `apps/backend/src/api/lms-online-test/controllers/attempts.ts`
- `apps/backend/src/lms/attempts/start-save.ts`
- `apps/backend/tests/lms-endpoints-attempt-start.integration.test.ts`
- `apps/backend/src/lms/scope/projection.ts`

Proposed delta: Implement P4-07, P4-08, P4-14, P4-15. Implement Student test listing and POST attempts through shared schemas/policies and immutable-definition lock. Enforce class or own unrevoked entrance assignment; Tutor without Student enrolment gains no player access. Resolve unique studentTestKey, resume existing in-progress attempt; concurrent creates return same winner, never retake. Server startedAt and frozen durationSeconds define wall-clock deadline; resume cannot extend it; untimed has none. Explicit player/list/start constructors hide correctness, answer keys, explanations and revealing scores at all nesting levels. Another Student's completed attempt cannot unlock projection.

Required test command:

```sh
pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-attempt-start.integration.test.js
```

### Task 2: Save only same-test answers with server timing

- `apps/backend/src/lms/attempts/start-save.ts`
- `apps/backend/src/api/lms-online-test/controllers/attempts.ts`
- `apps/backend/src/lms/scope/predicates.ts`
- `apps/backend/tests/lms-endpoints-attempt-start.integration.test.ts`
- `apps/backend/src/api/lms-online-test/routes/attempts.ts`

Proposed delta: Implement P4-07, P4-08, P4-14, P4-15. Save validates question membership and option selections against frozen order, accepts answers only, derives owner/test and uses transaction with membership/state lock. Reject forged correctness/score/Student/elapsed extensions, mismatched attempt/test/question, expired timed writes and any save after submit. Persist server elapsedSeconds/lastResumedAt consistent with wall-clock deadline; cap timed elapsed at duration. Late submit will grade last accepted answers. Test save/start/definition/membership races and rollback with no partial answers.

Required test command:

```sh
pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-attempt-start.integration.test.js
```

## 04-10: exact path and task ownership

### Task 1: Submit and grade through the curated package

- `apps/backend/src/lms/attempts/submit-result.ts`
- `apps/backend/src/api/lms-online-test/routes/attempts.ts`
- `apps/backend/tests/lms-endpoints-attempt-submit.integration.test.ts`
- `apps/backend/package.json`
- `pnpm-lock.yaml`
- `apps/backend/src/api/lms-online-test/controllers/attempts.ts`

Proposed delta: Implement P4-07, P4-08, P4-14, P4-15. Add workspace dependency and update lockfile using pnpm install --offline --ignore-scripts only; reuse installed artifacts and never access registry or copy node_modules. Build grading package before backend compile. Submit locks test/attempt and mutable membership; resolve server-frozen questions into internal grading IDs, ignore all client grading fields. Commit accepted answers, correctness, score, SUBMITTED, submittedAt, capped elapsed and append-only audit in one transaction. Late submit grades last accepted persisted answers, not late client payload. Retry returns same stored outcome with no second grading/event. Retry-aware policy authorizes owned submitted attempt before service idempotence. Wire submit route to a direct domain handler using the existing explicit router; add the real submit HTTP tests before implementing it.

Required test command:

```sh
pnpm --dir packages/online-test-grading build && pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-attempt-submit.integration.test.js
```

### Task 2: Prove submit races and expose result and Tutor preview

- `apps/backend/src/lms/attempts/submit-result.ts`
- `apps/backend/src/lms/scope/projection.ts`
- `apps/backend/tests/lms-endpoints-attempt-submit.integration.test.ts`
- `apps/backend/src/api/lms-online-test/controllers/attempts.ts`
- `apps/backend/src/api/lms-online-test/routes/attempts.ts`

Proposed delta: Implement P4-07, P4-08, P4-14, P4-15. Add own submitted result with analysis under existing result operation and linked-class Tutor preview. Pre-submit result and another person's result deny; preview admits explicit linked Tutor for module test, never entrance by default. Add real HTTP and both-engine fault injection for grading/audit/answer failure rollback, concurrent save/submit, repeated submit, cross-test parent and stale membership. The first task's compile check is supplemented by this meaningful workflow test before plan completion; create test cases before service implementation where practical.

Required test command:

```sh
pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-attempt-submit.integration.test.js
```

## Definition freeze and attempt interpretation

No snapshot column or new stored field is proposed. Once any attempt exists, durationSeconds and ordered test/question/option/passage content, points, explanation, KP and relation membership freeze. Acquire stable sorted test-parent locks in both definition mutation and attempt start, including shared questions/passages, bulk/component/inverse relation paths. Before the first attempt ordinary authoring remains possible. Changing definition interpretation requires a separately reviewed new test, never mutation under saved answers.

Start derives studentTestKey, owner and test; one persisted IN_PROGRESS attempt resumes without extending startedAt. Timed deadline is initial server startedAt + durationSeconds; untimed has none. Save copies only validated same-test questionId and selectedOptionIndices, unique nonnegative in-range integers. Score/correctness/elapsed/owner/status are never client writable. Submit uses server-frozen order and the curated pure grading package, atomically writes answers, correctness, decimal score, SUBMITTED, submittedAt, capped elapsedSeconds and one audit. Late submit uses last accepted persisted answers. Repeated submit returns the original outcome; retakes/reset are absent.

Response amendment: own submitted attempt/result may additionally contain score,submittedAt and analysis with questionId,selectedOptionIndices,correctOptionIndices,pointsAwarded,isCorrect,explanation and scoped knowledge-point summaries. Pre-submit attempt omits every revealing field. No new persistent type, identity data or retention policy; definitions/answers retain existing parent history. Grading adapters use internal numeric identifiers only inside the package; wire identifiers remain documentIds. Rollback never reinterprets persisted selections with different option ordering.

## Exact operation delta in this record

Request/response schemas and source dispositions are the normative row objects in lms-endpoint-contract.md; these rows bind this record to that complete ledger. New protected routes compose idambox-keycloak, global::idambox-app-enabled(application:lms), global::idambox-function-api(exact operation) and global::lms-record-scope in that order. Public/admin rows use their separately specified security. No route exists solely because it appears in this proposal.

| Row | Method and external path | operationId | FunctionAPI / role | Scope rule(s) | Projection | Owner |
|---|---|---|---|---|---|---|
| 19 | `GET /api/v1/lms/online_tests` | `lms/list-online-tests` | function.tests.tests.api.01 / Student | student: student-tests | online-test | 04-09 |
| 20 | `POST /api/v1/lms/online_tests/{testId}/attempts` | `lms/start-online-test-attempt` | function.tests.tests.api.02 / Student | student: attempt-create | online-test-attempt | 04-09 |
| 21 | `PUT /api/v1/lms/online_tests/{testId}/attempts/{attemptId}` | `lms/save-online-test-attempt` | function.tests.tests.api.03 / Student | student: own-in-progress-attempt | online-test-attempt | 04-09 |
| 22 | `POST /api/v1/lms/online_tests/{testId}/attempts/{attemptId}/submit` | `lms/submit-online-test-attempt` | function.tests.tests.api.04 / Student | student: own-submittable-attempt | online-test-attempt | 04-10 |
| 23 | `GET /api/v1/lms/online_tests/{testId}/result` | `lms/get-online-test-result` | function.tests.tests.api.05 / Student | student: own-submitted-attempt | online-test-attempt | 04-10 |
| 36 | `GET /api/v1/lms/online_tests/{testId}/preview` | `lms/preview-online-test` | function.tests.tutor_insights.api.01 / Tutor | tutor: tutored-module-test | online-test | 04-10 |
