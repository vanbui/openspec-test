# LMS domain model: record scope and release projection

Affected workstreams: **csrm, lms, iam**. Status: **PROPOSED; pending whole-batch approval** (batch `lms-phase3-03-01`, manifest `docs/contract-gaps/lms-domain-model-approval.md`). Prepared 2026-11-04 by plan 03-01. Nothing here is implemented or approved until the operator approves the whole batch.

## Scope

The `global::lms-record-scope` policy, its fixed operation registry over the 38 catalogue operations, membership resolution, collection filters, entity predicates over complete parent chains and the allowlist projections that keep unreleased marks and answer keys away from Students (DOM-09, P3-13, P3-14, P3-15). No route, controller or HTTP operation is added in Phase 3 and `docs/references/specification.json` is unchanged (Phase 4 composes this policy into its routes); tests call the policy and services directly.

## Effect per workstream

| Workstream | Effect | Compatibility |
|---|---|---|
| csrm | None. `apps/backend/src/policies/csrm-record-scope.ts`, `apps/backend/src/policies/idambox-function-api.ts` and `apps/backend/src/platform/function-api-gate.ts` are unchanged; the CSRM authorization matrix is rerun unchanged (03-14). A CSRM Security Analyst grant confers no LMS operation, and a CSRM-bound client is refused for every LMS operation. | New policy file only. |
| lms | Server-side scope for every future LMS operation: grant admission, then branch, then filter or predicate, then projection. | New. |
| iam | Identity, account status, application enablement and client binding are taken only from the existing admission (`admittedFunctionApiGrants`), which already checks the active user, the application, the operation and the verified client binding; registered source services are refused there. No identity data is read from request input. | Reuses the Phase 1 and 2 seams unchanged. |

## Admission and policy adapter

`apps/backend/src/policies/lms-record-scope.ts` (registered by the framework as `global::lms-record-scope`) is a thin adapter. A future route lists `global::idambox-function-api` with `{ application: "lms", operation }` first and this policy second with `{ operation }`. The policy:

1. reads `config.operation` (a fixed route constant; never derived from request input);
2. obtains grants with `admittedFunctionApiGrants(policyContext.state, "lms", operation)` and denies on `null` (missing admission, another identity, another application, another operation, another client binding, an inactive or anonymous caller, a registered source service);
3. looks the operation up in the registry and denies when it is absent or its descriptor lacks a branch definition;
4. validates every route parameter the descriptor names as a documentId string (`^[a-z0-9]{24}$`, the framework's documentId form); numeric, empty, longer or otherwise malformed values deny;
5. decides the branches: **Student branch** when the operation is held through `grants.requestorRoles` (the application birthright); **Tutor branch** when it is held through `grants.explicitRoles` (an explicit LMS Role) and never through the birthright; a person holding both gets the union of the two branch results, never a widened single scope;
6. resolves membership and evaluates the descriptor's collection filter or entity predicate;
7. on success stores the decision (operation, resource, branches, filter or entity, projection selector) on a module-private symbol-keyed slot of `policyContext.state` for the future controller; otherwise denies with the fixed message `LMS record access is denied.` and no detail.

`apps/backend/src/lms/scope/membership.ts` exports `resolveLmsMembership(strapi, identity)`, which reads the caller's class ids from the `lms-class.students` and `lms-class.tutors` join tables through the query engine (tables and columns from `strapi.db.metadata`), returning documentId sets `studentClassIds` and `tutorClassIds`. The Tutor set is used only when the Tutor branch applies. Record identifiers stay documentId strings end to end; physical numeric ids stay inside query construction.

## Operation registry

`apps/backend/src/lms/scope/operations.ts` holds exactly the 38 operation URLs of `apps/backend/src/bootstrap/idambox-lms-role-function-api-catalogue.json` (a unit test reads that file and asserts set equality). S = Student branch, T = Tutor branch, "own" = the caller is the record's owner (`student` or `owner` equals the caller's documentId), "member" = the class is in the branch's class set, "tutored" = the class is in `tutorClassIds` with the Tutor branch.

| # | Operation | Resource and kind | Student branch | Tutor branch |
|---|---|---|---|---|
| 1 | `GET:/api/v1/current_user/effective_access` | caller access, self | the caller only | the caller only |
| 2 | `GET:/api/v1/lms/me/profile` | learner profile, self | own profile | own profile |
| 3 | `PUT:/api/v1/lms/me/profile` | learner profile, self write | own profile; write allowlist below | own profile; write allowlist below |
| 4 | `GET:/api/v1/lms/classes` | class, collection | `students` contains caller | `tutors` contains caller |
| 5 | `GET:/api/v1/lms/classes/{classId}` | class, entity | member | tutored |
| 6 | `GET:/api/v1/lms/announcements` | announcement, collection | a linked class is a student class AND audience STUDENTS or ALL AND window open | a linked class is tutored AND audience TUTORS or ALL AND window open |
| 7 | `GET:/api/v1/lms/announcements/{announcementId}` | announcement, entity | as 6 | as 6 |
| 8 | `GET:/api/v1/lms/materials` | material, recording and homework video, collection | module's class is a student class | module's class is tutored |
| 9 | `GET:/api/v1/lms/materials/{materialId}` | material, recording or homework video, entity | as 8 through module to class | as 8 |
| 10 | `GET:/api/v1/lms/files/{fileId}` | private file, entity | the file is attached to a record this caller may read through rows 5, 7, 9, 12 or 19 (cover image, announcement image, material pdf, video file, prompt image, question, passage or option image of a readable test) | the same, through Tutor branch rows 5, 7, 9 or 36 |
| 11 | `GET:/api/v1/lms/writing_homeworks` | writing homework, collection | module's class is a student class | none (not catalogued for Tutor) |
| 12 | `GET:/api/v1/lms/writing_homeworks/{homeworkId}` | writing homework, entity | as 11 | none |
| 13 | `GET:/api/v1/lms/writing_homeworks/feed` | writing homework, collection | as 11 AND window open (`startDate` ≤ now ≤ `endDate`, missing bound open) | none |
| 14 | `POST:/api/v1/lms/writing_submissions` | writing submission, create | homework readable by row 12; `student` forced to the caller; any client `student` value denies | none |
| 15 | `PUT:/api/v1/lms/writing_submissions/{submissionId}` | writing submission, write | own AND `DRAFT` AND homework still readable; write allowlist `submissionText` | none |
| 16 | `POST:/api/v1/lms/writing_submissions/{submissionId}/submit` | writing submission, action | own AND `DRAFT` | none |
| 17 | `GET:/api/v1/lms/writing_submissions` | writing submission, collection | own | homework's module's class is tutored |
| 18 | `GET:/api/v1/lms/writing_submissions/{submissionId}` | writing submission, entity | own AND homework chain intact | tutored through homework, module and class |
| 19 | `GET:/api/v1/lms/online_tests` | online test, collection | MODULE test whose module's class is a student class, OR ENTRANCE test with an own unrevoked assignment | none |
| 20 | `POST:/api/v1/lms/online_tests/{testId}/attempts` | attempt, create | test readable by row 19; `student` forced to caller | none |
| 21 | `PUT:/api/v1/lms/online_tests/{testId}/attempts/{attemptId}` | attempt and answers, write | own `IN_PROGRESS` attempt of that test; every answer's question belongs to that test | none |
| 22 | `POST:/api/v1/lms/online_tests/{testId}/attempts/{attemptId}/submit` | attempt, action | own `IN_PROGRESS` attempt of that test | none |
| 23 | `GET:/api/v1/lms/online_tests/{testId}/result` | attempt result, entity | own `SUBMITTED` attempt of that test | none |
| 24 | `GET:/api/v1/lms/question_sets` | question set, collection | own | none |
| 25 | `GET:/api/v1/lms/practice/{subjectId}` | question set and items, collection | own sets whose subject-level belongs to that subject | none |
| 26 | `POST:/api/v1/lms/practice/{subjectId}/attempts` | question attempt, create | `student` forced to caller; set, item and question chain own and within that subject | none |
| 27 | `GET:/api/v1/lms/progress/mastery` | own answers and practice, aggregate | own rows only | none |
| 28 | `GET:/api/v1/lms/progress/score_trend` | own attempts, aggregate | own rows only | none |
| 29 | `GET:/api/v1/lms/progress/subject_level_stats` | own attempts and answers, aggregate | own rows only | none |
| 30 | `GET:/api/v1/lms/writing_submissions/counts` | writing submission, aggregate | none | submissions of tutored classes only |
| 31 | `PUT:/api/v1/lms/writing_submissions/{submissionId}/marking` | writing submission, write | none | tutored; write allowlist `tutorFeedback`, `tutorCorrection`, `tutorRubric`, `finalScore`, `markedAt`; never a release field |
| 32 | `POST:/api/v1/lms/writing_submissions/{submissionId}/ai_feedback_jobs` | writing submission, action | none | tutored (handler is Phase 7) |
| 33 | `GET:/api/v1/lms/writing_submissions/{submissionId}/ai_feedback_jobs/latest` | job status, entity | none | tutored; job projection below |
| 34 | `POST:/api/v1/lms/writing_submissions/{submissionId}/reset` | writing submission, action | none | tutored |
| 35 | `POST:/api/v1/lms/writing_submissions/{submissionId}/publish` | writing submission, release action | none | tutored. Scope alone never releases: the Phase 3 release guard refuses every release write, and the Phase 7 publish path needs its own reviewed batch |
| 36 | `GET:/api/v1/lms/online_tests/{testId}/preview` | online test with answer keys, entity | none | MODULE test whose module's class is tutored; ENTRANCE tests denied (F-05) |
| 37 | `GET:/api/v1/lms/online_tests/{testId}/score_stats` | attempts, aggregate | none | as 36 |
| 38 | `GET:/api/v1/lms/online_tests/{testId}/kp_cohort` | answers, aggregate | none | as 36 |

Resources denied to every human caller (no descriptor, no projection): `lms-enrolment`, `lms-event-log`, `lms-writing-ai-settings`, `lms-exam-attempt-token`. Practice resources have no Tutor branch. Reference types (level, subject, subject-level, academic period, strand, knowledge point, campus) are only reached nested inside a readable record, through the reference projections.

**Entrance tests and Tutors (flagged F-05):** an entrance test has no module or class by design, so a Tutor's class authority does not reach it. Tutors are denied entrance tests, their attempts and answers until a future reviewed batch adds an explicit binding. Students reach an entrance test only through their own assignment that has no `revokedAt`.

## Collection filters (`apps/backend/src/lms/scope/filters.ts`)

Each collection descriptor builds a server filter from membership and ownership and composes it with any caller filter as `{ $and: [serverFilter, callerFilter] }` (caller filter `{}` when absent). The composition happens before pagination and counting, so totals equal the visible rows; a caller filter naming another student, owner or class can only narrow the result. Mutation predicates reuse the same constraints. Filters exist for classes, modules, announcements, materials (with recordings and videos), writing homework, writing submissions, online tests, question sets and the progress aggregates. Announcement windows are inclusive at both ends: an announcement is visible when `startDate` is null or ≤ now and `endDate` is null or ≥ now. A class with no Tutor is reachable through no Tutor branch.

## Entity predicates (`apps/backend/src/lms/scope/predicates.ts`)

Predicates load the complete parent chain through an injected reader and deny when any link is missing, the chain crosses classes or tests, or an owner disagrees:

- material, class recording, homework video, writing homework, criterion: record → module → class;
- writing submission: Student branch, owner equals caller and the homework → module → class chain is intact; Tutor branch, homework → module → class is tutored. A submission whose homework sits in class B while its student is enrolled only in class A is visible to its owner (own record) and to class B's Tutors only, never to class A's Tutors;
- online test: MODULE through module → class; ENTRANCE through the Student's own unrevoked assignment, denied to Tutors;
- attempt and answer: owner, or the test's module class tutored (MODULE only); every answer's question belongs to the attempt's test;
- question set, set item, question attempt: owner only; item → set → owner and attempt → set → owner agree, and `sourceAnswer` belongs to an attempt of the same owner for the same question;
- learner profile: own; or, for the Tutor branch, the profile's owner is in `students` of a tutored class (safe projection only);
- private file: the owning record is resolved first; an unattached file or a file of an unreadable record denies.

## Projections (`apps/backend/src/lms/scope/projection.ts`)

`projectForCaller(resource, record, decision)` builds every human-facing response with an explicit per-resource constructor: it copies listed fields only and recurses into listed relations with the related resource's constructor and the same decision. Unknown fields never reach the output; there is no wildcard copy, spread of the input record or generic sanitizer as the control (schema `private` flags are a second layer only). Release state derives only from `published` and `releasedAt`; the framework's `publishedAt` is never read. Every file appears only as a file reference (documentId, name, mime type, size), delivered by row 10.

| Resource and audience | Allowed fields |
|---|---|
| Writing submission, Student, **unreleased** (draft allowlist; any row where `published` is not true or `releasedAt` is null) | `documentId`, `submissionText`, `submissionStatus`, `submittedAt`, `createdAt`, `updatedAt`, `writingHomework` (homework projection without nested submissions) |
| Writing submission, Student, **released** (`published` true and `releasedAt` set) | the draft allowlist plus `tutorFeedback`, `tutorCorrection`, `tutorRubric`, `finalScore`, `markedAt`, `releasedAt`. **No `aiDraft*` field is ever released** (proposal F-08); no `publishedBy`, `aiRequestedAt` or `aiDraftJob` |
| Writing submission, Tutor | the draft allowlist plus `aiDraftFeedback`, `aiDraftCorrection`, `aiDraftRubric`, `aiRequestedAt`, `tutorFeedback`, `tutorCorrection`, `tutorRubric`, `finalScore`, `markedAt`, `published`, `releasedAt`, `student` (safe person). Never the `aiDraftJob` relation or job internals |
| Job status (row 33) | `documentId`, `status`, `createdAt`, `completedAt`; never payload, lease, generation, dedupe key or error detail |
| Online test question, Student, before the own attempt is submitted | `documentId`, `body`, `images`, `points`, `answerMode`, `order`, `options` (each `text`, `image` only), `passage` (passage projection) |
| Online test answer, Student, before submission | `documentId`, `question` (documentId), `selectedOptionIndices`, `selectedOptionTexts` |
| Attempt and answers, Student, after the own attempt is `SUBMITTED` (result allowlist) | attempt `documentId`, `attemptStatus`, `score`, `startedAt`, `submittedAt`, `elapsedSeconds`; answers add `isCorrect`, `pointsAwarded`, `correctOptionIndices`, `correctOptionTexts`; questions add `explanation` and option `isCorrect` |
| Question, answer and attempt, Tutor (MODULE tests of tutored classes) | the result allowlist plus `difficulty`, `knowledgePoints` (reference projection), `student` (safe person) |
| Passage | `documentId`, `body`, `images` |
| Class, member | `documentId`, `className`, `description`, `startDate`, `endDate`, `classDayTime`, `coverImage`, `zoomLink`, `subjectLevel`, `academicPeriod`, `modules` (module projection); Tutor branch adds `students` (safe persons). `zoomLink` exists only in this member projection |
| Module | `documentId`, `title`, `description`, `moduleType`, `assessmentType`, `orderIndex`, `startDate`, `endDate`, and the readable content lists |
| Material, recording, homework video | `documentId`, `title`, `description`, file reference, and for videos `videoProviderId`, `videoEmbedUrl`, `videoThumbnailUrl`, `videoDuration`, `uploadDate`, `uploadStatus` |
| Announcement | `documentId`, `title`, `body`, `startDate`, `endDate`, `targetAudience`, `image` |
| Writing homework, criterion | homework `documentId`, `title`, `writingType`, `promptText`, `promptImage`, `startDate`, `endDate`, `dueDate`, `criteria`; criterion `documentId`, `name`, `description`, `tiers` (`points`, `description`) |
| Learner profile, own | `documentId`, `contactPhone`, `guardianName`, `guardianEmail`, `guardianPhone`, `gender`, `dateOfBirth`, `homeAddress`, `daySchool`, `daySchoolLevel`, `points`, `enrolmentSource`, `campus` (reference projection) |
| Learner profile, Tutor branch (safe fields) | `documentId`, `daySchoolLevel`, `points`, `campus` (reference projection), and the person's safe projection |
| Safe person | `documentId`, `displayName` |
| Practice set, item, attempt (own) | set `documentId`, `name`, `subjectLevel`, `items`; item `documentId`, `order`, `addedAt`, `resolvedAt`, `masteryStreak`, `nextReviewAt`, `question` (Student pre-submit question projection); attempt `documentId`, `isCorrect`, `attemptedAt`, `selectedOptionIndices`, `selectedOptionTexts` |
| Reference rows | level `documentId`, `name`, `value`; subject `documentId`, `name`, `displayOrder`; subject-level `documentId`, `displayName`, `subject`, `level`; academic period `documentId`, `name`, `year`, `periodType`, `sequence`, `startDate`, `endDate`; strand `documentId`, `name`; knowledge point `documentId`, `code`, `title`, `description`; campus `documentId`, `name` |
| Enrolment, event log, writing AI settings, exam attempt token | none: the projector throws `LMS_PROJECTION_DENIED` |

Own-profile write allowlist (row 3): `contactPhone`, `guardianName`, `guardianEmail`, `guardianPhone`, `gender`, `dateOfBirth`, `homeAddress`, `daySchool`, `daySchoolLevel`. `points`, `enrolmentSource`, `campus` and `idamboxUser` are never caller-writable.

Nested population is projected recursively: a homework read by a Student with populated submissions returns only that Student's submission, projected; a class with populated modules and homework, and a test with populated questions, follow the same constructors; a relation not listed for the resource is dropped, not passed through.

## No release, token or approval path

Nothing in this record, and no Phase 3 code, admin edit or advisory AI output, releases a mark, issues or redeems an exam-attempt token or approves an enrolment. Rows 31 to 35 describe scope for future handlers; the Phase 3 model guards in `docs/contract-gaps/lms-domain-writing-tests.md` and `docs/contract-gaps/lms-domain-practice-people-audit.md` refuse those writes regardless of scope.

## Compatibility, restart and rollback

- Compatibility: a new policy and new services; no existing policy, route or the specification changes. Until Phase 4 attaches routes, nothing calls them outside tests.
- Restart: the policy is loaded at boot with the other global policies.
- Rollback: revert the plan commits; no data depends on these modules.

## Tests that prove this record

| Test file | Plan | Proves |
|---|---|---|
| `apps/backend/tests/lms-record-scope.integration.test.ts` | 03-13, 03-14 | Real gate then policy for the D-27 people: Student one admitted to class A and refused class B; Tutor admitted to class A and refused class B; dual person admitted to class B; CSRM-bound client and missing admission refused; adversarial suite (two Students, linked and unlinked Tutor, dual person, no enrolment, inactive, anonymous, source service, forged owner filter, cross-class parent, nested population, released raw fixture, attempt before and after submit); CSRM authorization matrix unchanged |
| `apps/backend/tests/lms-record-scope.unit.test.ts` | 03-13 | Registry equals the 38 catalogue operations; filters composed with `$and`; branch union for the dual person; parent-chain predicates; inclusive windows; entrance tests denied to Tutors; admin-only resources denied; no framework boot |
| `apps/backend/tests/lms-release-projection.unit.test.ts` | 03-14 | Exact allowlists, fail-closed release state, no `ai*`/`tutor*`/`finalScore` unreleased, no keys pre-submit, recursive projection, unknown keys dropped, denied resources throw |
