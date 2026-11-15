# Phase 4 lms-practice-progress-api: proposed delta

Status: pending whole-batch approval. No implementation is authorized.
Affected workstreams: **csrm, lms, iam**.

lms receives only the operations and changes specified here. csrm retains its routes, grants, identity and release behavior; its generated shared types gain additive LMS declarations in 04-02. iam retains identity ownership and existing provisioning callers; the only identity seam change is the explicitly reviewed create-only approval intent in 04-15. All other iam behavior is NO_CHANGE.

Compatibility: additive content routes with explicit security; no legacy access alias, generated CRUD, third application Role or source numeric identifiers. Existing platform schemas, accepted Phase 3 records/controls and CSRM catalogues remain byte-identical. Lists filter before count/page/aggregate. All denied requests leave domain records, audit events, jobs, provider calls and private bytes untouched (the public limiter may consume its own abuse budget).

Rollback: the orchestrator can restore the pre-plan code and reviewed shared-contract/generated-type pair together after stopping affected writes. Retain persisted attempts, submissions, profiles and audit history; never delete identity accounts or rewrite history as a rollback. Pause traffic before reversing a schema or uniqueness constraint and preserve a restricted backup. Recovery must reconcile committed domain/audit state and retry keys before resuming. Material amendments return to whole-batch review.

Tests: each task below owns its exact automated command. These are future required proofs, not results. Real HTTP exercises admission, grant, complete parent scope, recursive projection and refusal side effects; SQLite and PostgreSQL concurrency proofs are mandatory before completion. Every plan's backend suite is owned by the orchestrator; the full standing gate is owned by 04-17. Historical exceptions are not waivers.

## 04-11: exact path and task ownership

### Task 1: Materialise an owned submitted attempt into scoped practice sets

- `apps/backend/src/api/lms-question-set/routes/practice.ts`
- `apps/backend/src/api/lms-question-set/controllers/practice.ts`
- `apps/backend/src/lms/practice/operations.ts`
- `apps/backend/tests/lms-endpoints-practice.integration.test.ts`
- `apps/backend/src/lms/scope/predicates.ts`

Proposed delta: Implement P4-07, P4-08, P4-16. POST question_sets/materialize derives Student and subject-level from own submitted attempt; only server-graded wrong answers become set/items. Reuse existing setKey/itemKey uniqueness and reread race winners. GET question_sets and practice/{subjectId} scope before count/page and validate subject/set/item/question agreement; deterministic due-item ordering, no write-on-read materialisation. Retain source pure fixtures and explicit empty behavior; no correctness of current unanswered practice item in response.

Required test command:

```sh
pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-practice.integration.test.js
```

### Task 2: Apply the approved retry storage and exact JDL amendment

- `apps/backend/src/api/lms-question-attempt/content-types/lms-question-attempt/schema.json`
- `apps/backend/src/lms/model/database-invariants.ts`
- `apps/backend/src/lms/model/practice.ts`
- `docs/references/idambox-datamodel.jdl`
- `apps/backend/tests/lms-domain-model.unit.test.ts`

Proposed delta: Implement P4-02/P4-16. Add private server-derived requestKey and physical uniqueness on both engines while preserving the existing sole mastery applicator. Amend model unit JDL assertion to compose the immutable approved Phase3 block with only the exact requestKey delta in lms-practice-progress-api.md. Reversing that approved delta must reconstruct byte-identical historical section; platform excerpts/placement/entity/enum counts remain unchanged. Any unrelated JDL/schema edit fails. Historical records/controls stay byte-identical. Public retry behavior is implemented next.

Required test command:

```sh
pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-domain-model.unit.test.js .tmp/tests-dist/tests/lms-domain-practice.unit.test.js .tmp/tests-dist/tests/lms-domain-practice.integration.test.js
```

### Task 3: Deduplicate practice HTTP attempts before mastery effects

- `apps/backend/src/api/lms-question-set/routes/practice.ts`
- `apps/backend/src/api/lms-question-set/controllers/practice.ts`
- `apps/backend/src/lms/practice/operations.ts`
- `apps/backend/tests/lms-endpoints-practice.integration.test.ts`

Proposed delta: Implement P4-07, P4-08, P4-16. Use requestKey and physical uniqueness from Task2. All route/controller/service mutations are owned here. Existing practice operation accepts bounded opaque requestId, server key binds admitted owner and requestId; persist canonical payload comparison through existing answer/question/set fields so altered replay conflicts. Route/controller/service from first task create one attempt and return same result for identical retry. Validate question/set/item subject chain; compute correctness server-side. Existing registerPracticeMastery transaction remains sole mastery applicator, 7/14/30/60/90 days, wrong reset, resolved streak2; no second controller update. Cover restart, concurrency, changed replay payload, rollback and one points/mastery effect.

Required test command:

```sh
pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-practice.integration.test.js
```

## 04-12: exact path and task ownership

### Task 1: Serve Student mastery, score trend and subject-level statistics

- `apps/backend/src/api/lms-learner-profile/routes/progress.ts`
- `apps/backend/src/api/lms-learner-profile/controllers/progress.ts`
- `apps/backend/src/lms/progress/aggregates.ts`
- `apps/backend/tests/lms-endpoints-progress.integration.test.ts`
- `apps/backend/src/bootstrap/ensure-lms-indexes.ts`

Proposed delta: Implement P4-07, P4-08, P4-17. Lead with own mastery HTTP path; curate source mastery, combined, score trend and subject-level fixtures and explicit empty/null semantics. Apply own eligible submitted-work and validated date/subject/level filters before aggregation, never client-supplied owner/denominator. Reuse source rounding/denominator behavior and current model enum semantics, document any necessary corrected source defect in approved record. Add only a retained query's justified metadata-resolved PostgreSQL index in existing idempotent bootstrap, skipped SQLite; no source migration scripts.

Required test command:

```sh
pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-progress.integration.test.js
```

### Task 2: Serve linked-class test score statistics and KP cohort

- `apps/backend/src/api/lms-online-test/routes/attempts.ts`
- `apps/backend/src/api/lms-online-test/controllers/attempts.ts`
- `apps/backend/src/lms/progress/aggregates.ts`
- `apps/backend/tests/lms-endpoints-progress.integration.test.ts`
- `apps/backend/src/lms/scope/filters.ts`

Proposed delta: Implement P4-07, P4-08, P4-17. Aggregate only eligible records in linked Tutor classes before denominator/group operations; a test shared across foreign classes must not broaden cohort. Expose aggregate summaries only, no roster or foreign scores; linked-class preview remains separate. Validate filters and empty cohort, mixed assignment/test eligibility, missing/null KP and zero points. Dual client's CSRM token refuses LMS; linked Tutor plus Student ownership obeys branch-specific inputs.

Required test command:

```sh
pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-progress.integration.test.js
```

## Exact requestKey storage and JDL amendment

Only `apps/backend/src/api/lms-question-attempt/content-types/lms-question-attempt/schema.json` gains attribute requestKey: {type:string,private:true,maxLength:255,column:{notNullable:true},pluginOptions:{content-manager:{visible:false}}}. No client/response can set/read it. Derive `sha256(JSON.stringify([admittedStudentDocumentId,requestId]))` as 64 lowercase hexadecimal characters. Existing rows receive `sha256(JSON.stringify([studentDocumentId,"legacy",attemptDocumentId]))` before NOT NULL and unique enforcement; validate collisions before enabling writes. Unique physical key requestKey on both engines is installed by database-invariants.ts, not merely application validation. No new attempt retention: key lives for the existing question-attempt lifetime and is deleted with it; no raw IP/contact/requestId is stored. Canonical answer comparison uses persisted owner/question/set/item/selectedOptionIndices, sorted unique indices; changed replay conflicts. Optional legacy questionSet/item remains legal outside this HTTP operation. requestId is 1..128 ASCII letters/digits/underscore/hyphen. Existing masteryAppliedAt and registerPracticeMastery remain the sole effect applicator.

Exact JDL delta in entity LmsQuestionAttempt: insert `  requestKey String required maxlength(255)` immediately after `  masteryAppliedAt Instant`. No entity/enum/relation/count/placement change. Reverse this one inserted line to reconstruct byte-identical historical LMS block. JDL represents the field's type/length/required status; private visibility and physical uniqueness are enforced by the reviewed schema/invariant code. The old model tests compose the immutable historical section with exactly this amendment.

Materialize takes data.attemptId only; owned SUBMITTED attempt derives subject-level and only server-graded wrong questions enter existing setKey/itemKey uniqueness. Reading practice never writes. Practice HTTP requires questionSetId,itemId,questionId,selectedOptionIndices and requestId; derive owner, attemptedAt and correctness. Identical retries return one persisted attempt, one points/mastery effect and 7/14/30/60/90-day progression (wrong resets, streak2 resolves). Restart/concurrency and audit failure roll back without duplicate effects.

Progress fields are computed projections, not new persistent fields. Own eligible submitted work is filtered before grouping; Tutor cohorts restrict to linked classes before denominators. Empty mastery/cohort arrays are [], score statistics on no eligible observations are null with count0, zero-point ratios are null rather than NaN. Existing source rounding/denominator fixtures must be ported and any correction separately identified before implementation. No new speculative index is authorized: a query requiring a new index must return with exact definition and path to review; existing retained indexes may be reused. No other JDL or domain schema change.

## Exact operation delta in this record

Request/response schemas and source dispositions are the normative row objects in lms-endpoint-contract.md; these rows bind this record to that complete ledger. New protected routes compose idambox-keycloak, global::idambox-app-enabled(application:lms), global::idambox-function-api(exact operation) and global::lms-record-scope in that order. Public/admin rows use their separately specified security. No route exists solely because it appears in this proposal.

| Row | Method and external path | operationId | FunctionAPI / role | Scope rule(s) | Projection | Owner |
|---|---|---|---|---|---|---|
| 24 | `GET /api/v1/lms/question_sets` | `lms/list-question-sets` | function.practice.practice.api.01 / Student | student: own-question-sets | question-set | 04-11 |
| 25 | `GET /api/v1/lms/practice/{subjectId}` | `lms/get-practice` | function.practice.practice.api.02 / Student | student: own-practice-sets | question-set | 04-11 |
| 26 | `POST /api/v1/lms/practice/{subjectId}/attempts` | `lms/create-practice-attempt` | function.practice.practice.api.03 / Student | student: practice-attempt-create | question-attempt | 04-11 |
| 27 | `GET /api/v1/lms/progress/mastery` | `lms/get-mastery` | function.progress.progress.api.01 / Student | student: own-progress | scoped aggregate only | 04-12 |
| 28 | `GET /api/v1/lms/progress/score_trend` | `lms/get-score-trend` | function.progress.progress.api.02 / Student | student: own-progress | scoped aggregate only | 04-12 |
| 29 | `GET /api/v1/lms/progress/subject_level_stats` | `lms/get-subject-level-stats` | function.progress.progress.api.03 / Student | student: own-progress | scoped aggregate only | 04-12 |
| 37 | `GET /api/v1/lms/online_tests/{testId}/score_stats` | `lms/get-test-score-stats` | function.tests.tutor_insights.api.02 / Tutor | tutor: tutored-module-test | scoped aggregate only | 04-12 |
| 38 | `GET /api/v1/lms/online_tests/{testId}/kp_cohort` | `lms/get-test-kp-cohort` | function.tests.tutor_insights.api.03 / Tutor | tutor: tutored-module-test | scoped aggregate only | 04-12 |
| 43 | `POST /api/v1/lms/question_sets/materialize` | `lms/materialize-question-set` | function.practice.practice.api.04 / Student | student: materialize-owned-attempt | question-set | 04-11 |
