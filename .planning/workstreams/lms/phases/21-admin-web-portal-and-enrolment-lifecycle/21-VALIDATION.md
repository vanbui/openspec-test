---
phase: 21-admin-web-portal-and-enrolment-lifecycle
workstream: lms
plan: "23"
task: 3
status: host-pending
updated: 2026-12-12
---

# Phase 21 validation record

Task 3 remains open. This record distinguishes local static reconciliation from historical accepted host observations and the final host rerun still required. No plan, phase or requirement completion is asserted. Baseline: `89336dacb`; this continuation is uncommitted. [Verification](21-VERIFICATION.md) contains requirement, decision, retirement and evidence traces; [execution SUMMARY](21-23-SUMMARY.md) contains the exact pending host commands.

## Local commands and results (2026-12-12)

| Command from repository root | Observed result |
|---|---|
| `node scripts/lms/check-phase4-contract.mjs --complete` | contract verified; 49 Admin operations served, 0 pending |
| `node --test scripts/lms/check-phase4-contract.test.mjs scripts/lms/phase21-register.test.mjs` | 207/207; 0 failed, 0 skipped after the owner correction |
| `pnpm --dir apps/backend grading:build` | pass |
| `pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs` | pass |
| `pnpm --dir apps/backend exec tsc --pretty false` | pass |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | pass; compiled after source, no runtime boot |
| `pnpm --dir apps/lms typecheck` | pass |
| `pnpm --dir apps/lms lint` | pass; 0 semantic-style violations |
| `pnpm --dir apps/lms api:check` | pass; no declaration delta |
| `pnpm --dir apps/csrm typecheck` | pass |
| `pnpm --dir apps/csrm api:check` | pass; no declaration delta |
| `pnpm --dir apps/lms exec vitest run e2e/route-inventory.test.ts` | 13/13, 1 file |

Logs for this session: `/tmp/lms-task3-checks/` (temporary, not durable acceptance artifacts). Additional pre-existing diagnostics: configuration-settings boot double 1 pass/2 fail; isolated production write-inventory timing 0 pass/1 fail at 113,614 ms, with no forbidden writes found. Exact commands and attribution are in the execution SUMMARY. These are not passing checks.

No source edit, compiler or backend runtime overlapped; no integration, browser or database test was attempted. The only production-contract edit is shipping-owner metadata for list-sessions; no route, schema, grant, policy or payload changes. Shared-consumer runtime and performance paths are unchanged by this continuation; new CSRM runtime/performance tests are not reached. Historical shared-path performance evidence is traced in verification. Local integration-reference comparison `git log --oneline HEAD..main -- apps/backend` returned no rows; remote freshness was not checked.

## Defect and mutation reconciliation

The new early-owner assertion initially failed: list-sessions inherited `21-13` from its group, although [21-05](21-05-SUMMARY.md) records its first mounted HTTP proof and inventory delta at `97fb20bb8`. Corrected only its explicit `ownerPlan` to `21-05` in `scripts/lms/phase21-contract.mjs`. This corrects provenance, with no installed-route or catalogue delta.

Added two missing cases to `scripts/lms/check-phase4-contract.test.mjs`: duplicate installed registration for each of the five early-owned reads, with literal ownership assertions; and an Admin Function leaked to the Student Role. Both start from a passing complete snapshot. Existing cases already cover missing operations/routes, duplicate public ids, wrong FunctionAPI owner, descriptor branch/parameters, writable fields, response status, export media, multipart media, and restored retired routes. The latter checks cover every retirement in `phase21-register.test.mjs`; they were rerun rather than duplicated. Initial mutation run: 206 passed, 1 failed (the real owner defect above); no failure is counted as acceptance.

## Closed catalogue delta

Both copies were inspected through the exact 49 mappings, eight Function memberships, Administrator ten-Function membership and no leakage to other Roles. Observed counts: bootstrap **4/30/113**, draft **3/23/87** (Roles/Functions/FunctionAPIs). The existing subtraction test independently pins their different pre-addition histories with canonical SHA-256:

| Copy | Hash after removing only the approved Phase 21 addition |
|---|---|
| bootstrap | `06db98af9659f06e47c28178e608d8b26c612c02cafa1f79fd2eb97fc2156745` |
| draft | `c1d095b065f143ed8860dd5d714654c479f060ca4007fd11b07c063056f898d2` |

Neither catalogue nor historical grants/events were edited. The separate exam-media capability stays outside the 49 Admin rows. Complete checking also compares installed matrix metadata; execution of its HTTP assertions remains host-pending for this continuation.

## Literal operation reconciliation

Source: approved operations record §3, `PHASE21_ROWS`, installed route metadata, descriptors, input/shared specification schemas, both catalogues and committed served inventory. The complete checker compares each full specification operation, input, scope, policies, schemas, handler, inventory mapping and status. Each row below has exactly one installed source registration and one committed served row, no spec-only row. This establishes source/inventory parity; it does not independently observe a currently running server. Final live comparison remains host-pending; previous host inventory/HTTP evidence is in the shipping summaries.

Common security for all rows: explicit Administrator Role and exact FunctionAPI, bearer security, application gate → FunctionAPI gate → record-scope gate in that order, with `auth: false` at the framework route seam. Private no-store applies. All paths below are served paths (`/api` included). Operation prefix is `lms/admin-`, FunctionAPI prefix `functionApi.admin.`, Function prefix `function.admin.`. Descriptor abbreviations below list resource/kind/admin rule; exact params are the path identifiers, writable keys are the input data keys and are compared by the checker. Reads have no body; their closed query/parameter schemas are compared inline by operation id. JSON writes use the named request schema, preview uses multipart. All schemas are in `docs/references/specification.json` and backend shared validators.

| Operation suffix | Route | API suffix / Function | Descriptor resource / kind / rule | Request → response schema | Media / success | First owner / count / status |
|---|---|---|---|---|---|---|
| `list-enrolments` | `GET /api/v1/lms/admin/enrolments` | `listEnrolments` / `enrolments` | enrolment / collection / admin-enrolments | `closed query` → `LmsAdminPortalListEnrolmentsResponse` | application/json / 200 | 21-01 / 1 / served |
| `get-enrolment` | `GET /api/v1/lms/admin/enrolments/{enrolmentId}` | `getEnrolment` / `enrolments` | enrolment / entity / admin-enrolments | `closed query` → `LmsAdminPortalGetEnrolmentResponse` | application/json / 200 | 21-04 / 1 / served |
| `approve-enrolment` | `POST /api/v1/lms/admin/enrolments/{enrolmentId}/approve` | `approveEnrolment` / `enrolments` | enrolment / action / admin-enrolments | `LmsAdminPortalApproveEnrolmentRequest` → `LmsAdminPortalApproveEnrolmentResponse` | application/json / 200 | 21-04 / 1 / served |
| `reject-enrolment` | `POST /api/v1/lms/admin/enrolments/{enrolmentId}/reject` | `rejectEnrolment` / `enrolments` | enrolment / action / admin-enrolments | `LmsAdminPortalRejectEnrolmentRequest` → `LmsAdminPortalRejectEnrolmentResponse` | application/json / 200 | 21-04 / 1 / served |
| `place-enrolment` | `POST /api/v1/lms/admin/enrolments/{enrolmentId}/place` | `placeEnrolment` / `enrolments` | enrolment / action / admin-enrolments | `LmsAdminPortalPlaceEnrolmentRequest` → `LmsAdminPortalPlaceEnrolmentResponse` | application/json / 200 | 21-05 / 1 / served |
| `book-trial` | `POST /api/v1/lms/admin/enrolments/{enrolmentId}/trial` | `bookTrial` / `enrolments` | enrolment / action / admin-enrolments | `LmsAdminPortalBookTrialRequest` → `LmsAdminPortalBookTrialResponse` | application/json / 200 | 21-05 / 1 / served |
| `complete-trial` | `POST /api/v1/lms/admin/enrolments/{enrolmentId}/trial_outcome` | `completeTrial` / `enrolments` | enrolment / action / admin-enrolments | `LmsAdminPortalCompleteTrialRequest` → `LmsAdminPortalCompleteTrialResponse` | application/json / 200 | 21-05 / 1 / served |
| `withdraw-enrolment` | `POST /api/v1/lms/admin/enrolments/{enrolmentId}/withdraw` | `withdrawEnrolment` / `enrolments` | enrolment / action / admin-enrolments | `LmsAdminPortalWithdrawEnrolmentRequest` → `LmsAdminPortalWithdrawEnrolmentResponse` | application/json / 200 | 21-05 / 1 / served |
| `reenrol-enrolment` | `POST /api/v1/lms/admin/enrolments/{enrolmentId}/reenrol` | `reenrolEnrolment` / `enrolments` | enrolment / action / admin-enrolments | `LmsAdminPortalReenrolEnrolmentRequest` → `LmsAdminPortalReenrolEnrolmentResponse` | application/json / 200 | 21-06 / 1 / served |
| `transfer-enrolment` | `POST /api/v1/lms/admin/enrolments/{enrolmentId}/transfer` | `transferEnrolment` / `enrolments` | enrolment / action / admin-enrolments | `LmsAdminPortalTransferEnrolmentRequest` → `LmsAdminPortalTransferEnrolmentResponse` | application/json / 200 | 21-06 / 1 / served |
| `record-family-contact` | `POST /api/v1/lms/admin/enrolments/{enrolmentId}/family_contact` | `recordFamilyContact` / `enrolments` | enrolment / action / admin-enrolments | `LmsAdminPortalRecordFamilyContactRequest` → `LmsAdminPortalRecordFamilyContactResponse` | application/json / 200 | 21-04 / 1 / served |
| `resend-password-setup` | `POST /api/v1/lms/admin/enrolments/{enrolmentId}/password_setup` | `resendPasswordSetup` / `enrolments` | enrolment / action / admin-enrolments | `LmsAdminPortalResendPasswordSetupRequest` → `LmsAdminPortalResendPasswordSetupResponse` | application/json / 200 | 21-04 / 1 / served |
| `list-people` | `GET /api/v1/lms/admin/people` | `listPeople` / `people` | learner-profile / collection / admin-people | `closed query` → `LmsAdminPortalListPeopleResponse` | application/json / 200 | 21-09 / 1 / served |
| `get-person` | `GET /api/v1/lms/admin/people/{personId}` | `getPerson` / `people` | learner-profile / entity / admin-people | `closed query` → `LmsAdminPortalGetPersonResponse` | application/json / 200 | 21-09 / 1 / served |
| `update-learner-profile` | `PUT /api/v1/lms/admin/people/{personId}/learner_profile` | `updateLearnerProfile` / `people` | learner-profile / action / admin-people | `LmsAdminPortalUpdateLearnerProfileRequest` → `LmsAdminPortalUpdateLearnerProfileResponse` | application/json / 200 | 21-09 / 1 / served |
| `get-family` | `GET /api/v1/lms/admin/people/{personId}/family` | `getFamily` / `people` | learner-profile / entity / admin-people | `closed query` → `LmsAdminPortalGetFamilyResponse` | application/json / 200 | 21-09 / 1 / served |
| `link-guardian` | `POST /api/v1/lms/admin/people/{personId}/guardians` | `linkGuardian` / `people` | learner-profile / action / admin-people | `LmsAdminPortalLinkGuardianRequest` → `LmsAdminPortalLinkGuardianResponse` | application/json / 200 | 21-09 / 1 / served |
| `revoke-guardian` | `POST /api/v1/lms/admin/guardian_links/{linkId}/revoke` | `revokeGuardian` / `people` | learner-profile / action / admin-people | `LmsAdminPortalRevokeGuardianRequest` → `LmsAdminPortalRevokeGuardianResponse` | application/json / 200 | 21-09 / 1 / served |
| `record-consent` | `POST /api/v1/lms/admin/people/{personId}/consents` | `recordConsent` / `people` | learner-profile / action / admin-people | `LmsAdminPortalRecordConsentRequest` → `LmsAdminPortalRecordConsentResponse` | application/json / 200 | 21-09 / 1 / served |
| `grant-tutor` | `POST /api/v1/lms/admin/people/{personId}/tutor_role` | `grantTutor` / `people` | learner-profile / action / admin-people | `LmsAdminPortalGrantTutorRequest` → `LmsAdminPortalGrantTutorResponse` | application/json / 200 | 21-09 / 1 / served |
| `revoke-tutor` | `POST /api/v1/lms/admin/people/{personId}/tutor_role/revoke` | `revokeTutor` / `people` | learner-profile / action / admin-people | `LmsAdminPortalRevokeTutorRequest` → `LmsAdminPortalRevokeTutorResponse` | application/json / 200 | 21-09 / 1 / served |
| `get-learner-history` | `GET /api/v1/lms/admin/people/{personId}/history` | `getLearnerHistory` / `people` | learner-profile / entity / admin-people | `closed query` → `LmsAdminPortalGetLearnerHistoryResponse` | application/json / 200 | 21-03 / 1 / served |
| `list-classes` | `GET /api/v1/lms/admin/classes` | `listClasses` / `classes` | class / collection / admin-classes | `closed query` → `LmsAdminPortalListClassesResponse` | application/json / 200 | 21-04 / 1 / served |
| `get-class` | `GET /api/v1/lms/admin/classes/{classId}` | `getClass` / `classes` | class / entity / admin-classes | `closed query` → `LmsAdminPortalGetClassResponse` | application/json / 200 | 21-11 / 1 / served |
| `create-class` | `POST /api/v1/lms/admin/classes` | `createClass` / `classes` | class / create / admin-classes | `LmsAdminPortalCreateClassRequest` → `LmsAdminPortalCreateClassResponse` | application/json / 201 | 21-11 / 1 / served |
| `update-class` | `PUT /api/v1/lms/admin/classes/{classId}` | `updateClass` / `classes` | class / action / admin-classes | `LmsAdminPortalUpdateClassRequest` → `LmsAdminPortalUpdateClassResponse` | application/json / 200 | 21-11 / 1 / served |
| `set-class-tutors` | `PUT /api/v1/lms/admin/classes/{classId}/tutors` | `setClassTutors` / `classes` | class / action / admin-classes | `LmsAdminPortalSetClassTutorsRequest` → `LmsAdminPortalSetClassTutorsResponse` | application/json / 200 | 21-11 / 1 / served |
| `get-roster` | `GET /api/v1/lms/admin/classes/{classId}/roster` | `getRoster` / `classes` | class / entity / admin-classes | `closed query` → `LmsAdminPortalGetRosterResponse` | application/json / 200 | 21-11 / 1 / served |
| `get-references` | `GET /api/v1/lms/admin/references` | `getReferences` / `classes` | class / collection / admin-classes | `closed query` → `LmsAdminPortalGetReferencesResponse` | application/json / 200 | 21-04 / 1 / served |
| `list-sessions` | `GET /api/v1/lms/admin/sessions` | `listSessions` / `timetable` | session / collection / admin-timetable | `closed query` → `LmsAdminPortalListSessionsResponse` | application/json / 200 | 21-05 / 1 / served |
| `generate-sessions` | `POST /api/v1/lms/admin/classes/{classId}/sessions/generate` | `generateSessions` / `timetable` | session / action / admin-timetable | `LmsAdminPortalGenerateSessionsRequest` → `LmsAdminPortalGenerateSessionsResponse` | application/json / 200 | 21-13 / 1 / served |
| `cancel-session` | `POST /api/v1/lms/admin/sessions/{sessionId}/cancel` | `cancelSession` / `timetable` | session / action / admin-timetable | `LmsAdminPortalCancelSessionRequest` → `LmsAdminPortalCancelSessionResponse` | application/json / 200 | 21-13 / 1 / served |
| `move-session` | `POST /api/v1/lms/admin/sessions/{sessionId}/move` | `moveSession` / `timetable` | session / action / admin-timetable | `LmsAdminPortalMoveSessionRequest` → `LmsAdminPortalMoveSessionResponse` | application/json / 200 | 21-13 / 1 / served |
| `book-make-up` | `POST /api/v1/lms/admin/sessions/{sessionId}/make_up` | `bookMakeUp` / `timetable` | session / action / admin-timetable | `LmsAdminPortalBookMakeUpRequest` → `LmsAdminPortalBookMakeUpResponse` | application/json / 200 | 21-13 / 1 / served |
| `get-session-roll` | `GET /api/v1/lms/admin/sessions/{sessionId}/roll` | `getSessionRoll` / `timetable` | session / entity / admin-timetable | `closed query` → `LmsAdminPortalGetSessionRollResponse` | application/json / 200 | 21-13 / 1 / served |
| `correct-session-roll` | `PUT /api/v1/lms/admin/sessions/{sessionId}/roll` | `correctSessionRoll` / `timetable` | session / action / admin-timetable | `LmsAdminPortalCorrectSessionRollRequest` → `LmsAdminPortalCorrectSessionRollResponse` | application/json / 200 | 21-13 / 1 / served |
| `list-placement-tests` | `GET /api/v1/lms/admin/placement_tests` | `listPlacementTests` / `placement` | placement / collection / admin-placement | `closed query` → `LmsAdminPortalListPlacementTestsResponse` | application/json / 200 | 21-15 / 1 / served |
| `list-placement-assignments` | `GET /api/v1/lms/admin/placement_assignments` | `listPlacementAssignments` / `placement` | placement / collection / admin-placement | `closed query` → `LmsAdminPortalListPlacementAssignmentsResponse` | application/json / 200 | 21-15 / 1 / served |
| `assign-placement` | `POST /api/v1/lms/admin/enrolments/{enrolmentId}/placement_assignments` | `assignPlacement` / `placement` | placement / action / admin-placement | `LmsAdminPortalAssignPlacementRequest` → `LmsAdminPortalAssignPlacementResponse` | application/json / 200 | 21-15 / 1 / served |
| `send-exam-link` | `POST /api/v1/lms/admin/placement_assignments/{assignmentId}/exam_link` | `sendExamLink` / `placement` | placement / action / admin-placement | `LmsAdminPortalSendExamLinkRequest` → `LmsAdminPortalSendExamLinkResponse` | application/json / 200 | 21-15 / 1 / served |
| `revoke-placement` | `POST /api/v1/lms/admin/placement_assignments/{assignmentId}/revoke` | `revokePlacement` / `placement` | placement / action / admin-placement | `LmsAdminPortalRevokePlacementRequest` → `LmsAdminPortalRevokePlacementResponse` | application/json / 200 | 21-15 / 1 / served |
| `complete-placement` | `POST /api/v1/lms/admin/enrolments/{enrolmentId}/placement_complete` | `completePlacement` / `placement` | placement / action / admin-placement | `LmsAdminPortalCompletePlacementRequest` → `LmsAdminPortalCompletePlacementResponse` | application/json / 200 | 21-15 / 1 / served |
| `preview-import` | `POST /api/v1/lms/admin/imports/preview` | `previewImport` / `import` | import-preview / create / admin-import | `LmsAdminPortalPreviewImportRequest` → `LmsAdminPortalPreviewImportResponse` | application/json / 201 | 21-17 / 1 / served |
| `get-import-preview` | `GET /api/v1/lms/admin/imports/{previewId}` | `getImportPreview` / `import` | import-preview / entity / admin-import | `closed query` → `LmsAdminPortalGetImportPreviewResponse` | application/json / 200 | 21-17 / 1 / served |
| `commit-import` | `POST /api/v1/lms/admin/imports/{previewId}/commit` | `commitImport` / `import` | import-preview / action / admin-import | `LmsAdminPortalCommitImportRequest` → `LmsAdminPortalCommitImportResponse` | application/json / 200 | 21-18 / 1 / served |
| `export-roster` | `POST /api/v1/lms/admin/exports/roster` | `exportRoster` / `export` | export / create / admin-export | `LmsAdminPortalExportRosterRequest` → `binary` | text/csv; charset=utf-8, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet / 200 | 21-21 / 1 / served |
| `export-gradebook` | `POST /api/v1/lms/admin/exports/gradebook` | `exportGradebook` / `export` | export / create / admin-export | `LmsAdminPortalExportGradebookRequest` → `binary` | text/csv; charset=utf-8, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet / 200 | 21-21 / 1 / served |
| `export-results` | `POST /api/v1/lms/admin/exports/results` | `exportResults` / `export` | export / create / admin-export | `LmsAdminPortalExportResultsRequest` → `binary` | text/csv; charset=utf-8, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet / 200 | 21-21 / 1 / served |
| `list-audit-events` | `GET /api/v1/lms/admin/audit_events` | `listAuditEvents` / `audit` | event-log / collection / admin-audit | `closed query` → `LmsAdminPortalListAuditEventsResponse` | application/json / 200 | 21-03 / 1 / served |

The early owners stay single registrations: classes/references 21-04, sessions 21-05, audit/history 21-03. Later UI/completion plans do not register them again. Route/controller locations are each row's `routeFiles`/`controllerFile` in the register; no operation was moved by this run.

## Final host evidence still required

Execute the exact selected backend, both-theme portal and required disposable PostgreSQL commands appended to [21-23-SUMMARY.md](21-23-SUMMARY.md). Require actual mounted inventory, matrix refusals, safe DTOs, retained authoring and rebuilt retired-route negatives. A skip is missing evidence. Historical passing runs establish their recorded revisions, not a new final runtime pass.

Configured delivery/inbox and an actual family conversation are operator UAT; deployment-proxy delivery, application-server memory/concurrency and disk-save guarantees remain unmeasured. The approved 2048-character session online-link contract versus the existing 500-character model limit remains the documented 21-13 gap; no schema edit is authorized here. Full milestone suites and phase close are outside this continuation.
