# Phase 4 lms-writing-transitions: proposed delta

Status: pending whole-batch approval. No implementation is authorized.
Affected workstreams: **csrm, lms, iam**.

lms receives only the operations and changes specified here. csrm retains its routes, grants, identity and release behavior; its generated shared types gain additive LMS declarations in 04-02. iam retains identity ownership and existing provisioning callers; the only identity seam change is the explicitly reviewed create-only approval intent in 04-15. All other iam behavior is NO_CHANGE.

Compatibility: additive content routes with explicit security; no legacy access alias, generated CRUD, third application Role or source numeric identifiers. Existing platform schemas, accepted Phase 3 records/controls and CSRM catalogues remain byte-identical. Lists filter before count/page/aggregate. All denied requests leave domain records, audit events, jobs, provider calls and private bytes untouched (the public limiter may consume its own abuse budget).

Rollback: the orchestrator can restore the pre-plan code and reviewed shared-contract/generated-type pair together after stopping affected writes. Retain persisted attempts, submissions, profiles and audit history; never delete identity accounts or rewrite history as a rollback. Pause traffic before reversing a schema or uniqueness constraint and preserve a restricted backup. Recovery must reconcile committed domain/audit state and retry keys before resuming. Material amendments return to whole-batch review.

Tests: each task below owns its exact automated command. These are future required proofs, not results. Real HTTP exercises admission, grant, complete parent scope, recursive projection and refusal side effects; SQLite and PostgreSQL concurrency proofs are mandatory before completion. Every plan's backend suite is owned by the orchestrator; the full standing gate is owned by 04-17. Historical exceptions are not waivers.

## 04-06: exact path and task ownership

### Task 1: Draft, update and submit an owned writing submission

- `apps/backend/src/api/lms-writing-submission/routes/student-writing.ts`
- `apps/backend/src/api/lms-writing-submission/controllers/student-writing.ts`
- `apps/backend/src/lms/writing/student.ts`
- `apps/backend/src/lms/scope/predicates.ts`
- `apps/backend/tests/lms-endpoints-writing-student.integration.test.ts`

Proposed delta: Implement P4-06, P4-07, P4-08, P4-11. Create derives Student/homework through admitted scope. Only submissionText is accepted on draft update; dedicated submit sets SUBMITTED and server submittedAt atomically with appendLmsEvent. Repeated submit returns same persisted result without duplicate audit; update after submit is denied. Scope retry predicate accepts owned completed retry while preserving parent/membership checks. Recheck mutable class and owner under transaction using the same lock order as relation changes; reject forged status/parents/release fields. Do not add a second submission uniqueness rule without approved coverage.

Required test command:

```sh
pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-writing-student.integration.test.js
```

### Task 2: Serve homework/feed and scoped submission reads

- `apps/backend/src/api/lms-writing-homework/routes/homework.ts`
- `apps/backend/src/api/lms-writing-homework/controllers/homework.ts`
- `apps/backend/src/lms/writing/reads.ts`
- `apps/backend/src/lms/scope/projection.ts`
- `apps/backend/tests/lms-endpoints-writing-student.integration.test.ts`
- `apps/backend/src/api/lms-writing-submission/routes/student-writing.ts`
- `apps/backend/src/api/lms-writing-submission/controllers/student-writing.ts`

Proposed delta: Implement P4-06, P4-07, P4-08, P4-11. Add homework list/detail/feed plus submission list/detail under existing router. Static feed/count routes precede identifier matchers. Own Student projection hides every advisory and reviewed mark before release; after release includes only reviewed release fields, never advisory drafts. Tutor list/detail is linked-class scoped; a Tutor's own record always takes Student projection. Test another Student's submitted/released rows do not alter exposure, nested homework/class projections and page counts. Advisory fields remain server-only.

Required test command:

```sh
pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-writing-student.integration.test.js
```

## 04-07: exact path and task ownership

### Task 1: Publish a reviewed mark through a narrow trusted transition

- `apps/backend/src/api/lms-writing-submission/routes/tutor-writing.ts`
- `apps/backend/src/api/lms-writing-submission/controllers/tutor-writing.ts`
- `apps/backend/src/lms/writing/transitions.ts`
- `apps/backend/src/lms/model/writing.ts`
- `apps/backend/tests/lms-endpoints-writing-tutor.integration.test.ts`

Proposed delta: Implement P4-07, P4-08, P4-11, P4-12, P4-13. Lead end to end with admitted human Tutor publish: lock/re-read linked class and submitted record, validate reviewed rubric/finalScore, atomically set published/releasedAt/publishedBy and append deduped audit. Use private symbol/context bound to strapi, transaction, exact target/actor/field set and expected revision; export business transition functions, never generic bypass. Document/database lifecycle reads this narrow capability; ordinary document/db/bulk/admin writes remain refused. Implement marking edit through same service, exact reviewed allowlist, server markedAt, no release. Require bounded expected updatedAt revision for mark/reset/publish; a completed publish retry returns original result before stale revision refusal. Serialize concurrent transitions and membership changes.

Required test command:

```sh
pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-writing-tutor.integration.test.js
```

### Task 2: Reset release safely and expose bounded advisory request/latest contracts

- `apps/backend/src/lms/writing/transitions.ts`
- `apps/backend/src/lms/writing/feedback-jobs.ts`
- `apps/backend/src/api/lms-writing-submission/controllers/tutor-writing.ts`
- `apps/backend/src/lms/register.ts`
- `apps/backend/tests/lms-endpoints-writing-tutor.integration.test.ts`
- `apps/backend/src/api/lms-writing-submission/routes/tutor-writing.ts`

Proposed delta: Implement P4-07, P4-08, P4-11, P4-12, P4-13. Reset atomically clears release, reviewed marking and advisory state, keeps text and SUBMITTED status, appends event and fences stale jobs using existing job state/updatedAt revision. Ordinary edit of released mark requires reset first. Add linked-class counts and feedback request/latest operations under the reviewed router. Request runs admission/scope first and returns documented unavailable while no eligible handler exists, creating no job. Latest projects safe status from existing scoped job or explicit no-job, never lease/payload/draft. Implement no feedback worker/provider execution. Tests cover direct/bulk/admin guard bypasses, own Tutor Student projection, concurrent publish/edit/reset, stale result simulation and audit rollback.

Required test command:

```sh
pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-writing-tutor.integration.test.js
```

## Exact lifecycle and privacy delta

No writing schema attribute is added. Existing submissionStatus DRAFT -> SUBMITTED and server submittedAt are set only by submit; draft input is submissionText plus admitted homeworkId on create. Student update accepts submissionText only. Marking accepts expectedUpdatedAt and the existing reviewed tutorFeedback/tutorCorrection/tutorRubric/finalScore fields; markedAt is server time. Publish accepts expectedUpdatedAt only and validates stored rubric criterion membership, tier points and finite score against the homework criteria. Sole release sets published=true, releasedAt=server time, publishedBy=admitted Tutor. Reset clears published=false, releasedAt=null, publishedBy=null, tutorFeedback/tutorCorrection/tutorRubric/finalScore/markedAt and existing advisory fields/timestamps; keeps submissionText, submittedAt and SUBMITTED. Invalid transitions do nothing.

The private transition authority is scoped to the current framework instance, transaction, exact target, actor, revision and permitted field set. It is never serializable request input and no exported generic bypass is proposed. All ordinary document/db/bulk/admin release or approved-enrolment writes continue to fail. Transitions re-read linked membership under stable locks; publish/submit retries return the original result before stale-revision rejection and append one event only. Reset fences prior job updatedAt/state so a stale completion cannot restore marking/release.

Student writing projection always copies documentId,submissionText,submissionStatus,submittedAt,createdAt,updatedAt and safe writingHomework. Only published===true plus nonempty releasedAt adds tutorFeedback,tutorCorrection,tutorRubric,finalScore,markedAt,releasedAt. Advisory drafts never enter Student responses. Linked nonowner Tutor may see reviewed and advisory fields; a Tutor owner retains Student restrictions. No response exposes job payload, lease, credentials or internal draft through latest status. Feedback request remains 503 unavailable without job creation; latest is safe status or data:null. There is no worker/provider execution here.

Privacy/retention: no new persistent field, copied personal data or new retention period. Text, reviewed marks and append-only events retain existing parent-bound retention; reset revokes response access while keeping audit history. Do not claim deletion of historical audit as rollback. Refused transitions append no event and invoke no provider.

## Exact operation delta in this record

Request/response schemas and source dispositions are the normative row objects in lms-endpoint-contract.md; these rows bind this record to that complete ledger. New protected routes compose idambox-keycloak, global::idambox-app-enabled(application:lms), global::idambox-function-api(exact operation) and global::lms-record-scope in that order. Public/admin rows use their separately specified security. No route exists solely because it appears in this proposal.

| Row | Method and external path | operationId | FunctionAPI / role | Scope rule(s) | Projection | Owner |
|---|---|---|---|---|---|---|
| 11 | `GET /api/v1/lms/writing_homeworks` | `lms/list-writing-homeworks` | function.homework.homework.api.01 / Student | student: student-homeworks | writing-homework | 04-06 |
| 12 | `GET /api/v1/lms/writing_homeworks/{homeworkId}` | `lms/get-writing-homework` | function.homework.homework.api.02 / Student | student: student-homework | writing-homework | 04-06 |
| 13 | `GET /api/v1/lms/writing_homeworks/feed` | `lms/get-writing-homework-feed` | function.homework.homework.api.03 / Student | student: student-open-homeworks | writing-homework | 04-06 |
| 14 | `POST /api/v1/lms/writing_submissions` | `lms/create-writing-submission` | function.homework.submission.api.01 / Student | student: submission-create | writing-submission | 04-06 |
| 15 | `PUT /api/v1/lms/writing_submissions/{submissionId}` | `lms/update-writing-submission` | function.homework.submission.api.02 / Student | student: own-draft-submission | writing-submission | 04-06 |
| 16 | `POST /api/v1/lms/writing_submissions/{submissionId}/submit` | `lms/submit-writing-submission` | function.homework.submission.api.03 / Student | student: own-submittable-submission | writing-submission | 04-06 |
| 17 | `GET /api/v1/lms/writing_submissions` | `lms/list-writing-submissions` | function.submissions.read.api.01 / Student,Tutor | student: own-submissions, tutor: tutored-submissions | writing-submission | 04-06 |
| 18 | `GET /api/v1/lms/writing_submissions/{submissionId}` | `lms/get-writing-submission` | function.submissions.read.api.02 / Student,Tutor | student: student-submission, tutor: tutor-submission | writing-submission | 04-06 |
| 30 | `GET /api/v1/lms/writing_submissions/counts` | `lms/get-writing-submission-counts` | function.marking.queue.api.01 / Tutor | tutor: tutored-submissions | scoped aggregate only | 04-07 |
| 31 | `PUT /api/v1/lms/writing_submissions/{submissionId}/marking` | `lms/update-writing-marking` | function.marking.workspace.api.01 / Tutor | tutor: tutor-submission | writing-submission | 04-07 |
| 32 | `POST /api/v1/lms/writing_submissions/{submissionId}/ai_feedback_jobs` | `lms/request-writing-feedback` | function.marking.workspace.api.02 / Tutor | tutor: tutor-submission | closed unavailable error after admission/scope; no success/job payload | 04-07 |
| 33 | `GET /api/v1/lms/writing_submissions/{submissionId}/ai_feedback_jobs/latest` | `lms/get-latest-writing-feedback` | function.marking.workspace.api.03 / Tutor | tutor: tutor-submission | job | 04-07 |
| 34 | `POST /api/v1/lms/writing_submissions/{submissionId}/reset` | `lms/reset-writing-submission` | function.marking.workspace.api.04 / Tutor | tutor: tutor-submission | writing-submission | 04-07 |
| 35 | `POST /api/v1/lms/writing_submissions/{submissionId}/publish` | `lms/publish-writing-mark` | function.marking.publish_api.api.01 / Tutor | tutor: tutor-submission | writing-submission | 04-07 |
