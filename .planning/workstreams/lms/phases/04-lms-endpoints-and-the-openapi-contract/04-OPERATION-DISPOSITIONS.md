# Phase 04 proposed operation dispositions

**Status:** Planning proposal; no route, grant, shared specification or model is changed or approved.
**Evidence:** Opened `apps/backend/src/lms/scope/operations.ts:30-68`, the complete seeded catalogue and `docs/migration/lms/SOURCE-INVENTORY.md`. Existing operation keys below are verbatim; operationIds and additions are selected proposals for the complete 04-01 batch.

The proposed capability total is **43 FunctionAPIs**: 38 seeded, one corrected access entry, five additions. This includes the already-served platform access operation, leaving 42 protected LMS operations. Add three public LMS operations and one separate admin operation: 47 ledger entries total, of which 45 are LMS content operations. These are coverage counts, never justification for dropping a capability.

Routes are shown as external paths. Strapi content router paths omit `/api`; the shared specification must normalize its root server/base-path convention exactly once. `S` means Student branch; `T` means explicit linked Tutor branch. A dual-role caller receives the branch union with owner-specific projection restrictions. Every row requires real HTTP grant/scope/projection/side-effect tests, plus the full actor matrix; a service unit test alone does not discharge a row.

Function abbreviations preserve existing catalogue groupings: dashboard = `function.dashboard.dashboard`; profile = `function.profile.profile`; classes = `function.classes.classes`; announcements = `function.classes.announcements`; materials = `function.classes.materials`; homework = `function.homework.homework`; submission = `function.homework.submission`; reads = `function.submissions.read`; tests = `function.tests.tests`; practice = `function.practice.practice`; progress = `function.progress.progress`; queue = `function.marking.queue`; marking = `function.marking.workspace`; publish = `function.marking.publish_api`; insights = `function.tests.tutor_insights`.

Source paths in the table are relative to `$LMS_SOURCE/apps/web/src/app/api/` unless prefixed `backend:`. A dash denotes a required new target operation. Paired handlers that collapse into one private-file operation are intentional replacement dispositions.

| # | Source handler/service | Target method/path | Proposed operationId | Function / actor | Scope and safe response | Test disposition |
|---|---|---|---|---|---|---|
| 01 | `me`, `strapi/lmsuser/me` | `GET /api/v1/me/access?application=lms` | retain existing platform operationId | dashboard / S,T | Existing requested-application admission and access response | Correct stale catalogue/registry key; prove no legacy alias and no platform route change |
| 02 | `strapi/lmsuser/me` | `GET /api/v1/lms/me/profile` | `lms/get-profile` | profile / S,T | Own profile; no writable identity fields | Own/missing/foreign profile |
| 03 | Profile update service | `PUT /api/v1/lms/me/profile` | `lms/update-profile` | profile / S,T | Own learner fields only | Reject identity/points/campus/owner forgery |
| 04 | `strapi/classes` | `GET /api/v1/lms/classes` | `lms/list-classes` | classes / S,T | Enrolled/tutored classes; nested safe summaries | Scope before count/page, no-enrolment |
| 05 | `strapi/classes/[documentId]` | `GET /api/v1/lms/classes/{classId}` | `lms/get-class` | classes / S,T | Complete class membership; private links only members | Foreign class, nested disclosure |
| 06 | `strapi/announcements` | `GET /api/v1/lms/announcements` | `lms/list-announcements` | announcements / S,T | Target class and audience, scoped list | Tutor-only visibility, pagination |
| 07 | `strapi/announcements/[documentId]` | `GET /api/v1/lms/announcements/{announcementId}` | `lms/get-announcement` | announcements / S,T | Target class and audience; projected media references | Foreign/audience mismatch |
| 08 | `strapi/materials` | `GET /api/v1/lms/materials` | `lms/list-materials` | materials / S,T | Module → class scope; safe file links | Forged query/populate/filters |
| 09 | `strapi/materials/[documentId]` | `GET /api/v1/lms/materials/{materialId}` | `lms/get-material` | materials / S,T | Material → module → class | Broken/foreign parent |
| 10 | `image-proxy`, `pdf-proxy`, `image-grant/refresh`, `video-proxy` byte branch | `GET /api/v1/lms/files/{fileId}` | `lms/get-file` | materials / S,T | Upload owner chain and resource scope before bytes | Real PDF/cover/announcement/homework/question/passage/option upload links, orphan/foreign denial |
| 11 | `strapi/writing-homework` | `GET /api/v1/lms/writing_homeworks` | `lms/list-writing-homeworks` | homework / S | Enrolled classes; own nested submissions only | No Tutor-global Student view |
| 12 | `strapi/writing-homework/[documentId]` | `GET /api/v1/lms/writing_homeworks/{homeworkId}` | `lms/get-writing-homework` | homework / S | Homework → module → class; release projection | Own/other submission nesting |
| 13 | `strapi/writing-homework-feed` | `GET /api/v1/lms/writing_homeworks/feed` | `lms/get-writing-homework-feed` | homework / S | Own eligible open homework | Static path precedes parameter matcher |
| 14 | `strapi/writing-homework-submissions` | `POST /api/v1/lms/writing_submissions` | `lms/create-writing-submission` | submission / S | Derive Student and admitted homework; draft projection | Forged owner/status/release; create races |
| 15 | `strapi/writing-homework-submissions/[submissionId]` | `PUT /api/v1/lms/writing_submissions/{submissionId}` | `lms/update-writing-submission` | submission / S | Own draft; text only | Submitted/released edit denied |
| 16 | Submission lifecycle service | `POST /api/v1/lms/writing_submissions/{submissionId}/submit` | `lms/submit-writing-submission` | submission / S | Own valid parent; service handles draft or completed retry | Submit idempotence/audit and membership race |
| 17 | `strapi/writing-homework-submissions` | `GET /api/v1/lms/writing_submissions` | `lms/list-writing-submissions` | reads / S,T | Own or linked-class records; owner-first projection | Dual branches, counts and nested secrecy |
| 18 | `strapi/writing-homework-submissions/[submissionId]` | `GET /api/v1/lms/writing_submissions/{submissionId}` | `lms/get-writing-submission` | reads / S,T | Own Student view even if Tutor; reviewed released fields only | Advisory drafts never in Student view |
| 19 | `strapi/online-tests` | `GET /api/v1/lms/online_tests` | `lms/list-online-tests` | tests / S | Own class/valid entrance assignment; no answer hints | Other Student submitted does not disclose answers |
| 20 | `strapi/online-tests/[id]/start` | `POST /api/v1/lms/online_tests/{testId}/attempts` | `lms/start-online-test-attempt` | tests / S | Derive owner; resume unique attempt; safe player response | Concurrent starts, freeze/definition race, server timer |
| 21 | `strapi/online-tests/[id]/attempt` | `PUT /api/v1/lms/online_tests/{testId}/attempts/{attemptId}` | `lms/save-online-test-attempt` | tests / S | Owned same-test in-progress; answers only | Forged score/parent, deadline, option range |
| 22 | `strapi/online-tests/[id]/submit` | `POST /api/v1/lms/online_tests/{testId}/attempts/{attemptId}/submit` | `lms/submit-online-test-attempt` | tests / S | Owned same-test; grading transaction or completed retry | Rollback, save/submit race, duplicate audit |
| 23 | `strapi/online-tests/[id]/result`, analysis service | `GET /api/v1/lms/online_tests/{testId}/result` | `lms/get-online-test-result` | tests / S | Own submitted attempt; result includes authorized analysis | No separate analysis endpoint needed; deny other/presubmit |
| 24 | `strapi/question-sets` | `GET /api/v1/lms/question_sets` | `lms/list-question-sets` | practice / S | Own sets/subject chain | No foreign items through nesting/counts |
| 25 | `strapi/question-sets/by-subject/[subjectId]/practice` | `GET /api/v1/lms/practice/{subjectId}` | `lms/get-practice` | practice / S | Own due items, deterministic order | No write-on-read materialisation; subject mismatch |
| 26 | `strapi/question-sets/by-subject/[subjectId]/practice-submit` | `POST /api/v1/lms/practice/{subjectId}/attempts` | `lms/create-practice-attempt` | practice / S | Owned set/item/question; server correctness | Retry key, conflict payload, single mastery application |
| 27 | `strapi/kp-mastery`, backend mastery/combined helpers | `GET /api/v1/lms/progress/mastery` | `lms/get-mastery` | progress / S | Own eligible submitted work; aggregate only | Port meaningful mastery fixtures and empty semantics |
| 28 | `strapi/score-trend` | `GET /api/v1/lms/progress/score_trend` | `lms/get-score-trend` | progress / S | Own eligible scores; only approved cohort aggregate summaries | Foreign-class changes cannot alter unauthorized cohort |
| 29 | `strapi/subject-level-score-stats` | `GET /api/v1/lms/progress/subject_level_stats` | `lms/get-subject-level-stats` | progress / S | Own eligible submitted work | Invalid date/subject/level filters, null/empty |
| 30 | `strapi/writing-homework-submissions/counts` | `GET /api/v1/lms/writing_submissions/counts` | `lms/get-writing-submission-counts` | queue / T | Linked-class submitted work | Empty and foreign-class invariance |
| 31 | Tutor marking service | `PUT /api/v1/lms/writing_submissions/{submissionId}/marking` | `lms/update-writing-marking` | marking / T | Linked class, submitted and unreleased; reviewed field allowlist | Stale revision, released edit, forbidden field |
| 32 | Source feedback request handler | `POST /api/v1/lms/writing_submissions/{submissionId}/ai_feedback_jobs` | `lms/request-writing-feedback` | marking / T | Admission/scope first; documented unavailable until eligible handler | No job creation; no provider execution; unauthorized caller refused before unavailable |
| 33 | Source feedback status service | `GET /api/v1/lms/writing_submissions/{submissionId}/ai_feedback_jobs/latest` | `lms/get-latest-writing-feedback` | marking / T | Linked class; safe existing status or explicit no-job | No payload/lease/credential leak |
| 34 | `strapi/writing-homework-submissions/[id]/reset` | `POST /api/v1/lms/writing_submissions/{submissionId}/reset` | `lms/reset-writing-submission` | marking / T | Linked class; clear marking/release/draft; keep submitted text | Concurrent publish/reset and stale-job fencing |
| 35 | — | `POST /api/v1/lms/writing_submissions/{submissionId}/publish` | `lms/publish-writing-mark` | publish / T | Human Tutor, submitted, valid reviewed rubric/score; sole release | Idempotent publish, races, direct/bulk/admin denial |
| 36 | `strapi/online-tests/[id]/preview` | `GET /api/v1/lms/online_tests/{testId}/preview` | `lms/preview-online-test` | insights / T | Linked module-test class | Unlinked/entrance denied; Tutor owner remains safe on own player routes |
| 37 | `strapi/online-tests/[id]/score-stats` | `GET /api/v1/lms/online_tests/{testId}/score_stats` | `lms/get-test-score-stats` | insights / T | Eligible records only in linked class | Foreign cohort exclusion, denominator fixture |
| 38 | `strapi/online-tests/[id]/kp-cohort` | `GET /api/v1/lms/online_tests/{testId}/kp_cohort` | `lms/get-test-kp-cohort` | insights / T | Eligible records only in linked class | Foreign cohort exclusion, aggregate-only response |
| 39 | Class/module service | `GET /api/v1/lms/modules` | `lms/list-modules` | classes / S,T | Module → enrolled/tutored class | New registry/filter/projection coverage |
| 40 | Class/module service | `GET /api/v1/lms/modules/{moduleId}` | `lms/get-module` | classes / S,T | Complete module/class chain | Nested media/marks/answers safe |
| 41 | `video-proxy`, class recording service | `GET /api/v1/lms/class_recordings/{recordingId}` | `lms/get-class-recording` | materials / S,T | Class membership before provider | Deterministic provider spy, failures redact remote bodies |
| 42 | Homework video service | `GET /api/v1/lms/homework_videos/{videoId}` | `lms/get-homework-video` | materials / S,T | Class membership before provider | Same provider failure/denial requirements |
| 43 | backend: `api/questionset/routes/materialize.ts` | `POST /api/v1/lms/question_sets/materialize` | `lms/materialize-question-set` | practice / S | Owned submitted attempt; derive subject-level; server wrong answers | Retry/concurrent set/item uniqueness and no foreign owner |
| 44 | `strapi/available-campuses` | `GET /api/v1/lms/public/campuses` | `lms/list-public-campuses` | public, no FunctionAPI | Enabled app; selection labels/ids only; rate limited | Anonymous allowed, disabled refused, no private data |
| 45 | `strapi/available-classes` | `GET /api/v1/lms/public/classes` | `lms/list-public-classes` | public, no FunctionAPI | Enabled app; selectable class/campus summaries only; rate limited | Reject raw filters; no roster/link/contact/assessment |
| 46 | `strapi/enrolment`, register/enrol forms | `POST /api/v1/lms/enrolments` | `lms/create-enrolment` | public, no FunctionAPI | Bounded pending lead; supported stored fields; shared limiter | Generic accepted/duplicate result, no identity/provider write |
| 47 | New admin action using approval service | `POST /lms/enrolments/{enrolmentId}/approve` in admin namespace | `lms/admin-approve-enrolment` | admin session + `admin::lms.enrolment.approve` | Separate RBAC; serialized existing pending lead | Deny Student/Tutor bearer, unauthorized admin; idempotence, rollback and remote-email conflict |

Planning refinement 2026-11-06: installed framework action validation requires uid `lms.enrolment.approve`, deriving action `admin::lms.enrolment.approve`. Register the route directly as type admin with prefix `/lms`; API-folder routes are forced to content-api. This corrects the provisional permission spelling before approval; fixed decisions remain unchanged.

## Nonserved and later dispositions

| Source capability | Disposition | Proof required |
|---|---|---|
| Source auth handlers, username/password/reset/email verification | Existing Keycloak/web-auth boundary; no LMS auth route | No copied BFF/static service credential |
| Source feedback worker/provider execution | Later marking phase; request route has explicit unavailable prerequisite | Matrix still proves admission and scope before unavailable |
| Source attempt reset/retakes | Deferred; no retained v1 retake route | Generic CRUD/reset aliases remain closed |
| Source event-capture endpoints | Server-side append-only events inside retained operations | No human arbitrary audit-write route |
| Exam-link issue/send/redeem | Phase 8 | No token issue/redemption contract introduced here |
| Test authoring, DOCX/OMR import, assignment UI | Phase 8 admin extensions | No Student/Tutor authoring FunctionAPI or admin application role |
| Source immediate account creation on public form | Replaced with pending lead and separate approval | Public duplicate/identity side-effect assertions |
| Source marketing pages and impersonation | Dropped by fixed decisions | No recreated endpoints |
| Historical storage refresh grants | Replaced by parent-authorized namespaced file delivery | No permanent public URL or source grant credential |

## Batch preparation completeness

04-01 must turn this proposal into a digest-bound review ledger with exact request/response schemas, normalized path/parameter shape, source service locations, route owner paths, operationIds, existing/new FunctionAPI ids, scope descriptor, projection constructor, per-row HTTP test and public/admin/prerequisite status. It must account for the actual 38 source handler files, not mistake this many-to-one grouped inventory for a physical file count. Reconcile corrections without changing the already-served platform operation.

Choose new API ids deterministically within the existing Function ids; never create a third application role. Freeze the full exact affected-path and test inventory, including seed count validation, seed upgrade behavior, shared specification, served-operation inventory and regenerated CSRM schema. Any newly discovered persistent field, HTTP operation or shared identity seam returns to whole-batch review before mutation.
