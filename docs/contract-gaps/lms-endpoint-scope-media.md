# Phase 4 lms-endpoint-scope-media: proposed delta

Status: pending whole-batch approval. No implementation is authorized.
Affected workstreams: **csrm, lms, iam**.

lms receives only the operations and changes specified here. csrm retains its routes, grants, identity and release behavior; its generated shared types gain additive LMS declarations in 04-02. iam retains identity ownership and existing provisioning callers; the only identity seam change is the explicitly reviewed create-only approval intent in 04-15. All other iam behavior is NO_CHANGE.

Compatibility: additive content routes with explicit security; no legacy access alias, generated CRUD, third application Role or source numeric identifiers. Existing platform schemas, accepted Phase 3 records/controls and CSRM catalogues remain byte-identical. Lists filter before count/page/aggregate. All denied requests leave domain records, audit events, jobs, provider calls and private bytes untouched (the public limiter may consume its own abuse budget).

Rollback: the orchestrator can restore the pre-plan code and reviewed shared-contract/generated-type pair together after stopping affected writes. Retain persisted attempts, submissions, profiles and audit history; never delete identity accounts or rewrite history as a rollback. Pause traffic before reversing a schema or uniqueness constraint and preserve a restricted backup. Recovery must reconcile committed domain/audit state and retry keys before resuming. Material amendments return to whole-batch review.

Tests: each task below owns its exact automated command. These are future required proofs, not results. Real HTTP exercises admission, grant, complete parent scope, recursive projection and refusal side effects; SQLite and PostgreSQL concurrency proofs are mandatory before completion. Every plan's backend suite is owned by the orchestrator; the full standing gate is owned by 04-17. Historical exceptions are not waivers.

## 04-03: exact path and task ownership

### Task 1: Admit exactly reviewed custom-route paths before introducing routes

- `apps/backend/tests/lms-domain-model.unit.test.ts`
- `apps/backend/tests/lms-domain-boot.integration.test.ts`
- `apps/backend/tests/lms-domain-reference.integration.test.ts`
- `apps/backend/tests/helpers/lms-endpoint-runtime.ts`

Proposed delta: Implement P4-02/P4-06/P4-07/P4-22. Before production route edits, replace Phase3 model test's blanket route/controller/service directory absence and boot/reference tests' empty-route/handler assertions with exact reviewed path/handler/policy allowlists from the batch. Retain no core/generated CRUD, unknown-route refusal, explicit bearer/application/grant/scope policies, public/admin exceptions and users-permissions public/authenticated denial. Only declared future routes may remain absent during ordered implementation; final strict drift must require every served row. Preserve exact30 domain UIDs/schemas/JDL and identity checks. Create disposable HTTP helper here with real admission and substituted transports. Historical Phase3 records/controls are immutable. All amended tests are initial-batch paths.

Required test command:

```sh
pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-domain-model.unit.test.js .tmp/tests-dist/tests/lms-domain-boot.integration.test.js .tmp/tests-dist/tests/lms-domain-reference.integration.test.js
```

### Task 2: Serve one class end to end then own profile and academic reads

- `apps/backend/src/api/lms-class/routes/academic.ts`
- `apps/backend/src/api/lms-class/controllers/academic.ts`
- `apps/backend/src/lms/http/academic.ts`
- `apps/backend/tests/lms-endpoints-academic.integration.test.ts`

Proposed delta: Implement P4-05, P4-06, P4-07, P4-08. Lead with GET class through explicit router, admitted scope, database and projection on a real HTTP boot. Expand to own profile GET/PUT, classes list/detail and modules list/detail per ledger. Controllers delegate to academic domain service and shared schemas; model invariants own writes. Derive own profile user; allow only existing PROFILE_WRITABLE fields, never points/campus/identity/source. No profile yields documented absent outcome, never auto-enrolment. Reuse disposable HTTP fixture from Task1 with local signed bearer verification and substituted discovery/JWKS transports; include both application clients, inactive/no-enrolment and dual person. Preserve production admission rather than inject trusted headers. Use no default core routers.

Required test command:

```sh
pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-academic.integration.test.js
```

### Task 3: Expand deep branch-specific projection and mutation coverage

- `apps/backend/src/lms/scope/filters.ts`
- `apps/backend/src/lms/scope/predicates.ts`
- `apps/backend/src/lms/scope/projection.ts`
- `apps/backend/src/lms/scope/membership.ts`
- `apps/backend/tests/lms-endpoints-academic.integration.test.ts`

Proposed delta: Implement P4-05, P4-06, P4-07, P4-08. Reuse the complete module parent-chain filters/predicates and exhaustive policy projectors delivered in04-02 before Task2's positive HTTP proof. This task expands nested projections and race/count coverage, not prerequisites for already-served module endpoints. Preserve exact rule names and route parameter mapping established there; restrict lists before counts/page/sort. Union enrolled Student and explicitly linked Tutor branches; birthright alone yields no class. A Tutor owner retains Student submission view. Preserve audience/private-link/entrance rules for nested objects. Recheck profile ownership in transaction and deny malformed or inconsistent parent links. Exercise empty lists, maximum page, rejected raw filter/populate, count leakage, dual branches, membership mutation and deeply nested marks/answers.

Required test command:

```sh
pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-academic.integration.test.js
```

## 04-04: exact path and task ownership

### Task 1: Serve announcement list and detail with audience-aware scope

- `apps/backend/src/api/lms-announcement/routes/announcements.ts`
- `apps/backend/src/api/lms-announcement/controllers/announcements.ts`
- `apps/backend/src/lms/http/announcements.ts`
- `apps/backend/tests/lms-endpoints-content.integration.test.ts`

Proposed delta: Implement P4-06, P4-07, P4-08, P4-09. Wire list/detail through trusted policies and current scope decision. Use explicit audience constructors; Tutor-only announcements never enter Student roots, nested responses, counts or file links. Validate bounded pagination/date/class filters; deterministic documentId tie-breaker. Do not expose upload storage metadata; return namespaced file references. Real HTTP tests cover two Students and linked/unlinked Tutors.

Required test command:

```sh
pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-content.integration.test.js
```

### Task 2: Serve material list and detail through complete module/class chains

- `apps/backend/src/api/lms-material/routes/materials.ts`
- `apps/backend/src/api/lms-material/controllers/materials.ts`
- `apps/backend/src/lms/http/materials.ts`
- `apps/backend/src/lms/scope/projection.ts`
- `apps/backend/tests/lms-endpoints-content.integration.test.ts`

Proposed delta: Implement P4-06, P4-07, P4-08, P4-09. Implement module → class authorization before reads/counts and explicit safe material constructors. Expose only app-namespaced download references; no public permanent URL or storage key. Deny orphan/mismatched module/class links and arbitrary population. Deep parent contents retain Student answer/mark restrictions. No upload or authoring endpoint is added.

Required test command:

```sh
pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-content.integration.test.js
```

## 04-05: exact path and task ownership

### Task 1: Deliver a real class-owned upload and expand owner-chain resolution

- `apps/backend/src/api/lms-material/routes/private-files.ts`
- `apps/backend/src/api/lms-material/controllers/private-files.ts`
- `apps/backend/src/lms/media/file-owners.ts`
- `apps/backend/src/lms/scope/predicates.ts`
- `apps/backend/tests/lms-endpoints-media.integration.test.ts`

Proposed delta: Implement P4-07, P4-08, P4-09, P4-10. GET files/{fileId} resolves actual upload documentId to an authorized owning LMS record before opening bytes using platform/files storage port and send-stored-file. Start with real PDF owner; expand class covers, announcement/homework/question images, passage images and nested option-component images. Resolve option component → question → test → module/class or eligible assignment through metadata, no fake direct polymorphic owner. Unknown/orphan/foreign-app owner denies before storage spy. Preserve digest/filename/header/private no-store/bounded streaming behavior and existing CSRM delivery.

Required test command:

```sh
pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-media.integration.test.js
```

### Task 2: Resolve recording and homework-video playback after membership

- `apps/backend/src/api/lms-class-recording/routes/playback.ts`
- `apps/backend/src/api/lms-class-recording/controllers/playback.ts`
- `apps/backend/src/lms/media/video-provider.ts`
- `apps/backend/src/lms/media/playback.ts`
- `apps/backend/tests/lms-endpoints-media.integration.test.ts`

Proposed delta: Implement P4-07, P4-08, P4-09, P4-10. One explicit router can serve class_recordings/{recordingId} and homework_videos/{videoId}; handlers resolve complete class chain before injected VideoProvider. Keep provider configuration separate from private-file settings, credentials server-only, enforce request timeout and bounded response bytes; use AbortController built-in timeout, no new dependency. Retain source provider semantics behind interface without source proxy credentials/public fallback. Closed unavailable responses omit remote bodies/tokens. Tests use deterministic port and prove denial makes zero provider calls. No provider upload/import/admin flow.

Required test command:

```sh
pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-media.integration.test.js
```

## Complete resource-to-projector mapping

| Scope resource | Explicit constructor |
|---|---|
| access | computed, no record projector |
| progress | computed, no record projector |
| learner-profile | learner-profile |
| class | class |
| announcement | announcement |
| material | material |
| file | file |
| writing-homework | writing-homework |
| writing-submission | writing-submission |
| online-test | online-test |
| attempt | online-test-attempt |
| question-set | question-set |
| practice-attempt | question-attempt |
| job | job |
| module | module |
| class-recording | class-recording |
| homework-video | homework-video |

All nested constructors copy only listed scalars and explicitly recurse: person(documentId,displayName); file(documentId,name,mime,size,downloadUrl); subject(documentId,name,displayOrder); level(documentId,name,value); subject-level(documentId,displayName,subject,level); academic-period(documentId,name,year,periodType,sequence,startDate,endDate); campus(documentId,name); criterion(documentId,name,description,tiers(points,description)); passage(documentId,body,images); question(documentId,body,points,answerMode,order,images,passage,options(text,image)). Student pre-submit omits correctness, explanations, scores and KP hints. A submitted owned attempt alone may unlock its question explanations/options correctness and answer points/correct selections. Explicit Tutor preview is separately scoped. No other person's attempt unlocks output. A Tutor owner uses Student view on player/practice and own submissions. Unknown resources deny.

Private media references add downloadUrl `/api/v1/lms/files/{fileId}` only after parent authorization; the file constructor never includes storage/provider keys or local paths. Option images resolve upload -> option component -> question -> test -> module -> class or valid owned entrance assignment, using actual relation metadata. Passage images follow passage -> test. Other allowed owners: class cover, announcement image, material PDF, homework prompt image, question image and recording/homework-video file. Every complete parent chain must be internally consistent; unknown/missing/foreign owners deny before byte access. Video projection replaces raw provider identifiers/embed URLs with bounded authorized playbackUrl; credentials and remote bodies never appear.

No new storage fields/types are introduced by academic/media work. Existing private contact/media retention is unchanged; HTTP bodies, byte buffers and playback results are request-local and not persisted or logged. Existing file retention and parent deletion rules remain in force. Source provider semantics are retained behind the injected provider boundary; external transport is never used in tests.

## Exact operation delta in this record

Request/response schemas and source dispositions are the normative row objects in lms-endpoint-contract.md; these rows bind this record to that complete ledger. New protected routes compose idambox-keycloak, global::idambox-app-enabled(application:lms), global::idambox-function-api(exact operation) and global::lms-record-scope in that order. Public/admin rows use their separately specified security. No route exists solely because it appears in this proposal.

| Row | Method and external path | operationId | FunctionAPI / role | Scope rule(s) | Projection | Owner |
|---|---|---|---|---|---|---|
| 02 | `GET /api/v1/lms/me/profile` | `lms/get-profile` | function.profile.profile.api.01 / Student,Tutor | student: self, tutor: self | learner-profile | 04-03 |
| 03 | `PUT /api/v1/lms/me/profile` | `lms/update-profile` | function.profile.profile.api.02 / Student,Tutor | student: self, tutor: self | learner-profile | 04-03 |
| 04 | `GET /api/v1/lms/classes` | `lms/list-classes` | function.classes.classes.api.01 / Student,Tutor | student: member-classes, tutor: tutored-classes | class | 04-03 |
| 05 | `GET /api/v1/lms/classes/{classId}` | `lms/get-class` | function.classes.classes.api.02 / Student,Tutor | student: member-class, tutor: tutored-class | class | 04-03 |
| 06 | `GET /api/v1/lms/announcements` | `lms/list-announcements` | function.classes.announcements.api.01 / Student,Tutor | student: student-announcements, tutor: tutor-announcements | announcement | 04-04 |
| 07 | `GET /api/v1/lms/announcements/{announcementId}` | `lms/get-announcement` | function.classes.announcements.api.02 / Student,Tutor | student: student-announcement, tutor: tutor-announcement | announcement | 04-04 |
| 08 | `GET /api/v1/lms/materials` | `lms/list-materials` | function.classes.materials.api.01 / Student,Tutor | student: student-module-content, tutor: tutor-module-content | material | 04-04 |
| 09 | `GET /api/v1/lms/materials/{materialId}` | `lms/get-material` | function.classes.materials.api.02 / Student,Tutor | student: student-material, tutor: tutor-material | material | 04-04 |
| 10 | `GET /api/v1/lms/files/{fileId}` | `lms/get-file` | function.classes.materials.api.03 / Student,Tutor | student: student-file, tutor: tutor-file | authorized bounded private bytes | 04-05 |
| 39 | `GET /api/v1/lms/modules` | `lms/list-modules` | function.classes.classes.api.03 / Student,Tutor | student: student-modules, tutor: tutor-modules | module | 04-03 |
| 40 | `GET /api/v1/lms/modules/{moduleId}` | `lms/get-module` | function.classes.classes.api.04 / Student,Tutor | student: student-module, tutor: tutor-module | module | 04-03 |
| 41 | `GET /api/v1/lms/class_recordings/{recordingId}` | `lms/get-class-recording` | function.classes.materials.api.04 / Student,Tutor | student: student-class-recording, tutor: tutor-class-recording | class-recording | 04-05 |
| 42 | `GET /api/v1/lms/homework_videos/{videoId}` | `lms/get-homework-video` | function.classes.materials.api.05 / Student,Tutor | student: student-homework-video, tutor: tutor-homework-video | homework-video | 04-05 |

The existing platform row01 retains handler `api::csrm-current-user.access.get`, requested-application app gate and csrm-authorization policy exactly; it is not migrated to the LMS content policy stack. New content handlers are the ledger's selected controller action names, with static feed/count/materialize paths before parameter matchers. Policy materialise reads normalized body.attemptId only after the shared validator unwraps data.attemptId; raw envelopes never become trusted scope input. No descriptor may activate before its named filter/predicate/projector exists and is directly tested.

## Amendment 2026-11-19 (quick task 261119-cxl): Vimeo upload for recordings and homework videos

Requested by the operator in quick task 261119-cxl. The 04-05 Task 2 line "No provider upload/import/admin flow" above stays as the historical record of that plan; its scope is superseded by an admin-only upload flow for LMS Class Recordings and LMS Homework Videos.

Contract: no OpenAPI operation, schema, content-type field, grant, FunctionAPI or catalogue change. Playback (rows 41 and 42) is unchanged: it still serves only a READY record with a `videoProviderId`, after class membership. The upload uses the existing `videoFile`, `videoProviderId`, `videoThumbnailUrl`, `videoDuration`, `uploadDate` and `uploadStatus` attributes; `videoEmbedUrl` is left untouched.

Affected workstreams: **lms**. csrm and iam are NO_CHANGE. The shared-backend touch points are:

- `global::lms-video-upload-body`, a route-scoped middleware that is inert unless LMS is on (it changes only an authenticated `POST /upload` admin Media Library upload with a declared length above the global per-file limit; the global `strapi::body` limits pinned for CSRM ADMIN-04 and IAM are unchanged);
- the job types `lms/video-upload` and `lms/video-delete` in the shared runner's production registry;
- `apps/backend/config/lms.ts` (`lms.videoProvider`), the key playback already read.

Decisions:

- **D-01 (flow).** Saving a record with a new video file sets it PENDING and enqueues one `lms/video-upload` job in the save's transaction, deduplicated by content type, documentId and file id; the save makes no Vimeo call. The job uploads, then writes READY (and clears the staging file) or FAILED (keeping the file). Setting a FAILED record back to PENDING and saving retries. A replaced video is deleted only after the new one is READY; deleting a record deletes its video best-effort through `lms/video-delete`, never while another record still references that id.
- **D-02 (size).** One video of up to 500 MiB per admin Media Library upload, on that route only; the file is read from private storage (local or signed S3 range) as a stream, never as a whole-file buffer.
- **D-03 (provider client).** No `vimeo` SDK and no new dependency: `fetch` and the tus protocol, resumed from Vimeo's reported offset in attempt-bounded slices. Videos are created with privacy view `disable` (fallback `unlisted`) and embed `private`, because LMS playback uses only the API's MP4 file links and refuses embeds.
- **D-04 (credentials).** The token comes only from server config (`LMS_VIDEO_PROVIDER_ENABLED`, `LMS_VIMEO_ACCESS_TOKEN`, `LMS_VIMEO_PRIVACY_VIEW`), disabled by default, sent only to `https://api.vimeo.com`, and never logged or stored in a record, job payload or error.

Operator note: `docs/migration/lms/VIDEO-UPLOAD.md`.
