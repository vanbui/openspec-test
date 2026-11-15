# Phase 4 lms-endpoint-verification: proposed delta

Status: pending whole-batch approval. No implementation is authorized.
Affected workstreams: **csrm, lms, iam**.

lms receives only the operations and changes specified here. csrm retains its routes, grants, identity and release behavior; its generated shared types gain additive LMS declarations in 04-02. iam retains identity ownership and existing provisioning callers; the only identity seam change is the explicitly reviewed create-only approval intent in 04-15. All other iam behavior is NO_CHANGE.

Compatibility: additive content routes with explicit security; no legacy access alias, generated CRUD, third application Role or source numeric identifiers. Existing platform schemas, accepted Phase 3 records/controls and CSRM catalogues remain byte-identical. Lists filter before count/page/aggregate. All denied requests leave domain records, audit events, jobs, provider calls and private bytes untouched (the public limiter may consume its own abuse budget).

Rollback: the orchestrator can restore the pre-plan code and reviewed shared-contract/generated-type pair together after stopping affected writes. Retain persisted attempts, submissions, profiles and audit history; never delete identity accounts or rewrite history as a rollback. Pause traffic before reversing a schema or uniqueness constraint and preserve a restricted backup. Recovery must reconcile committed domain/audit state and retry keys before resuming. Material amendments return to whole-batch review.

Tests: each task below owns its exact automated command. These are future required proofs, not results. Real HTTP exercises admission, grant, complete parent scope, recursive projection and refusal side effects; SQLite and PostgreSQL concurrency proofs are mandatory before completion. Every plan's backend suite is owned by the orchestrator; the full standing gate is owned by 04-17. Historical exceptions are not waivers.

## 04-16: exact path and task ownership

### Task 1: Complete the HTTP operation/actor matrix and strict drift inventory

- `apps/backend/tests/lms-authorization-matrix.integration.test.ts`
- `apps/backend/tests/helpers/lms-endpoint-runtime.ts`
- `docs/references/served-operations.json`
- `scripts/lms/check-phase4-contract.mjs`
- `apps/backend/tests/lms-endpoints-contract.integration.test.ts`

Proposed delta: Implement P4-03, P4-06, P4-07, P4-08, P4-21, P4-22, P4-23. Read approved ledger and require row for all43 grant operations incl existing platform access, all3 public and1 admin; source nonserved dispositions explicit. Test Student1/Student2, linked/unlinked Tutor, dual Tutor/CSRM analyst using each app-bound client, anonymous, no-enrolment,inactive,invalid credentials,app-disabled,seed-disabled. Each row asserts grant, scope, projection and mutation side effects; positive row executes production handler and real database, never only helper predicate. Complete served inventory using established served-operations capture harness and stable metadata, preserving existing CSRM operations; admin auth separately recorded. Strict --complete fails route/grant/security/scope/projection coverage deletion or undocumented extra operation in either direction.

Required test command:

```sh
pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js .tmp/tests-dist/tests/lms-endpoints-contract.integration.test.js
```

### Task 2: Prove transactional races, deep uploads and deletion mutation fixtures

- `apps/backend/tests/lms-endpoints-concurrency.integration.test.ts`
- `apps/backend/tests/lms-authorization-matrix.integration.test.ts`
- `scripts/lms/check-phase4-contract.test.mjs`
- `apps/backend/tests/lms-endpoints-contract.integration.test.ts`
- `apps/backend/tests/helpers/lms-endpoint-runtime.ts`

Proposed delta: Implement P4-03, P4-06, P4-07, P4-08, P4-21, P4-22, P4-23. Run both-engine concurrent start/save/submit, publish/edit/reset, materialise/practice replay, limiter increments and admin approvals with injected rollback. Assert mutable membership changes serialize with writes, no duplicate audit/effects and stale job cannot restore reset state. Include real upload option/passage chains, deeply nested marks/answers, forged parents, count/pagination leaks, released edits and absent aliases/generic CRUD. Mutation-test removal of served route, FunctionAPI, required bearer/public declaration and projection assertion; all must fail. Existing bothEngines helper may skip Postgres locally, but final gate sets LMS_PG_GATE_REQUIRED=true and must fail if unavailable.

Required test command:

```sh
pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-concurrency.integration.test.js .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js && node --test scripts/lms/check-phase4-contract.test.mjs
```

## 04-17: exact path and task ownership

### Task 1: Verify approved batch and mandatory cross-engine endpoint proof

- `.planning/workstreams/lms/phases/04-lms-endpoints-and-the-openapi-contract/04-EVIDENCE.md`

Proposed delta: Implement P4-02, P4-21, P4-22, P4-23. After approved-batch preflight, check no material plan/record/control drift, package build and strict contract complete. Reconcile shared backend latest changes through orchestrator before execution, rerun plan checks and return material amendment to approval. Require configured disposable Postgres plus explicit disposable database confirmation; missing runtime/credentials is blocking, never successful skip. Run mandatory targeted both-engine matrix/concurrency proof with remote transports replaced. Record exact revision/tree, commands, engine/tool versions, start/end/duration/exit and raw artifact paths. No historical D1/D2/D3 waiver is carried forward.

Required test command:

```sh
pnpm --dir packages/online-test-grading build && node scripts/lms/check-phase4-contract.mjs --complete && pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-concurrency.integration.test.js .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js
```

### Task 2: Record standing-gate outcomes without claiming missing evidence

- `.planning/workstreams/lms/phases/04-lms-endpoints-and-the-openapi-contract/04-EVIDENCE.md`

Proposed delta: Implement P4-02, P4-21, P4-22, P4-23. Execute the once-per-plan backend suite and once-per-phase complete CSRM standing gate listed below; task verify only validates evidence completeness and does not rerun expensive suites. Preserve CSRM tests and performance budgets unchanged. Classify any failure as blocking until independently dispositioned; do not inherit historical exceptions, manufacture baseline/delta, or edit unrelated behavior. api:check compares generated schema with orchestrator-reviewed committed contract output; if it is still an uncommitted approved change, report blocked until orchestrator records it, never commit here. Record no cross-host percentage without comparable raw baseline. Phase remains incomplete until every gate passes.

Required test command:

```sh
node scripts/lms/verify-phase4-contract-batch.mjs --approved && node scripts/lms/check-phase4-contract.mjs --complete
```

## Initial test amendments and exact bookkeeping

04-02 Task3: lms-domain-boot.integration.test.ts changes FunctionAPI count38->43 and matching title only; Roles2,Functions15,seed-disabled zeros and flag equality remain. 04-03 Task1: that boot test, lms-domain-reference.integration.test.ts and lms-domain-model.unit.test.ts replace blanket absence/empty custom-route checks with the exact route/controller paths and ledger method/path/handler/policy inventory; no core CRUD allowed. Only planned future custom routes may be absent until final --complete; unexpected routes always fail. 04-11 Task2: model test composes the one requestKey JDL line and schema delta with immutable Phase3 baseline. 04-13 Task1: model test and src/lms/model/uids.ts allow exactly one separate infrastructure UID/path/schema, preserving30 business schemas/two components and platform identity assertions. No accepted Phase3 record/control amendment is authorized. Existing scope/projection tests remain required; count assertions change only where explicitly owned in04-02.

Each implementation plan may create only its own `04-NN-SUMMARY.md` as bookkeeping: commands, actual results, limits, affected paths and pending gates; it cannot carry contract changes. 04-17 owns 04-EVIDENCE.md as an affected path. The approval manifest alone admits attributable append-only progress observations. No STATE/ROADMAP/configuration bookkeeping mutation is authorized by preparation. Ignored runtime build/test outputs are not contract inputs; no new tracked output exemption exists. Every changed record/control/plan/ledger requires renewed whole-batch review.

No backend, HTTP, grading, PostgreSQL, CSRM or performance proof is supplied by the verifier tests. The orchestrator owns the once-per-plan full backend baseline. 04-17 owns complete backend/CSRM typecheck/unit/E2E/api:check/explicit performance gates and mandatory PostgreSQL with LMS_PG_GATE_REQUIRED=true. Missing runtime or credentials block; no inherited D1/D2/D3 waiver and no invented cross-host delta. Prepare only; stop at operator checkpoint.

## Exact operation delta in this record

Request/response schemas and source dispositions are the normative row objects in lms-endpoint-contract.md; these rows bind this record to that complete ledger. New protected routes compose idambox-keycloak, global::idambox-app-enabled(application:lms), global::idambox-function-api(exact operation) and global::lms-record-scope in that order. Public/admin rows use their separately specified security. No route exists solely because it appears in this proposal.

| Row | Method and external path | operationId | FunctionAPI / role | Scope rule(s) | Projection | Owner |
|---|---|---|---|---|---|---|
| 01 | `GET /api/v1/me/access` | `current-user/get-access` | function.dashboard.dashboard.api.01 / Student,Tutor | student: self, tutor: self | existing platform access | 04-02 |
| 02 | `GET /api/v1/lms/me/profile` | `lms/get-profile` | function.profile.profile.api.01 / Student,Tutor | student: self, tutor: self | learner-profile | 04-03 |
| 03 | `PUT /api/v1/lms/me/profile` | `lms/update-profile` | function.profile.profile.api.02 / Student,Tutor | student: self, tutor: self | learner-profile | 04-03 |
| 04 | `GET /api/v1/lms/classes` | `lms/list-classes` | function.classes.classes.api.01 / Student,Tutor | student: member-classes, tutor: tutored-classes | class | 04-03 |
| 05 | `GET /api/v1/lms/classes/{classId}` | `lms/get-class` | function.classes.classes.api.02 / Student,Tutor | student: member-class, tutor: tutored-class | class | 04-03 |
| 06 | `GET /api/v1/lms/announcements` | `lms/list-announcements` | function.classes.announcements.api.01 / Student,Tutor | student: student-announcements, tutor: tutor-announcements | announcement | 04-04 |
| 07 | `GET /api/v1/lms/announcements/{announcementId}` | `lms/get-announcement` | function.classes.announcements.api.02 / Student,Tutor | student: student-announcement, tutor: tutor-announcement | announcement | 04-04 |
| 08 | `GET /api/v1/lms/materials` | `lms/list-materials` | function.classes.materials.api.01 / Student,Tutor | student: student-module-content, tutor: tutor-module-content | material | 04-04 |
| 09 | `GET /api/v1/lms/materials/{materialId}` | `lms/get-material` | function.classes.materials.api.02 / Student,Tutor | student: student-material, tutor: tutor-material | material | 04-04 |
| 10 | `GET /api/v1/lms/files/{fileId}` | `lms/get-file` | function.classes.materials.api.03 / Student,Tutor | student: student-file, tutor: tutor-file | authorized bounded private bytes | 04-05 |
| 11 | `GET /api/v1/lms/writing_homeworks` | `lms/list-writing-homeworks` | function.homework.homework.api.01 / Student | student: student-homeworks | writing-homework | 04-06 |
| 12 | `GET /api/v1/lms/writing_homeworks/{homeworkId}` | `lms/get-writing-homework` | function.homework.homework.api.02 / Student | student: student-homework | writing-homework | 04-06 |
| 13 | `GET /api/v1/lms/writing_homeworks/feed` | `lms/get-writing-homework-feed` | function.homework.homework.api.03 / Student | student: student-open-homeworks | writing-homework | 04-06 |
| 14 | `POST /api/v1/lms/writing_submissions` | `lms/create-writing-submission` | function.homework.submission.api.01 / Student | student: submission-create | writing-submission | 04-06 |
| 15 | `PUT /api/v1/lms/writing_submissions/{submissionId}` | `lms/update-writing-submission` | function.homework.submission.api.02 / Student | student: own-draft-submission | writing-submission | 04-06 |
| 16 | `POST /api/v1/lms/writing_submissions/{submissionId}/submit` | `lms/submit-writing-submission` | function.homework.submission.api.03 / Student | student: own-submittable-submission | writing-submission | 04-06 |
| 17 | `GET /api/v1/lms/writing_submissions` | `lms/list-writing-submissions` | function.submissions.read.api.01 / Student,Tutor | student: own-submissions, tutor: tutored-submissions | writing-submission | 04-06 |
| 18 | `GET /api/v1/lms/writing_submissions/{submissionId}` | `lms/get-writing-submission` | function.submissions.read.api.02 / Student,Tutor | student: student-submission, tutor: tutor-submission | writing-submission | 04-06 |
| 19 | `GET /api/v1/lms/online_tests` | `lms/list-online-tests` | function.tests.tests.api.01 / Student | student: student-tests | online-test | 04-09 |
| 20 | `POST /api/v1/lms/online_tests/{testId}/attempts` | `lms/start-online-test-attempt` | function.tests.tests.api.02 / Student | student: attempt-create | online-test-attempt | 04-09 |
| 21 | `PUT /api/v1/lms/online_tests/{testId}/attempts/{attemptId}` | `lms/save-online-test-attempt` | function.tests.tests.api.03 / Student | student: own-in-progress-attempt | online-test-attempt | 04-09 |
| 22 | `POST /api/v1/lms/online_tests/{testId}/attempts/{attemptId}/submit` | `lms/submit-online-test-attempt` | function.tests.tests.api.04 / Student | student: own-submittable-attempt | online-test-attempt | 04-10 |
| 23 | `GET /api/v1/lms/online_tests/{testId}/result` | `lms/get-online-test-result` | function.tests.tests.api.05 / Student | student: own-submitted-attempt | online-test-attempt | 04-10 |
| 24 | `GET /api/v1/lms/question_sets` | `lms/list-question-sets` | function.practice.practice.api.01 / Student | student: own-question-sets | question-set | 04-11 |
| 25 | `GET /api/v1/lms/practice/{subjectId}` | `lms/get-practice` | function.practice.practice.api.02 / Student | student: own-practice-sets | question-set | 04-11 |
| 26 | `POST /api/v1/lms/practice/{subjectId}/attempts` | `lms/create-practice-attempt` | function.practice.practice.api.03 / Student | student: practice-attempt-create | question-attempt | 04-11 |
| 27 | `GET /api/v1/lms/progress/mastery` | `lms/get-mastery` | function.progress.progress.api.01 / Student | student: own-progress | scoped aggregate only | 04-12 |
| 28 | `GET /api/v1/lms/progress/score_trend` | `lms/get-score-trend` | function.progress.progress.api.02 / Student | student: own-progress | scoped aggregate only | 04-12 |
| 29 | `GET /api/v1/lms/progress/subject_level_stats` | `lms/get-subject-level-stats` | function.progress.progress.api.03 / Student | student: own-progress | scoped aggregate only | 04-12 |
| 30 | `GET /api/v1/lms/writing_submissions/counts` | `lms/get-writing-submission-counts` | function.marking.queue.api.01 / Tutor | tutor: tutored-submissions | scoped aggregate only | 04-07 |
| 31 | `PUT /api/v1/lms/writing_submissions/{submissionId}/marking` | `lms/update-writing-marking` | function.marking.workspace.api.01 / Tutor | tutor: tutor-submission | writing-submission | 04-07 |
| 32 | `POST /api/v1/lms/writing_submissions/{submissionId}/ai_feedback_jobs` | `lms/request-writing-feedback` | function.marking.workspace.api.02 / Tutor | tutor: tutor-submission | closed unavailable error after admission/scope; no success/job payload | 04-07 |
| 33 | `GET /api/v1/lms/writing_submissions/{submissionId}/ai_feedback_jobs/latest` | `lms/get-latest-writing-feedback` | function.marking.workspace.api.03 / Tutor | tutor: tutor-submission | job | 04-07 |
| 34 | `POST /api/v1/lms/writing_submissions/{submissionId}/reset` | `lms/reset-writing-submission` | function.marking.workspace.api.04 / Tutor | tutor: tutor-submission | writing-submission | 04-07 |
| 35 | `POST /api/v1/lms/writing_submissions/{submissionId}/publish` | `lms/publish-writing-mark` | function.marking.publish_api.api.01 / Tutor | tutor: tutor-submission | writing-submission | 04-07 |
| 36 | `GET /api/v1/lms/online_tests/{testId}/preview` | `lms/preview-online-test` | function.tests.tutor_insights.api.01 / Tutor | tutor: tutored-module-test | online-test | 04-10 |
| 37 | `GET /api/v1/lms/online_tests/{testId}/score_stats` | `lms/get-test-score-stats` | function.tests.tutor_insights.api.02 / Tutor | tutor: tutored-module-test | scoped aggregate only | 04-12 |
| 38 | `GET /api/v1/lms/online_tests/{testId}/kp_cohort` | `lms/get-test-kp-cohort` | function.tests.tutor_insights.api.03 / Tutor | tutor: tutored-module-test | scoped aggregate only | 04-12 |
| 39 | `GET /api/v1/lms/modules` | `lms/list-modules` | function.classes.classes.api.03 / Student,Tutor | student: student-modules, tutor: tutor-modules | module | 04-03 |
| 40 | `GET /api/v1/lms/modules/{moduleId}` | `lms/get-module` | function.classes.classes.api.04 / Student,Tutor | student: student-module, tutor: tutor-module | module | 04-03 |
| 41 | `GET /api/v1/lms/class_recordings/{recordingId}` | `lms/get-class-recording` | function.classes.materials.api.04 / Student,Tutor | student: student-class-recording, tutor: tutor-class-recording | class-recording | 04-05 |
| 42 | `GET /api/v1/lms/homework_videos/{videoId}` | `lms/get-homework-video` | function.classes.materials.api.05 / Student,Tutor | student: student-homework-video, tutor: tutor-homework-video | homework-video | 04-05 |
| 43 | `POST /api/v1/lms/question_sets/materialize` | `lms/materialize-question-set` | function.practice.practice.api.04 / Student | student: materialize-owned-attempt | question-set | 04-11 |
| 44 | `GET /api/v1/lms/public/campuses` | `lms/list-public-campuses` | none / public | Enabled app; selection labels/ids only; rate limited | selection labels and documentIds only | 04-13 |
| 45 | `GET /api/v1/lms/public/classes` | `lms/list-public-classes` | none / public | Enabled app; selectable class/campus summaries only; rate limited | selection labels and documentIds only | 04-13 |
| 46 | `POST /api/v1/lms/enrolments` | `lms/create-enrolment` | none / public | Bounded pending lead; supported stored fields; shared limiter | generic identical accepted/duplicate acknowledgment | 04-14 |
| 47 | `POST /lms/enrolments/{enrolmentId}/approve` | `lms/admin-approve-enrolment` | none / admin | Separate RBAC; serialized existing pending lead | authorized admin approval result; no raw contact/token/credential | 04-15 |

## Amendment 1 (2026-11-06): grade the pending Phase 4 delta in the shared contract tests

Affected workstreams: **csrm, lms, iam**. Status: pending whole-batch approval of the amended batch.

**Why.** 04-02 Task 2 documents all 46 LMS operations in `docs/references/specification.json` before any route serves them. The once-per-plan backend suite then fails four shared contract tests (3,681 pass / 4 fail at `5e8392e1`), and as first approved no plan could fix them: `docs/references/served-operations.json` changed only in 04-16, and the three test files were covered by no plan. One of them (the Phase 3 transport test) could never pass, because it requires the user bearer on every `/v1/lms` path and the batch approves three public operations. The drift-check test also pinned a pending count that 04-02 Task 3 is designed to change.

**Proposed delta (04-02 Task 4, tests and inventory only; no production code, spec, catalogue or route change).** The approved ledger is the operationCoverage JSON of `docs/contract-gaps/lms-endpoint-contract.md`; the tests read it from that record.

- `apps/backend/tests/served-operations.integration.test.ts`: an unmounted documented `/api/v1/lms` operation is spec-only with the reason "approved Phase 4 LMS operation (ledger row NN), served by plan 04-MM" only when it is a ledger row; any other one still fails `SPEC_ONLY_WITHOUT_REASON`. A mounted `/api/v1/lms` route must be a ledger row. A protected row is graded against the LMS bootstrap catalogue and must name exactly its ledger functionAPI. The three public rows carry no FunctionAPI and public security. Anything else fails `NOT_CATALOGUED` or a new `LMS_NOT_IN_LEDGER`. CSRM catalogue grading, `UNSERVED_REASONS`, the SCIM rules and every existing problem code are unchanged.
- `apps/backend/tests/contract-catalogue.integration.test.ts`: assert the Phase 4 delta exactly, then remove it before the user-bearer loop. The delta is every `/v1/lms` path and every `Lms*` schema, none present before this batch. Protected rows declare the user bearer and the three public rows declare `[]`. This is the pattern already used for the Phase 19.1 and LMS record 6 deltas, so `USER_BEARER_OPERATION_COUNT` (129) and the existing-contract digest stay exactly as they are.
- `apps/backend/tests/lms-transport-contract.unit.test.ts`: every `/v1` human operation still requires exactly the shared user bearer, except exactly the three approved public LMS operations, which must declare `security: []`.
- `scripts/lms/check-phase4-contract.test.mjs`: the pinned pending count becomes the assertion that every pending item is an approved ledger row not yet served, and that no catalogue or registry reconciliation marker remains.
- `docs/references/served-operations.json`: regenerated in 04-02 Task 4. It is also regenerated in the last task of each plan that mounts routes: 04-03, 04-04, 04-05, 04-06, 04-07, 04-09, 04-10, 04-11, 04-12, 04-13, 04-14 and 04-15, as well as 04-16, which already owned it. Each regeneration records the newly served ledger rows.

**Effect.** csrm: no behaviour, grant, route or contract byte changes. Its contract checks keep every existing assertion, count and digest, and they still refuse any undocumented change. lms: unapproved or wrongly granted LMS operations are refused by the same tests while routes land plan by plan. iam: the SCIM rules are unchanged.

**Compatibility and rollback.** Test and inventory files only. Revert 04-02 Task 4 together with the spec additions of Task 2. Progress observations 1-3 stay valid: the amended manifest sets `progressBase` to the first reviewed revision `9251e37af8e41c926475a7d6aeba7b82adc6885c`.

**Tests.** 04-02 Task 4 runs the drift-check test and the three backend test files. The 04-02 backend suite is then re-run once, and must pass before 04-03 starts.

## Amendment 2 (2026-11-06): keep LMS operations in their own inventory section

Affected workstreams: **csrm, lms, iam**. Status: pending whole-batch approval of the amended batch.

**Why.** Under amendment 1, served LMS routes join the inventory's existing `served` array in `docs/references/served-operations.json`. CSRM consumers take that array as their own complete set. Once 04-03 served six LMS routes, the backend suite failed 2 tests (3,700 pass / 2 fail at `f444609c`). The CSRM authorization matrix reported `MATRIX_ROW_MISSING` for the LMS operations, and `lms-transport-identity.unit.test.ts` pins 132 served human routes. Both would recur with every serving plan, neither file is covered by any plan, and the standing gate requires the CSRM authorization-matrix test unchanged.

**Proposed delta (04-03 Task 4, one test file and the inventory).** `apps/backend/tests/served-operations.integration.test.ts` writes every mounted `/api/v1/lms` route into a new `lms.served` array, and every documented but unmounted ledger row into `lms.specOnly`. Row shapes, grading and problem codes stay as amendment 1 set them: ledger membership, exact FunctionAPI, operationId, security, and the three public rows. Those rows stay out of the existing `served` and `specOnly` arrays, which return to exactly the CSRM, SCIM and platform content they held before Phase 4. The checked-in drift comparison still covers the whole file, so an unapproved, ungranted or wrongly secured LMS route still fails. `docs/references/served-operations.json` is regenerated here, and later serving plans regenerate it as amendment 1 provides.

**Effect.** csrm: `apps/backend/tests/authorization-matrix.integration.test.ts`, its fixture, `lms-transport-identity.unit.test.ts`, the contract-catalogue test and the CSRM web tests that read the inventory are all unchanged, and they see their previous set. lms: served LMS routes have no matrix completeness check until 04-16 adds the LMS authorization matrix, which owns `docs/references/served-operations.json` and grades the `lms` section. Until then each plan's HTTP tests and the served-operations grading cover them. iam: unchanged.

**Compatibility and rollback.** Test and inventory only. Revert 04-03 Task 4 to return to the amendment 1 layout. Progress observations 1-7 stay valid; `progressBase` is unchanged.

**Tests.** 04-03 Task 4 runs the served-operations, authorization-matrix, transport-identity and contract-catalogue tests. The 04-03 backend suite is then re-run once, and must pass before 04-04 starts.

## Amendment 3 (2026-11-07): admit the approved playback router in the class-recording type

Affected workstreams: **lms**. Status: pending whole-batch approval of the amended batch.

**Why.** 04-05 Task 2 places the approved playback router and controller in `apps/backend/src/api/lms-class-recording/` (`routes/playback.ts`, `controllers/playback.ts`), as its plan lists. The Phase 3 test `apps/backend/tests/lms-domain-content.integration.test.ts`, "video types have no files beyond their content-type schema", pins that directory to its schema alone. The 04-05 backend suite at `6c8e69e9` therefore fails 4 tests (3,715 pass / 4 fail): that subtest and its parent, once with LMS on and once with LMS off. No plan covers the test file. Among the planned route homes, `lms-class-recording` is the only directory a Phase 3 test pins to its schema; `lms-homework-video` gains no files in Phase 4.

**Proposed delta (04-05 Task 3, one test file).** In that subtest, `lms-class-recording` may hold exactly its schema plus `controllers/playback.ts` and `routes/playback.ts`; `lms-homework-video` keeps the schema-only pin. Any other file in either directory, such as a generic core router, still fails. No production code, route, schema, spec, catalogue or inventory changes.

**Effect.** lms: the content-type guard keeps refusing generic controllers, services and routers on both video types and admits only the reviewed playback files. csrm and iam: unchanged.

**Compatibility and rollback.** Test only. Revert 04-05 Task 3 together with 04-05 Task 2. Progress observations 1-12 stay valid; `progressBase` is unchanged.

**Tests.** 04-05 Task 3 runs `lms-domain-content.integration.test.ts`. The 04-05 backend suite is then re-run once, and must pass before 04-06 starts.

## Amendment 4 (2026-11-07): align three scope rules with the approved request fields

Affected workstreams: **lms**. Status: pending whole-batch approval of the amended batch.

**Why.** Three body-reading entity rules in `apps/backend/src/lms/scope/predicates.ts`, written in Phase 4 plan 04-02, read Phase 3 relation names instead of the approved request fields in `docs/references/specification.json`: `submission-create` read `writingHomework` (approved `LmsCreateWritingSubmissionRequest` field: `homeworkId`); `own-in-progress-attempt` reads `answers[].question` (approved `LmsSaveOnlineTestAttemptRequest` field: `answers[].questionId`); `practice-attempt-create` reads `questionSet`, `questionSetItem` and `question` (approved `LmsCreatePracticeAttemptRequest` fields: `questionSetId`, `itemId`, `questionId`). Because request validation refuses those old keys, each rule denies every valid request. 04-06 Task 1 aligned `submission-create` within its covered file. The unit test `apps/backend/tests/lms-record-scope.unit.test.ts`, covered only by completed 04-02, pins all three old keys, so it now fails 1 of 22 and would fail again in 04-09 and 04-11. No approved record names the old keys.

**Proposed delta (04-06 Task 3, two files).** `own-in-progress-attempt` reads `answers[].questionId`, and `practice-attempt-create` reads `questionSetId`, `itemId` and `questionId`, with unchanged checks (owned attempt in progress on the route's test and each question on that test; owned set within the route's subject, item in that set, question on that item; a client `student` denies). In the unit test, the three rules' request bodies use the approved field names, and each existing refusal case is kept. No route, schema, spec, catalogue, inventory or other test changes.

**Effect.** lms: the scope rules admit exactly the approved request shapes, and every existing refusal still applies; 04-09 and 04-11 serve these operations without a further scope change. csrm and iam: unchanged.

**Compatibility and rollback.** Scope rules and one unit test. Revert 04-06 Task 3, and the `submission-create` line of 04-06 Task 1, to return to the 04-02 rules. Progress observations 1-14 stay valid; `progressBase` is unchanged.

**Tests.** 04-06 Task 3 runs `lms-record-scope.unit.test.ts` and the writing HTTP test. The 04-06 backend suite is then run once, and must pass before 04-07 starts.

## Amendment 5 (2026-11-07): give four route-adding tasks the router or controller their routes need

Affected workstreams: **lms**. Status: pending whole-batch approval of the amended batch.

**Why.** The normative ledger in `docs/contract-gaps/lms-endpoint-contract.md` names each row's route file, controller file and handler. In four tasks the action adds routes or handlers whose ledger files are listed only in a sibling task of the same plan, and the batch verifier admits a progress observation only for paths in that task's own file list. 04-06 Task 2 must serve rows 17-18 (`student-writing.listWritingSubmissions`, `student-writing.getWritingSubmission`) but lists neither `apps/backend/src/api/lms-writing-submission/routes/student-writing.ts` nor `apps/backend/src/api/lms-writing-submission/controllers/student-writing.ts`; 04-07 Task 2 adds counts and feedback request/latest (rows 30, 32, 33) but lacks `apps/backend/src/api/lms-writing-submission/routes/tutor-writing.ts`; 04-09 Task 2 adds the attempt save (row 21) but lacks `apps/backend/src/api/lms-online-test/routes/attempts.ts`; 04-10 Task 1 wires the attempt submit (row 22, `attempts.submitOnlineTestAttempt`) but lacks `apps/backend/src/api/lms-online-test/controllers/attempts.ts`. Each path is already covered for its plan by the same record. A mechanical check of all 47 ledger rows finds no other case. 04-06 Task 2 was committed at `24105804` with the two submission files, the verifier refused its progress observation, and it was reverted at `4fd94961`; no observation records it.

**Proposed delta (task file lists only).** In `docs/contract-gaps/lms-writing-transitions.md`, `docs/contract-gaps/lms-attempt-grading.md` and the four plans, add exactly those paths to those tasks' file lists: 04-06 Task 2 gains the submission router and controller (Task 1 routes and actions stay unchanged); 04-07 Task 2 gains the Tutor writing router; 04-09 Task 2 gains the attempts router; 04-10 Task 1 gains the attempts controller. No ledger row, handler, route, schema, spec, catalogue, coverage or test changes.

**Effect.** lms: each route-adding task can mount its ledger routes with their ledger handlers. csrm and iam: unchanged.

**Compatibility and rollback.** Task file lists only. Progress observations 1-14 stay valid; `progressBase` is unchanged. After approval, 04-06 Task 2 is re-applied as a new commit (the reviewed content of `24105804`) and recorded as observation 15.

**Tests.** No new test. 04-06 Task 2 re-runs the writing HTTP test and regenerates the served-operations inventory; the 04-06 backend suite then runs once.

## Amendment 6 (2026-11-07): the record-scope integration test sends the approved attempt-save field

Affected workstreams: **lms**. Status: pending whole-batch approval of the amended batch.

**Why.** Amendment 4 aligned `own-in-progress-attempt` with the approved `LmsSaveOnlineTestAttemptRequest` field `answers[].questionId` and updated the unit test, but the Phase 3 integration test `apps/backend/tests/lms-record-scope.integration.test.ts`, covered by no Phase 4 plan, still sends `answers[].question` in two calls. The 04-06 backend suite at `d75553c2` fails one test there (3,766 tests, 3,728 pass, 2 fail counting its parent, 36 skipped): the in-progress save is denied. Its foreign-question refusal still passes, but only because the field is missing, so it no longer proves that a question from another test is refused. No other test sends a pre-contract key to a scope rule.

**Proposed delta (04-06 Task 4, one file).** In that test, the two attempt-save request bodies use `answers[].questionId`; every expected result is kept. No rule, route, schema, spec, catalogue, inventory or other test changes.

**Effect.** lms: the integration test again proves the admitted in-progress save and the refused foreign question. csrm and iam: unchanged.

**Compatibility and rollback.** One test file. Revert 04-06 Task 4 together with 04-06 Task 3. Progress observations 1-16 stay valid; `progressBase` is unchanged.

**Tests.** 04-06 Task 4 runs `lms-record-scope.integration.test.ts`. The 04-06 backend suite is then re-run once, and must pass before 04-07 starts.

## Amendment 7 (2026-11-07): the grading package resolves its build tooling inside its own boundary

Affected workstreams: **lms**. Status: pending whole-batch approval of the amended batch.

**Why.** 04-08 Task 1 (`478d1061`) built `@idambox/online-test-grading` before it could be linked into the workspace, so its `tsconfig.json` extends `../typescript-config/base.json` by relative path and reads Node types from `../../apps/backend/node_modules/@types`, and its build script runs the backend's installed TypeScript by path. The workspace boundary check `scripts/lms/check-package-boundaries.test.mjs` refuses a shared package that reaches into an application or a sibling by relative path: since `478d1061` it fails one test (10 of 11 pass, `packages/online-test-grading/tsconfig.json:1: applicationImports`). That check is not part of the backend suite, so the 04-08 and 04-09 suites stayed green. 04-10 Task 1 has now linked the package into the workspace, so it can declare its own tooling. The fix touches the package's `package.json` and `tsconfig.json`, which only completed 04-08 covers.

**Proposed delta (04-10 Task 3, three files).** `packages/online-test-grading/package.json` declares the dev dependencies `@idambox/typescript-config` (`workspace:*`), `@types/node` 24.10.0 and `typescript` 5.9.3 (the versions `packages/strapi-client` already uses), and its build script is `tsc -p tsconfig.json`. `packages/online-test-grading/tsconfig.json` extends `@idambox/typescript-config/base.json` and drops the `typeRoots` path. `pnpm-lock.yaml` gains only those three dev-dependency entries, written by `pnpm install --offline --ignore-scripts` with nothing downloaded. No source, test, export, runtime behaviour, backend script, spec, catalogue or inventory changes.

**Effect.** lms: the grading package builds and tests with its own tooling and passes the boundary check; the backend's `grading:build` step is unchanged. csrm and iam: unchanged.

**Compatibility and rollback.** Three files. Revert 04-10 Task 3 alone; the package then builds as it did after 04-08. Progress observations 1-26 stay valid; `progressBase` is unchanged.

**Tests.** A local trial at `0719e80b`, restored before review, passed: offline install with nothing downloaded; package build and 11/11 package tests; `check-package-boundaries.test.mjs` and `workspace-packages.test.mjs` 17/17; backend compile. 04-10 Task 3 runs the same commands, and the 04-10 backend suite then runs once and must pass before 04-11 starts.

## Amendment 8 (2026-11-08): Phase 3 model tests follow the approved retry-key registration and index

Affected workstreams: **lms**. Status: pending whole-batch approval of the amended batch.

**Why.** 04-11 Task 2 (`f7f10078`) implements the approved private `requestKey` on `LmsQuestionAttempt` (record lms-practice-progress-api). Two parts of it reach Phase 3 tests that no 04-11 task lists. First, `registerPracticeMastery` now registers the backfill and NOT NULL step on Strapi's `strapi::content-types.beforeSync` hook, through `strapi.hook(name).register(fn)`. The stub Strapi objects in `lms-domain-content.unit.test.ts`, `lms-domain-online-test.unit.test.ts` and `lms-domain-writing.unit.test.ts` have no `hook` member, so `registerLmsModel` throws `strapi.hook is not a function` and all 20 of their tests fail before any assertion runs. Second, the approved physical uniqueness adds the named index `lms_question_attempts_request_key_uq` to `LMS_DATABASE_KEYS`; `lms-domain-invariants.integration.test.ts` pins the exact list of sixteen names and fails one test. These are the 21 remaining failures of the 04-11 backend suite at `1d295c15` (3,833 tests, 23 failed). The other two failures, from the IdamBox user-write discipline scan, were fixed inside 04-11's approved files (`61296933`, observation 31).

**Proposed delta (04-11 Task 4, four test files: `apps/backend/tests/lms-domain-content.unit.test.ts`, `apps/backend/tests/lms-domain-online-test.unit.test.ts`, `apps/backend/tests/lms-domain-writing.unit.test.ts` and `apps/backend/tests/lms-domain-invariants.integration.test.ts`).** Each of the three unit stubs gains the single member `hook: () => ({ register: () => undefined })`. The invariants test inserts `lms_question_attempts_request_key_uq` after `lms_question_set_items_item_key_uq` in its expected list and says "seventeen" instead of "sixteen" in that test's title. Every existing assertion is kept. No production source, other test, spec, catalogue or inventory change.

**Effect.** lms: the Phase 3 model tests run against a stub that registers the model as Strapi does, and the invariants test pins the approved seventeen indexes. csrm and iam: unchanged.

**Compatibility and rollback.** Four test files. Revert 04-11 Task 4 together with 04-11 Task 2. Progress observations 1-31 stay valid; `progressBase` is unchanged.

**Tests.** A local trial at `165e3913`, restored before review, passed: both type checks, and the four files 37 tests, 36 pass, 0 fail, 1 PostgreSQL-gated skip. 04-11 Task 4 runs the same commands, and the 04-11 backend suite then runs once and must pass before 04-12 starts.

## Amendment 9 (2026-11-08): the Phase 3 invariants test names the approved bucket unique index

Affected workstreams: **lms**. Status: pending whole-batch approval of the amended batch.

**Why.** 04-13 Task 3 (`ab363db3`) installs the approved physical unique key on `bucketKey` of the private rate-limit bucket (record lms-public-enrolment-api, "Physical unique bucketKey on both engines") as `lms_public_rate_limit_buckets_bucket_key_uq` in `LMS_DATABASE_KEYS`. `apps/backend/tests/lms-domain-invariants.integration.test.ts` pins the exact list of seventeen names (amended to seventeen by amendment 8) and fails one test. No 04-13 task lists that file. Before Task 3 ran, a trial of the key with the Task 1 registry ran the 13 test files that read the LMS type registry or the index list: 161 pass, and the only failures were this test and its parent. After Task 3, the six test files that read the middleware configuration pass 60/60.

**Proposed delta (04-13 Task 4, one test file: `apps/backend/tests/lms-domain-invariants.integration.test.ts`).** Append `lms_public_rate_limit_buckets_bucket_key_uq` after `lms_event_logs_dedupe_key_uq` in the expected index-name list and say "eighteen" instead of "seventeen" in that test's title. Every existing assertion is kept. No production source, other test, spec, catalogue or inventory change.

**Effect.** lms: the invariants test pins the approved eighteen indexes. csrm and iam: unchanged.

**Compatibility and rollback.** One test file. Revert 04-13 Task 4 together with 04-13 Task 3. Progress observations 1-37 stay valid; `progressBase` is unchanged.

**Tests.** A local trial at `d98a710c`, restored before review: the test fails at that revision (17 tests, 14 pass, 2 fail, 1 PostgreSQL-gated skip) and passes with the delta (16 pass, 0 fail, 1 skip). 04-13 Task 4 runs the same command, and the 04-13 backend suite then runs once and must pass before 04-14 starts.

## Amendment 10 (2026-11-08): a malformed public form never reaches the error log, and progress routes are literal

Affected workstreams: **lms**. Status: pending whole-batch approval of the amended batch.

**Why.** Two defects outside 04-14's approved files. (1) 04-14 Task 2 asserts that no submitted name, email or phone appears in any response or captured server log (record lms-public-enrolment-api: "public response/logs never include them"). With a malformed JSON body the shared `strapi::body` parser throws an error that carries the raw request text in its `body` property, and `strapi::errors` logs that error, so every submitted personal value reaches the log. The response itself is a generic 400. Only the 04-13 public body middleware `apps/backend/src/middlewares/lms-public-body.ts`, which wraps the parser for this route, can strip the text before it is logged. Task 2 (`4bb2a731`) was committed without the malformed-JSON row so the tree stays green; every other Task 2 assertion passes. (2) The shared contract check `scripts/lms/check-phase4-contract.test.mjs` reads route metadata literally and has failed since 04-12 Task 1 (`275608ec`): `apps/backend/src/api/lms-learner-profile/routes/progress.ts` builds its three routes from an array ("Nonliteral route metadata requires explicit verification"). The check is not part of the backend suite.

**Proposed delta (04-14 Task 3, three files: `apps/backend/src/middlewares/lms-public-body.ts`, `apps/backend/tests/lms-endpoints-enrolment.integration.test.ts`, `apps/backend/src/api/lms-learner-profile/routes/progress.ts`).** In the middleware, for the enrolment route only, catch a downstream error around the existing `await next()`, delete its `body` property and rethrow it otherwise unchanged. In the test, restore the malformed-JSON row (expected 400) in the transport refusal subtest and its original title. In progress.ts, write the three existing routes as literal objects with unchanged method, path, handler, auth and policy chain. No other route, middleware order, parser setting, production source, test, spec, catalogue or inventory change.

**Effect.** lms: malformed public forms stay a generic 400 and no longer log submitted personal data; the progress routes serve exactly as before and the contract check passes. csrm and iam: unchanged; other routes never enter the changed middleware branch.

**Compatibility and rollback.** Three files. Revert 04-14 Task 3 as one change. Progress observations 1-40 stay valid; `progressBase` is unchanged.

**Tests.** A local trial at `4d21b494`, restored before review. Without the middleware change, the restored malformed-JSON row fails the enrolment test (29 tests, 21 pass, 8 fail; the malformed-JSON subtest and, through the shared log capture, every later subtest). Without the progress change, the contract check fails as above. With all three changes: the enrolment, public, progress, domain model and served-operations tests 106 tests, 103 pass, 0 fail, 3 PostgreSQL-gated skips; the contract check 23/23; the LMS control scripts 436 tests, 435 pass, 1 fail. That failure (`scripts/lms/verify-visual-evidence.test.mjs`, input digest mismatch for `apps/csrm/next.config.ts`) also fails at `4d21b494` without these changes; the input was changed by the CSRM demo commit `80a1fa7b`, it is CSRM visual evidence and it is not part of this amendment. 04-14 Task 3 runs the same commands, and the 04-14 backend suite then runs once and must pass before 04-15 starts.

## Amendment 11 (2026-11-08): admin approval action id, registration timing and the contract check

Affected workstreams: **lms**; csrm and iam test fakes only. Status: pending whole-batch approval of the amended batch.

**Why.** Three findings while running 04-15 Task 1, all verified against the installed Strapi 5.51 packages.

1. The record (lms-public-enrolment-api, "Admin registration" and 04-15 Task 1) says to register uid `lms.enrolment.approve` "without pluginName" and that the framework then derives `admin::lms.enrolment.approve`. The installed `@strapi/admin` `computeActionId` derives `api::lms.enrolment.approve` when pluginName is absent and `admin::lms.enrolment.approve` only for pluginName `admin`. With the record's wording the route's `admin::hasPermissions` check names an action that is never registered, and a permitted admin is refused (403, "Policy Failed", observed over HTTP).
2. The record places the registration in bootstrap. The installed core runs plugin bootstraps (the admin bootstrap calls `cleanPermissionsInDatabase`, deleting stored permissions whose action is unknown) before the application bootstrap. A grant stored for an action registered in the application bootstrap is therefore deleted on every start.
3. The shared contract check `scripts/lms/check-phase4-contract.mjs` cannot accept any valid installation of ledger row 47: it compares an installed path with the external path `/lms/enrolments/{enrolmentId}/approve` without the router prefix, and it requires a string-literal handler, while the record requires a direct handler function (ledger handler `directApprovalHandler`) on a type-admin router with prefix `/lms`. Its test also asserts that complete mode refuses, which stops holding once every row is served.

Declaring the action from the application register lifecycle (point 2) breaks two existing boot unit tests whose fake Strapi has no `service` member (`keycloak-provisioning.unit.test.ts`, 2 tests) or no `db` member for the bootstrap guard subscription (`ai-run-boot.unit.test.ts`, 3 tests). Neither file, nor either check file, is listed by a 04-15 task.

**Proposed delta (04-15 Task 1 gains four files: `apps/backend/tests/ai-run-boot.unit.test.ts`, `apps/backend/tests/keycloak-provisioning.unit.test.ts`, `scripts/lms/check-phase4-contract.mjs`, `scripts/lms/check-phase4-contract.test.mjs`).** This section supersedes the record sentences above:

- `actionProvider.registerMany([{ uid: "lms.enrolment.approve", pluginName: "admin", section: "settings", displayName: "Approve LMS enrolment", category: "LMS" }])` is started from the application register lifecycle and awaited in bootstrap before `strapi.server.routes` mounts the route. The external action id stays `admin::lms.enrolment.approve`, as decision 7 and the ledger security text state; nothing in the ledger, spec or catalogue changes. If the action was not declared, `admin::hasPermissions` refuses every request.
- The route handler is the named function `directApprovalHandler`; its policies are `global::idambox-app-enabled` {application:"lms"}, `admin::isAuthenticatedAdmin`, then `admin::hasPermissions` with the action, and `auth.scope` names the same action.
- The two fakes gain `service: () => ({ actionProvider: { registerMany: async () => undefined } })`; ai-run-boot also gains `db: { lifecycles: { subscribe: () => undefined } }`. Every existing assertion is kept.
- The contract check exports `servesOperation(o, route)`, which also matches a route whose router `prefix` plus path equals the ledger path; `routeMetadata` records the router prefix and accepts a named function reference as the handler (compared with the ledger handler); the check test uses the same helper, asserts complete mode passes once nothing is pending and still refuses (`Pending implementation: 1`) when the admin route is removed.

**Effect.** lms: a permitted admin can approve and stored approval grants survive restart. csrm and iam: two test fakes gain stubs; no production behaviour changes.

**Compatibility and rollback.** Four extra files in 04-15 Task 1. Revert them with Task 1. Progress observations 1-41 stay valid; `progressBase` is unchanged.

**Tests.** A local trial of the whole Task 1 at `98905c3f` (saved, restored before review): the approval test 25 tests, 24 pass, 0 fail, 1 PostgreSQL-gated skip, including a test that runs the admin `cleanPermissionsInDatabase` service and keeps the stored approval grant while deleting an unregistered one; with the two boot unit tests, the LMS model, invariants and boot tests, the identity write-discipline unit test, enrolment and served-operations tests: 193 tests, 189 pass, 0 fail, 4 skips; the contract check 23/23; the LMS control scripts 436 tests, 435 pass, 1 fail (the known CSRM visual-evidence failure from `80a1fa7b`, unrelated). Without pluginName `admin` the permitted-admin HTTP test is refused with 403; without the stubs the two boot unit files fail 5 tests. 04-15 Task 1 runs its command plus the two boot unit tests and the contract check, and the 04-15 backend suite then runs once and must pass before 04-16 starts.

## Amendment 12 (2026-11-08): served projections match the approved response schemas

Affected workstreams: **lms, csrm** (additive generated declarations only). Status: pending whole-batch approval of the amended batch.

**Why.** 04-16 Task 1 validates every positive response of all 47 rows against its OpenAPI response schema over HTTP. Three defects in the served projections, all in `apps/backend/src/lms/scope/projection.ts`, and one omission in the approved schemas:

1. Empty fields are served as `null`. The approved response schemas declare those fields as optional strings, integers or objects, never null: own learner profile (guardian, address, school and campus fields), classes, modules, homework, recordings, criteria and nested references. The player projections already omit empty fields; the shared scalar copy and relation helpers did not.
2. `tutorRubric` and `aiDraftRubric` are stored as JSON text and served as that text. The approved schemas declare the parsed criterion list (`[{criterionId, points}]`), so Tutor marking views and released Student views break their schema.
3. The Phase 3 projection table (lms-domain-record-scope, "Class, member": "Tutor branch adds `students` (safe persons)"; the Tutor views carry `student` (safe person)) is served as accepted in 03-14, but the Phase 4 response schemas omit both: `LmsClassSafe` and the inline class items of `LmsListClassesResponse` and `LmsGetClassResponse` have no `students`, and `LmsWritingSubmissionTutorSafe` has no `student`. Removing them would leave a Tutor unable to tell whose class roster or submission they are reading; the approved person projection is `documentId` and `displayName` only.

The fix also changes three existing test files: `lms-release-projection.unit.test.ts` (Phase 3) and `lms-endpoints-writing-student.integration.test.ts` (04-06) store free-text rubrics and expect `image: null` / `releasedAt` on unreleased rows. None of these files is listed by a 04-16 task.

**Proposed delta (04-16 Task 1 gains six files: `apps/backend/src/lms/scope/projection.ts`, `docs/references/specification.json`, `apps/backend/src/lms/http/schemas.ts`, `apps/csrm/src/lib/api/generated/schema.d.ts`, `apps/backend/tests/lms-release-projection.unit.test.ts`, `apps/backend/tests/lms-endpoints-writing-student.integration.test.ts`).**

- Ledger schemas (this amendment, record lms-endpoint-contract): `LmsClassSafe` and the class items of `LmsListClassesResponse` and `LmsGetClassResponse` gain optional `students` (array of `LmsPersonSafe`); `LmsWritingSubmissionTutorSafe` gains optional `student` (`LmsPersonSafe`). No other schema, operation, field list, grant or scope changes; the schema count stays 93. Student views never carry either field (the projector adds them only on the Tutor branch, and the owner of a submission always gets the Student view).
- `specification.json` and `LMS_SCHEMAS` in `schemas.ts` gain the same properties, so the contract check's exact equality holds; `pnpm --dir apps/csrm api:generate` adds the two optional declarations to the CSRM generated types (no CSRM source change).
- `projection.ts`: the shared scalar copy and the relation helper omit a null value instead of serving it; the writing-submission projector parses stored rubric JSON and omits a rubric that is not a JSON list. No field is added to or removed from any allowlist.
- The two tests store rubrics as JSON criterion lists, expect omitted empty values, and keep every other assertion.
- 04-16 Task 1 records the admin route (row 47) in the matrix and in the strict `--complete` check (admin session, permission and LMS-bearer refusal); the served-operations inventory stays content-API only, as amendment 2 set it, and is regenerated by the existing harness.
- The matrix asserts the established platform outcomes: a presented credential that does not resolve (bad signature, expired) is 403 (docs/adr/0004), and a person without an LMS enrolment is an implicit-birthright Student who sees empty collections, a 404 own profile and 403 records.

**Effect.** lms: every served response matches its approved schema; Tutors keep the reviewed safe-person roster and submission owner. csrm: two additive optional properties in generated types; no behaviour, grant or test change. iam: unchanged.

**Compatibility and rollback.** Additive optional schema properties; null-to-omitted is allowed by every affected schema because none of the fields is required. Revert the six files with Task 1 and this record section with the amendment. Progress observations 1-43 stay valid; `progressBase` is unchanged.

**Tests.** A local trial of the whole change at `a55cb0b4` (saved, restored before review): the new matrix and contract tests with the two changed tests and the 04-03 academic test, 736 tests, 736 pass, 0 fail; every LMS backend test with the served-operations and CSRM authorization-matrix tests, 1,640 tests, 1,605 pass, 0 fail, 35 skips; the LMS contract control tests 201/201; `pnpm --dir apps/csrm typecheck` passes; the contract check `--complete` 47 operations, 0 pending. 04-16 Task 1 runs its command plus those three test files and the contract check.

## Amendment 13 (2026-11-08): a released own submission nested in homework keeps its release projection

Affected workstreams: **lms, csrm** (additive generated declarations only). Status: pending whole-batch approval of the amended batch.

**Why.** 04-16 Task 2 adds deep fixtures to the contract test, including a Student's released own submission nested in homework list, detail and feed responses (rows 11, 12 and 13). The served projection follows the approved record (lms-writing-transitions 04-06: the own Student projection "after release includes only reviewed release fields, never advisory drafts"; row 12 branch rule "release projection"; the Phase 3 table projects nested submissions with the submission constructor). The approved response schemas declare those nested items as the draft-only `LmsWritingSubmissionSafe`, so the released fields (`tutorFeedback`, `tutorCorrection`, `tutorRubric`, `finalScore`, `markedAt`, `releasedAt`) fail the schema. Rows 17 and 18 already express the same rule as `anyOf` the draft and released shapes.

The trial also found a test-only injection fault: a fault injected after the approval's audit row is stored is recovered as a dedupe winner by `appendLmsEvent` (correct for real races), so the rollback case injects before that insert.

**Proposed delta (04-16 Task 2 gains three files: `docs/references/specification.json`, `apps/backend/src/lms/http/schemas.ts`, `apps/csrm/src/lib/api/generated/schema.d.ts`).**

- Ledger schemas (this amendment, record lms-endpoint-contract): the nested `submissions` items of `LmsListWritingHomeworksResponse`, `LmsGetWritingHomeworkResponse` and `LmsGetWritingHomeworkFeedResponse` become `anyOf` `LmsWritingSubmissionSafe` and `LmsWritingSubmissionReleasedSafe`. The Tutor shape is not admitted: those rows are Student-only, and a Tutor's own record always takes the Student projection. No production code, operation, grant, scope, allowlist or schema count changes (93). `LmsWritingHomeworkSafe` (nested in module responses, which never populate submissions) is unchanged.
- `specification.json` and `LMS_SCHEMAS` gain the same unions; `pnpm --dir apps/csrm api:generate` widens the three generated `submissions` element types (no CSRM source change).

**Effect.** lms: the served Student release view in homework responses matches the approved schema. csrm: three generated element types widen to a union; no behaviour, grant or test change. iam: unchanged.

**Compatibility and rollback.** Widening only; every previously valid response stays valid. Revert the three files with Task 2 and this record section with the amendment. Progress observations 1-44 stay valid; `progressBase` is unchanged.

**Tests.** A local trial of the whole Task 2 at `d20d94b1` (saved, restored before review): every LMS backend test (including the concurrency, matrix and contract tests) with the served-operations and CSRM authorization-matrix tests, 1,656 tests, 1,620 pass, 0 fail, 36 skips (PostgreSQL-gated and POSIX-only); the LMS contract control tests 208/208; `pnpm --dir apps/csrm typecheck` passes; the contract check `--complete` 47 operations, 0 pending. 04-16 Task 2 runs its command plus the contract test and `node scripts/lms/check-phase4-contract.mjs --complete`.

## Amendment 14 (2026-11-09): endpoint boots let post-commit document events settle before closing

Affected workstreams: **lms** (test helper only). Status: pending whole-batch approval of the amended batch.

**Why.** 04-17 Task 1 runs the matrix and concurrency proofs with the disposable PostgreSQL gate required (PostgreSQL 16.15 at `127.0.0.1:15432`, `LMS_PG_GATE_REQUIRED=true`). The run at `5681505a` (599 tests, 596 pass, 3 fail, 0 skipped) found that every PostgreSQL race passes, but three tests failed for one reason that is outside the tested behaviour:

- Strapi 5.51's document service emits `entry.create` and `entry.update` after commit (`onCommit` → `emitEvent`), and loads each entry's relations with a deep populate to do so. The request does not wait for that lookup.
- `bootLmsEndpointRuntime().close()` destroys the instance straight after the last response. On SQLite the lookups finish first. On PostgreSQL they are still waiting for a connection, so destroy aborts them (`Error: aborted`, the matrix test). A lookup queued on the destroyed pool times out 60 s later (`KnexTimeoutError`) inside the next boot, which crashed the concurrency file and failed the seed-disabled boot that followed the matrix test in the same process.
- A connection trace attributed every late query to these event lookups (the event log actor, the learner profile's user and campus, and the user's identity source after the admin approval). No transaction leaked: `pg_stat_activity` showed only transient `idle in transaction` sessions.

The seed-disabled test passes alone on PostgreSQL (44/44). This is a test-harness defect, not a production one: production requests return the same responses, and the event lookups are Strapi's own after-commit work.

**Proposed delta (04-17 Task 1 gains one file: `apps/backend/tests/helpers/lms-endpoint-runtime.ts`).** `close()` first waits, polling every 25 ms and for at most 10 s, until the pool has no connection in use, awaited or being created for four consecutive readings, then destroys the instance as before. No test expectation, production file, operation, grant, scope, schema or record changes.

**Effect.** lms: PostgreSQL endpoint proof completes without skips. csrm and iam: unchanged.

**Compatibility and rollback.** Additive and bounded; a boot that never settles still closes after 10 s. Revert the helper hunk with this record section. Progress observations 1-45 stay valid; `progressBase` is unchanged.

**Tests.** Local trial (not committed; nothing else changed):

- Task 1 command with `LMS_PG_GATE_REQUIRED=true`: 641 tests, 641 pass, 0 fail, 0 skipped. The concurrency races pass on SQLite and PostgreSQL, and the matrix runs on PostgreSQL.
- All 15 `lms-endpoints-*` HTTP files and the matrix on SQLite, without the PostgreSQL settings (every test that uses the helper): 934 tests, 926 pass, 0 fail, 8 skipped (PostgreSQL-gated).
