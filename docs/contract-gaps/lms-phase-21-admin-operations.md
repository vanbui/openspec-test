# lms: Phase 21 admin operations (portal, enrolment lifecycle, people, timetable, data and audit)

**Status:** Approved as written by the operator (vanbui) on 2026-12-06, including the review amendment in section 13 and the IAM confirmation (no IAM type, grant or SCIM change). Proposed 2026-12-06 by the lms workstream (v2.0 Phase 21, formerly Phase 23).
**Affected workstreams:** `lms` reads every LMS type and operation below and owns the portal. `csrm` reads none of these LMS types, but is named because changes reach shared backend policies, catalogue validation, Role links on IdamBox User, the admin entry, the shared contract and JDL. `iam` owns the generic identity and Role grant boundary. **Confirmation requested:** the existing IAM or platform-superuser explicit Role assignment path can grant `role.lms_administrator` without IAM type, grant or SCIM changes; portal Tutor grants preserve identity ownership and every other Role. Inspection supports this conclusion (Role ownership/invalidation in `apps/backend/src/platform/`, guarded identity writes in `apps/backend/src/iam/identity/`, additive Parent assignment in `apps/backend/src/lms/family/links.ts`), but operator confirmation remains part of this gate. If confirmation fails, amend this record and gate the IAM delta; do not broaden portal authority. `demo`: no change.
**Roadmap:** `.planning/workstreams/lms/ROADMAP.md`, Phase 21, ADM-03, ENR-07, ENR-08, ADM-04, ADM-05; QA-07 rejected-enrolment carry-in. LUAT-005 and LUAT-049; K6, K12 and K14. The original `docs/migration/lms/PHASES.md` covers v1.0; its standing gate continues to apply to every plan.
**Context:** `.planning/workstreams/lms/phases/21-admin-web-portal-and-enrolment-lifecycle/21-CONTEXT.md`, P21-01 to P21-30. `docs/contract-gaps/lms-phase-21-admin-portal.md` was read in full: items 1–8 and the six operator choices are fixed. D-26 is already reversed for this Role; D-18 remains for content authoring until v3.0 Phase 23. No other D-01..D-30 decision is reopened.

## Summary

| # | Change | Kind | Requirement |
|---|---|---|---|
| 1 | LMS Administrator Role, eight Admin Functions, dedicated FunctionAPIs and Role-bound whole-centre scope | Grants, policy | ADM-03 |
| 2 | Enrolment lifecycle fields, predecessor history, trial and placement booking | Datamodel, JDL | ENR-07, ENR-08 |
| 3 | Enrolment decision and lifecycle operations with family-contact tasks | Operations | ENR-07, ENR-08 |
| 4 | People, family, consent, Tutor assignment, class and timetable operations | Operations and guarded writes | ADM-03 |
| 5 | ENTRANCE assignment and exam-link operations, MODULE authoring retained | Split admin surface | ENR-08 |
| 6 | CSV preview and atomic commit for Students, families and classes | Operation and temporary preview type | ADM-04 |
| 7 | CSV/XLSX roster, gradebook and results downloads; one export runtime dependency | Operations | ADM-04 |
| 8 | Extend append-only event model; Admin audit read and learner history | Datamodel, operations | ADM-05 |
| 9 | Retire matching operational Strapi admin pages/actions/routes after portal E2E | Admin | ADM-03 |
| 10 | Admin personas, lifecycle fixtures, 50-Student CSV and QA-07 rejection | Development seed and fixtures | All |

Existing public single and family enrolment operations, birthrights, Student/Tutor/Parent grants and payloads remain served. Existing `enrolmentStatus` values keep their meanings. Existing class `students` and `tutors` relations remain authorization inputs, updated only by guarded workflows. Historical authoring and audit rows remain readable by their existing owners. Proposed schema below is documentation, not an edit to `docs/references/specification.json` or `docs/references/idambox-datamodel.jdl`. Served paths include `/api`; specification paths omit that prefix.

## 1. Role, Functions and FunctionAPI identity

`role.lms_administrator`: name `LMS Administrator`, application `lms`, `birthright: false`. It holds the eight Functions below and existing `function.dashboard.dashboard` and `function.profile.profile`. It gains no Tutor marking, publish, amendment, Student attempt or Parent write Function. A combined-role person gets union navigation, but each Admin operation has only its Admin descriptor branch. Existing common dashboard/profile operations retain their existing self/birthright path; those shared Functions do not grant another person's profile.

| Function id | Menu | FunctionAPI suffixes in section 3 |
|---|---|---|
| `function.admin.enrolments` | Admin:Enrolments | listEnrolments, getEnrolment, approveEnrolment, rejectEnrolment, placeEnrolment, bookTrial, completeTrial, withdrawEnrolment, reenrolEnrolment, transferEnrolment, recordFamilyContact, resendPasswordSetup |
| `function.admin.people` | Admin:People | listPeople, getPerson, updateLearnerProfile, getFamily, linkGuardian, revokeGuardian, recordConsent, grantTutor, revokeTutor, getLearnerHistory |
| `function.admin.classes` | Admin:Classes | listClasses, getClass, createClass, updateClass, setClassTutors, getRoster, getReferences |
| `function.admin.timetable` | Admin:Timetable | listSessions, generateSessions, cancelSession, moveSession, bookMakeUp, getSessionRoll, correctSessionRoll |
| `function.admin.placement` | Admin:Placement | listPlacementTests, listPlacementAssignments, assignPlacement, sendExamLink, revokePlacement, completePlacement |
| `function.admin.import` | Admin:Data:Import | previewImport, getImportPreview, commitImport |
| `function.admin.export` | Admin:Data:Export | exportRoster, exportGradebook, exportResults |
| `function.admin.audit` | Admin:Audit | listAuditEvents |

Every suffix above is an exact id after prefix `functionApi.admin.` (for example `functionApi.admin.approveEnrolment`). Every route row below maps to exactly one id and one Function; there are 49 Admin FunctionAPIs. Specification operation ids use the explicit prefix `lms/admin-` plus the row’s kebab-case name. The catalogue `url` is `METHOD:/api/v1/lms/admin/...` with brace parameters. Both catalogue copies must be updated together after approval, including counts, design notes and served-operation checks. No grant to Student, Tutor, Parent, CSRM Roles or source-service principals.

Only IAM or a platform superuser grants/revokes LMS Administrator. The portal accepts no arbitrary Role id. `grantTutor`/`revokeTutor` resolve the one explicit LMS Tutor Role server-side, connect/disconnect it under a locked IdamBox User and preserve all other Roles and identity fields. Reject inactive/protected service principals and source-owned identities where existing ownership guards forbid the write; never override an IAM refusal. Cache invalidation uses the existing Document Service/commit hooks; ordinary cross-node grant edits retain the current 60-second cache contract. Class Tutor revocation also removes that person's LMS Tutor class links in the same transaction with per-class events. Regranting does not restore assignments. No account disable or cross-application Role write is exposed.

## 2. Common request, response and record scope

Authenticated operations run `global::idambox-app-enabled` (`lms`), `global::idambox-function-api` with the exact operation, then `global::lms-record-scope`. Add `admin?: string` on descriptors and an `admin` branch selected only by an explicit, non-birthright LMS Administrator Role holding that operation. Missing descriptor/branch, inactive identity, wrong application, source principal or unknown rule denies. LMS disabled refuses every new route. Strapi admin login alone confers none of these grants.

Whole-centre means LMS records at every campus. It never means unrestricted IdamBox Users: people queries include only users with an LMS learner profile, active guardian link or explicit LMS Tutor/Parent/Administrator Role. An exact-email guardian/Tutor lookup may resolve an existing active ordinary human user for linking/granting, but returns no directory search outside LMS, and yields a uniform conflict for ineligible accounts. No identity create/edit endpoint is added. Existence and eligibility are rechecked in the transaction; body identifiers cannot choose another scope branch.

Notation used in section 3:

- `ID`: Strapi documentId, exactly 24 lowercase alphanumeric characters; `Instant`: ISO UTC instant; `Day`: ISO date interpreted in `Australia/Sydney`, displayed `en-AU`.
- `Ref`: `{documentId:ID,name:string}`; `Person`: `{documentId:ID,displayName:string,email:string,accountStatus:"active"|"inactive",lmsRoles:string[],updatedAt:Instant}`. Only admitted Admin people reads include email; no credentials, external subjects or source keys.
- `Page<T>`: `{data:T[],pagination:{page:number,pageSize:number,total:number,hasMore:boolean}}`. `page` defaults 1, max 100000; `pageSize` defaults 25, max 100. Stable sort is named field then documentId. List queries accept only the named filters and pagination, never arbitrary Strapi filters/populate/fields.
- `One<T>`: `{data:T}`. Successful creates return 201, reads/updates/actions 200. Binary downloads return 200. No request body on reads.
- All JSON writes: exactly `{data:{...named fields...}}`, no extra properties at either level. `W` means `expectedUpdatedAt:Instant,requestId:UUID`; all action bodies include W. Non-idempotent creates include `requestId` without expectedUpdatedAt. `reason` is trimmed 1–500 characters; change notes stay within Phase 19’s 200-character limit. Every other text is bounded as below or by its existing schema.
- Use persisted request identity per actor, operation and requestId, with a body digest in the audit event. Same request/body replays the recorded safe outcome with no additional write, event or send; changed body with reused id is 409. Check replay before concurrency. This includes binary exports (recompute safe current data on replay but never relax projection), import commits and all creates. No stored raw tokens or file bodies in replay records.
- Unknown/malformed/foreign entity ids use the QA-06 uniform 404; bad shapes and unsupported query keys 400; no grant 403 (or existing authentication refusal); stale state, duplicates and invalid transitions 409 with a non-sensitive machine code. Private `Cache-Control: no-store` on every response and attachment. Never reveal foreign records through counts or validation details.

Descriptors are fully defined by `{resource,kind,params,admin,writable}`. `params` is exactly the path’s brace ids (all ID), or `[]`. `writable` is exactly the row’s data keys including W/requestId, or `[]` for a read. Kinds: C collection, E entity, A action, N create. Resource/rule pairs below are proposed registry additions:

| Resource | Admin rule | Predicate and projection |
|---|---|---|
| enrolment | `admin-enrolments` | Centre LMS leads; E/A resolves enrolment, term and class before acting; explicit safe Enrolment projection |
| learner-profile | `admin-people` | LMS person scope above; target learner profile required for profile/history/family writes; safe People/Family DTOs |
| class | `admin-classes` | LMS classes and existing academic references only; safe Class/Roster DTOs, no content or marking fields |
| session | `admin-timetable` | LMS class sessions and validated class ids; Phase 19 DTOs and roll, with reasoned centre corrections |
| placement | `admin-placement` | Approved provisioned learner; ENTRANCE/ONLINE tests only, valid subject-level, row-associated assignment; never MODULE or raw token |
| import-preview | `admin-import` | Current actor owns preview, same digest/kind, not expired/committed; no other Admin's preview |
| export | `admin-export` | Existing LMS class/period filters checked before select; released-only data projector before serialization |
| event-log | `admin-audit` | LMS events only, safe audit DTO; no raw payload or other application's audit |

Whole-centre class access does not give marking or answer-key access. Dedicated Admin results/exports apply the Parent release projection: no `ai*`, no unpublished `tutor*` or `finalScore`, no submission body, question answers or `isCorrect`. Released online results use the existing submitted/released result semantics, never an in-progress score. Raw content APIs for enrolments, events, previews and tokens remain denied. Replace the broad denied-resource note for enrolments/events only with the explicit operations here; do not turn on generated CRUD.

## 3. Exact operation register

All relative paths in this table append to `/api/v1/lms/admin`. The `Name / suffix` column gives the exact operation id after `lms/admin-`, then FunctionAPI id after `functionApi.admin.`. The Function is section 1’s owner of that suffix. Scope is `resource/rule` from section 2; kinds and parameter/writable derivation are defined there. Shapes in sections 4–8 complete these DTOs, not arbitrary JSON.

| Method and path | Name / suffix | Scope; kind | Request query or data → response |
|---|---|---|---|
| GET `/enrolments` | list-enrolments / listEnrolments | enrolment; C | status?, lifecycleStatus?, campusId?, classId?, academicPeriodId?, contactPending? boolean, q? max120, page/pageSize → Page<Enrolment> newest first |
| GET `/enrolments/{enrolmentId}` | get-enrolment / getEnrolment | enrolment; E | no query → One<EnrolmentDetail> |
| POST `/enrolments/{enrolmentId}/approve` | approve-enrolment / approveEnrolment | enrolment; A | W, destination:CLASS or WAITLIST, classId? or subjectLevelId+academicPeriodId, reason → One<EnrolmentAction> |
| POST `/enrolments/{enrolmentId}/reject` | reject-enrolment / rejectEnrolment | enrolment; A | W, reason → One<EnrolmentAction> |
| POST `/enrolments/{enrolmentId}/place` | place-enrolment / placeEnrolment | enrolment; A | W, classId, reason → One<EnrolmentAction> |
| POST `/enrolments/{enrolmentId}/trial` | book-trial / bookTrial | enrolment; A | W, sessionId, reason → One<EnrolmentAction> |
| POST `/enrolments/{enrolmentId}/trial_outcome` | complete-trial / completeTrial | enrolment; A | W, outcome:ATTENDED or NO_SHOW or CANCELLED, reason → One<EnrolmentAction> |
| POST `/enrolments/{enrolmentId}/withdraw` | withdraw-enrolment / withdrawEnrolment | enrolment; A | W, reason → One<EnrolmentAction> |
| POST `/enrolments/{enrolmentId}/reenrol` | reenrol-enrolment / reenrolEnrolment | enrolment; A | W, targetClassId, reason → One<EnrolmentAction> (successor application) |
| POST `/enrolments/{enrolmentId}/transfer` | transfer-enrolment / transferEnrolment | enrolment; A | W, targetClassId, reason → One<EnrolmentAction> (source and successor) |
| POST `/enrolments/{enrolmentId}/family_contact` | record-family-contact / recordFamilyContact | enrolment; A | W, decisionEventId, channel:PHONE or IN_PERSON or EMAIL, contactedAt, outcome max200, sendReference? max120 → One<EnrolmentAction> |
| POST `/enrolments/{enrolmentId}/password_setup` | resend-password-setup / resendPasswordSetup | enrolment; A | W → One<{passwordSetup:existing safe outcome}> |
| GET `/people` | list-people / listPeople | learner-profile; C | q? max120, role? Student/Tutor/Parent/LMS Administrator, campusId?, page/pageSize → Page<Person> by displayName |
| GET `/people/{personId}` | get-person / getPerson | learner-profile; E | no query → One<PersonDetail> |
| PUT `/people/{personId}/learner_profile` | update-learner-profile / updateLearnerProfile | learner-profile; A | W, profile:{contactPhone?,guardianName?,guardianEmail?,guardianPhone?,gender?,dateOfBirth?,homeAddress?,daySchool?,daySchoolLevel?,campusId?} → One<PersonDetail> |
| GET `/people/{personId}/family` | get-family / getFamily | learner-profile; E | no query → One<Family> |
| POST `/people/{personId}/guardians` | link-guardian / linkGuardian | learner-profile; A | W, guardianEmail max254, relationship:PARENT/GUARDIAN/CARER, reason → One<Family> |
| POST `/guardian_links/{linkId}/revoke` | revoke-guardian / revokeGuardian | learner-profile; A | W, reason → One<Family> |
| POST `/people/{personId}/consents` | record-consent / recordConsent | learner-profile; A | W, kind:AI_MARKING/MEDIA/COMMUNICATION, status:GIVEN/WITHDRAWN, reason → One<Family> |
| POST `/people/{personId}/tutor_role` | grant-tutor / grantTutor | learner-profile; A | W, reason → One<Person> |
| POST `/people/{personId}/tutor_role/revoke` | revoke-tutor / revokeTutor | learner-profile; A | W, reason → One<Person> |
| GET `/people/{personId}/history` | get-learner-history / getLearnerHistory | learner-profile; E | eventType?, from?, to?, page/pageSize → Page<AuditEvent> |
| GET `/classes` | list-classes / listClasses | class; C | campusId?, academicPeriodId?, subjectLevelId?, q? max120, page/pageSize → Page<Class> by className |
| GET `/classes/{classId}` | get-class / getClass | class; E | no query → One<Class> |
| POST `/classes` | create-class / createClass | class; N | requestId, ClassInput → One<Class> |
| PUT `/classes/{classId}` | update-class / updateClass | class; A | W, ClassInput partial → One<Class> |
| PUT `/classes/{classId}/tutors` | set-class-tutors / setClassTutors | class; A | W, tutorIds:distinct ID[0..20], reason → One<Class> |
| GET `/classes/{classId}/roster` | get-roster / getRoster | class; E | page/pageSize → Page<RosterRow> |
| GET `/references` | get-references / getReferences | class; C | kind:campuses/academicPeriods/subjectLevels/tutors, q? max120, page/pageSize → Page<Ref> |
| GET `/sessions` | list-sessions / listSessions | session; C | from:Day,to:Day (max42 days), classId?, campusId? → One<{sessions:Session[]}> |
| POST `/classes/{classId}/sessions/generate` | generate-sessions / generateSessions | session; A | W, weekday:1..7,startTime:HH:mm,durationMinutes:1..480,campusId?,room? max100,onlineLink? HTTPS,reason → One<{createdIds:ID[],skipped:number}> |
| POST `/sessions/{sessionId}/cancel` | cancel-session / cancelSession | session; A | W, changeNote max200, reason → One<Session> |
| POST `/sessions/{sessionId}/move` | move-session / moveSession | session; A | W, startsAt,endsAt,campusId?,room?,onlineLink?,changeNote,reason → One<Session> |
| POST `/sessions/{sessionId}/make_up` | book-make-up / bookMakeUp | session; A | W, startsAt,endsAt,campusId?,room?,onlineLink?,changeNote,reason → One<Session> |
| GET `/sessions/{sessionId}/roll` | get-session-roll / getSessionRoll | session; E | no query → One<Roll> |
| PUT `/sessions/{sessionId}/roll` | correct-session-roll / correctSessionRoll | session; A | W, entries:existing Phase 19 whole-roll shape,reason → One<Roll> |
| GET `/placement_tests` | list-placement-tests / listPlacementTests | placement; C | subjectLevelId?,page/pageSize → Page<{documentId,title,subjectLevel:Ref}> (no questions) |
| GET `/placement_assignments` | list-placement-assignments / listPlacementAssignments | placement; C | enrolmentId?,testId?,page/pageSize → Page<PlacementAssignment> |
| POST `/enrolments/{enrolmentId}/placement_assignments` | assign-placement / assignPlacement | placement; A | W, testId, reason → One<PlacementAssignment> |
| POST `/placement_assignments/{assignmentId}/exam_link` | send-exam-link / sendExamLink | placement; A | W → One<{assignmentId:ID,delivery:existing safe send outcome}> |
| POST `/placement_assignments/{assignmentId}/revoke` | revoke-placement / revokePlacement | placement; A | W, reason → One<PlacementAssignment> |
| POST `/enrolments/{enrolmentId}/placement_complete` | complete-placement / completePlacement | placement; A | W, assignmentId, reason → One<EnrolmentAction> |
| POST `/imports/preview` | preview-import / previewImport | import-preview; N | multipart file plus data:{requestId,kind:STUDENTS/FAMILIES/CLASSES} → One<ImportPreview> |
| GET `/imports/{previewId}` | get-import-preview / getImportPreview | import-preview; E | page/pageSize → One<ImportPreviewPage> |
| POST `/imports/{previewId}/commit` | commit-import / commitImport | import-preview; A | W, digest:SHA256 → One<ImportCommit> |
| POST `/exports/roster` | export-roster / exportRoster | export; N | requestId,classId,format:CSV/XLSX → attachment |
| POST `/exports/gradebook` | export-gradebook / exportGradebook | export; N | requestId,classId,format:CSV/XLSX → attachment |
| POST `/exports/results` | export-results / exportResults | export; N | requestId,classId,academicPeriodId,format:CSV/XLSX → attachment |
| GET `/audit_events` | list-audit-events / listAuditEvents | event-log; C | actorId?,action?,targetType?,targetId?,studentId?,from?,to?,page/pageSize → Page<AuditEvent> newest first |

The register has 49 rows. A descriptor’s rule comes from its scope resource; e.g. reject is `{resource:"enrolment",kind:"action",params:["enrolmentId"],admin:"admin-enrolments",writable:["expectedUpdatedAt","requestId","reason"]}`. Parameter resolution for `guardian_links/{linkId}` resolves the stored learner before applying admin-people. `previewId`, `personId`, `assignmentId`, `sessionId` and `classId` follow the same stored-target rule. No caller-provided actor, event, provisioning, state, membership or Role fields are writable.

For `grantTutor`, an exact-email existing-human resolver is included on `listPeople` only when q is an email and role=Tutor; its result is the same safe Person DTO, only for an eligible candidate, never a general cross-app search. The write independently rechecks eligibility. This narrow candidate lookup is covered by the IAM confirmation above.

## 4. Enrolment datamodel and lifecycle (P21-07 to P21-15)

Additive fields on `lms-enrolment` / JDL `LmsEnrolment`:

| Field | Type | Rule |
|---|---|---|
| lifecycleStatus | enum APPLICANT, WAITLIST, TRIAL, PLACEMENT, ENROLLED, WITHDRAWN, TRANSFERRED, REJECTED | new leads APPLICANT; legacy ambiguous rows null until reviewed |
| lmsClass | manyToOne LmsClass | only ENROLLED/TRANSFERRED or closed historical placement; not an access grant by itself |
| academicPeriod, subjectLevel | manyToOne LmsAcademicPeriod, LmsSubjectLevel | required by approval, validated against destination |
| predecessor | self manyToOne LmsEnrolment | immutable on successor; no cycles |
| lifecycleChangedAt, waitlistedAt, closedAt | datetime | server-derived; closedAt for WITHDRAWN/TRANSFERRED |
| decisionReason | private string max500 | family-safe reason; no staff-only sensitive notes |
| trialSession | manyToOne LmsSession | required in TRIAL, preserved after completion |
| trialOutcome | enum ATTENDED, NO_SHOW, CANCELLED (nullable) | completion required before placement |
| placementAssignment | manyToOne LmsOnlineTestAssignment | ENTRANCE only; current row's assignment |
| pendingContacts | private json array | bounded pending decision references and family-safe snapshot, described below; canonical completed history is events |

Preserve `enrolmentStatus`, `provisionedUser`, family relation, requested consents, guardian strings and own-email guard. Require APP PENDING ⇔ lifecycle APPLICANT (except legacy null); REJECTED ⇔ REJECTED; APPROVED ⇔ WAITLIST/TRIAL/PLACEMENT/ENROLLED/WITHDRAWN/TRANSFERRED. Withdrawal never disables the shared IdamBox User or removes their other Roles. Multiple subject/class enrolments per learner are allowed, at most one open lifecycle row per learner, class and period; pending successors cannot duplicate the same learner/target period/class. Use learner/profile and class parent-row locks on PostgreSQL and the existing SQLite transaction pattern, not a SQLite-only uniqueness claim.

| Action | From → to | Required effects / refusal |
|---|---|---|
| Public submit / Students import / family import | none → PENDING/APPLICANT | Existing duplicate rule and uniform public acceptance; import returns Admin row diagnostics |
| approve CLASS | PENDING/APPLICANT → APPROVED/ENROLLED | Resolve active class, campus, subject-level and period; provision guarded learner/profile and family once; add class.students; append event and pending contact atomically |
| approve WAITLIST | PENDING/APPLICANT → APPROVED/WAITLIST | Require campus, subject-level, period; provision once and apply family approval; no class membership; set waitlistedAt and pending contact |
| reject | PENDING/APPLICANT → REJECTED/REJECTED | Required reason, event and pending contact; no identity or membership creation |
| trial | APPROVED/WAITLIST → APPROVED/TRIAL | One future SCHEDULED session matching campus/subject-level/period; supervised booking only, no class.students or regular class-work access |
| trial outcome | APPROVED/TRIAL → APPROVED/WAITLIST | Record ATTENDED/NO_SHOW after end, CANCELLED at any time; append outcome event; no automatic enrolment |
| assign placement | APPROVED/WAITLIST → APPROVED/PLACEMENT | One ENTRANCE ONLINE assignment for the provisioned active learner and subject-level; send is a separate operation |
| placement complete/revoke | APPROVED/PLACEMENT → APPROVED/WAITLIST | Complete requires SUBMITTED attempt; revoke invalidates outstanding token. Preserve attempt and result; human decides class |
| place | APPROVED/WAITLIST → APPROVED/ENROLLED | Explicit matching class/term, membership and pending contact; trial/placement must first complete or cancel |
| withdraw | APPROVED WAITLIST/TRIAL/PLACEMENT/ENROLLED → APPROVED/WITHDRAWN | Required reason; cancel booking/revoke outstanding placement capability; remove only unneeded class membership; pending contact |
| term re-enrol | ENROLLED or WITHDRAWN or TRANSFERRED source → new PENDING/APPLICANT successor | Target class must be in a later academic period, same verified learner; source unchanged, no new identity or membership until successor approval |
| transfer | APPROVED/ENROLLED → APPROVED/TRANSFERRED plus APPROVED/ENROLLED successor | Different target class, same academic period and compatible subject-level; campus may differ. Atomic membership move, predecessor, reason and two linked events; one family-contact task on successor |

Changing subject-level is a fresh reviewed re-enrolment/application, not an unrestricted transfer. No reopen of REJECTED/WITHDRAWN/TRANSFERRED rows; fresh application or explicit successor preserves evidence. Only centre staff reconcile legacy approved rows with ambiguous class/term using operator-reviewed evidence; no guessed historical membership. Existing class members keep access during backfill; mark ambiguous rows as “Placement needs review”, not APPLICANT.

Provisioning must adapt `apps/backend/src/lms/enrolment/approve.ts` and its lifecycle capability to carry authenticated IdamBox actor identity. Its current `admin::user` existence check cannot be satisfied with a spoofed numeric id. Public body cannot select the trusted actor context. Re-enrol/transfer reuses only the source’s `provisionedUser`; a new public/import lead colliding by email still requires administrator identity resolution through the established identity owner. No learner onto a guardian email until Phase 25. On family approval reuse guardian by the existing guarded Phase 20 rules, grant Parent and link/record chosen consents exactly once. Existing password-setup response/refusal/resend semantics stay; password setup is not an enrolment decision notice.

`Enrolment`: documentId, firstName, lastName, campus:Ref|null, enrolmentStatus, lifecycleStatus|null, academicPeriod:Ref|null, subjectLevel:Ref|null, lmsClass:Ref|null, provisionedUser:{documentId,displayName}|null, lifecycleChangedAt|null, updatedAt, contactPending:boolean. `EnrolmentDetail` additionally contains contactEmail/contactPhone, guardian contact, familyEnrolmentId|null, dateOfBirth/yearLevel/daySchool, requestedConsents, childHasOwnEmail, predecessorId|null, trial:{sessionId,outcome}|null, placement:{assignmentId,attemptStatus}|null and pendingContacts. No external subject or password token. `EnrolmentAction`: `{enrolment:EnrolmentDetail,successor:EnrolmentDetail|null,eventIds:ID[],passwordSetup?:existing outcome}`.

### “The family is told” before v3.0 notifications

Every approval, rejection, class placement, withdrawal and transfer creates an outstanding contact item in the same transaction. A term re-enrolment creates its task when decided, not merely drafted. Trial booking/outcome and placement send also create operational contact evidence. `pendingContacts` items: `{decisionEventId:ID,action:string,createdAt:Instant,summary:string,reason:string,recipient:{name:string,phone:string|null,email:string|null}}`, max 50; refuse another transition with 409 CONTACT_BACKLOG_FULL instead of dropping evidence. Recipient is the original submitting guardian/contact for an unprovisioned lead, or an ACTIVE guardian for an approved learner; choose from stored details, not an arbitrary body recipient. Unlinking revokes that guardian as a future recipient; recompute eligible recipients before contact recording. Adult/self contact uses the learner's stored contact. No email or phone is exposed publicly.

The queue and detail say “Decision saved — family contact needed” and provide a family-safe summary and rejection reason for staff to read. Staff call or tell the family in person, then acknowledge successful contact; no-answer is kept outstanding and does not count. `family_contact` validates the referenced decision belongs to this enrolment, the recipient remains eligible, `contactedAt` is no earlier than the decision and no later than server time, and reason/outcome contains no secrets. It removes only that pending item and appends `FAMILY_CONTACT_RECORDED`. EMAIL acknowledgements require a verifiable successful real operational send event reference from existing delivery services; Phase 21 adds no generic mail composer or notification scheduler. A stub, queued job, password setup mail or exam-token mail cannot acknowledge an approval/rejection notice. Phone and in-person remain complete supported paths in this phase. A cancelled or replaced contact item records a reasoned event, never silently disappears.

This is a minimal operational contact workflow, not COMMUNICATION-consent marketing or the deferred notification system. Do not send optional communications without GIVEN consent. Existing required password/exam operational sends retain their approved purpose and guards. UAT must demonstrate the family being told by a recorded successful call/in-person acknowledgement, with the rejected reason visible to staff and conveyed, rather than claiming an unconfigured mailer delivered it.

## 5. People, families, classes and timetable (P21-16, P21-17)

`PersonDetail`: Person plus learnerProfile (existing allowed profile fields and updatedAt) or null; no editable identity names, username, primary email, externalSubject, accountStatus, protected, roles[] or source fields. Learner profile edits validate the existing shared profile schema (phone 40, guardian name/school 120, email 254, address 500; enums/dates as existing schema); guardian strings are legacy contact fields, never authorization links. A campus edit cannot move an enrolment. Guardian linking resolves an existing active human by exact normalized email; unknown email returns conflict and goes to the established family enrolment/identity process, never provisions a user ad hoc. Student and guardian cannot be the same. Create a fresh ACTIVE link under the learner lock, grant Parent additively; revoke never reactivates an old row. Parent Role may remain after last unlink with empty scope.

`Family`: `{student:Person,links:[{documentId,guardian:Person,relationship,status,source,linkedAt,revokedAt,updatedAt}],consents:[{kind,status:GIVEN/WITHDRAWN/NOT_GIVEN,recordedAt,recordedVia}]}`. Use existing Phase 20 consent logic and recordVia CENTRE; require the reason as paper-verification evidence. No Admin may fabricate Parent identity. The Admin view supplies the existing retention notice and consent history. Add `actorRole:"LMS Administrator"` and the IdamBox actor to all these events. Learner history opens keep Phase 20 deduplication and retention (24 months only for record-opened events).

`ClassInput`: required on create `className` max120, `subjectLevelId`, `academicPeriodId`, `campusId`; optional `description` max500, `startDate`, `endDate`, `classDayTime` max120, `zoomLink` HTTPS max2048. Dates inside the period and end after start. No students/tutors/modules/announcements/coverImage or nested relations. Subject-level, campus and term become immutable once an active enrolment/session exists; use transfer/new class instead. `Class`: documentId, className, description, startDate/endDate, academicPeriod:Ref, subjectLevel:Ref, campus:Ref, classDayTime, zoomLink (Admin operational use only), tutors:Person[], studentCount, updatedAt. Class references never return questions or content. `RosterRow`: studentId, displayName, enrolmentId, lifecycleStatus, yearLevel, campus:Ref, period:Ref. No direct roster membership write or class deletion.

Session/roll responses and input entries keep `docs/contract-gaps/lms-phase-19-timetable-attendance.md` shapes. Generation is centre-local, at most 200 sessions, within term/class intersection, idempotently skips the same class/start; reports created ids and skipped count. Cancel/move/make-up validate the same status/time/location guards and emit Phase 19 events with the portal actor. At least campus or HTTPS link is required. Session change notes are family-visible and bounded 200. Amend the Phase 19 attendance invariant so recordedBy can also be the authenticated LMS Administrator for this dedicated correction path; a Tutor still must be assigned and cannot record their own attendance. An Admin likewise cannot correct their own attendance. The existing recordedBy relation already targets IdamBox User, so no field retype is needed. Admin roll correction accepts existing statuses and reasons, including after the Tutor’s 14-day window, but requires the administrative reason; reject cancelled sessions, duplicate/non-member Students, illegal reason/note combinations and stale writes. Trial attendance is its supervised booking outcome, not a fabricated roster entry. Admin may see centre roll notes solely in this operational correction DTO; no note reaches Parent/Student/export projections.

## 6. Placement assignment split (P21-11, P21-18)

Keep `testType` MODULE/ENTRANCE unchanged. PLACEMENT is the enrolment’s use of an ENTRANCE test; it adds no competing content entity. Add optional private `enrolment` manyToOne LmsEnrolment and `purpose` enum ENTRANCE/PLACEMENT to `lms-online-test-assignment` / JDL LmsOnlineTestAssignment; no purpose on MODULE. New portal assignments use purpose PLACEMENT and link the source row; pre-existing ENTRANCE rows remain eligible for legacy send/revoke if an approved provisioned learner can be resolved unambiguously. All candidate, list, create, send and revoke operations explicitly require ENTRANCE and deliveryMode ONLINE. No module test questions, option keys, answer payloads or marking access in the portal.

`PlacementAssignment`: `{documentId,enrolmentId:ID|null,student:{documentId,displayName},test:{documentId,title,subjectLevel:Ref},purpose,assignedAt,sentAt,sendCount,revokedAt,attempt:NONE/IN_PROGRESS/SUBMITTED,updatedAt}`; submitted result summary may include only existing released score/maxScore, never an answer key or provisional score. No raw exam token/hash, expiry secret, admin credential or sender's private id. The existing single-test expiring capability remains independent of login (D-17). Preserve duplicate studentTestKey, no reassignment/reset of a submitted attempt, send throttling and revocation behavior. A transfer/withdrawal revokes only unfinished placement capability associated with that row.

Retain `admin::lms.test-assignment.manage` for MODULE authoring, with all server routes filtered to MODULE before pagination and refusing ENTRANCE ids. Retire the shared `admin::lms.exam-link.send` action for operations, replace its MODULE-only residual with `admin::lms.module-exam-link.send` (Strapi admin authoring RBAC, no portal Function). MODULE send/revoke retains its existing capability service but refuses ENTRANCE. Remove entrance selectors and send panels from the old assignment page, including learner content-manager panels. No browser-only split. The contract amendment narrows D-18 exactly as decision 2 authorizes; it does not move MODULE authoring early.

## 7. Import shapes and preview (P21-19, P21-20)

CSV only: UTF-8 (optional BOM), comma-delimited, quoted cells/newlines under standard CSV escaping, unique exact headers, no unknown columns. Maximum 2 MiB and 500 data rows per file, 1000 characters per cell (smaller field bounds prevail), no formulas or control characters apart from quoted newline in allowed text. Trim outer whitespace and case-fold email, not names for storage. Dates YYYY-MM-DD, booleans exactly true/false, enums as listed, multi-id fields semicolon-separated. No numeric database ids or display-name matching. A header-only file is invalid. Do not add a spreadsheet reader for CSV.

| Kind | Required headers | Optional headers | Effect on commit |
|---|---|---|---|
| STUDENTS | studentKey,firstName,lastName,email,campusId | dateOfBirth,yearLevel,daySchool,contactPhone,guardianName,guardianEmail,guardianPhone,subjectIds | Each unique studentKey (file-local max64) creates a PENDING/APPLICANT lms-enrolment, not an account or Role. Existing identity collision is a row error, not an identity merge. No consents are inferred |
| FAMILIES | familyKey,childKey,guardianFirstName,guardianLastName,guardianEmail,relationship,campusId,privacyNoticeVersion,childFirstName,childLastName,dateOfBirth,yearLevel,AI_MARKING,MEDIA,COMMUNICATION | guardianPhone,childEmail,daySchool,subjectIds | Group by familyKey (max64); guardian/campus/notice fields must agree in the group; unique childKey max64 per group, 1–6 children; existing Phase 20 family submission and duplicate invariants; child without own email stores childHasOwnEmail false and remains unapprovable |
| CLASSES | classKey,className,subjectLevelId,academicPeriodId,campusId | description,startDate,endDate,classDayTime,zoomLink,tutorIds | Create classes only, classKey file-local max64; tutors are existing active explicit LMS Tutors. No learners or content imported |

**Clarification (operator decision, vanbui, 2026-12-10, plan 21-17):** the only "allowed text" column for a quoted embedded newline is CLASSES `description`. There, LF and CRLF are accepted and stored as LF, and a lone CR is refused. Every other column in all three templates (names, emails, phones, daySchool, relationship, className, classDayTime, keys, ids, dates, booleans and enums) is single-line: an embedded newline or other control character there is a row error.

DOB/yearLevel/subjects use Phase 20 constraints (age 3–25 where DOB is supplied, Y1..Y12, max10 valid subjects); family imports require all of them as on the family form. Enforce the approved family duplicate rule (normalized learner name plus DOB/campus among pending leads), existing single-lead duplicate rule on STUDENTS, and duplicate file keys/rows. No silent skips/updates: show duplicates as blocking row errors. CLASSES duplicate is existing or repeated normalized className+campus+period+subject-level. Family enrolment request consents are assertions of the recorded family submission; preview requires accepted privacy-notice version and explicit boolean values, with operator import confirmation that the source evidences those choices. They become current consents only at approval, exactly as Phase 20 does.

New private `lms-import-preview` (`lms_import_previews`), JDL `LmsImportPreview`: `actor` required manyToOne IdamBox User, `kind` enum STUDENTS/FAMILIES/CLASSES, `digest` SHA256 string64, `status` READY/INVALID/COMMITTED/EXPIRED, `expiresAt` datetime (30 minutes), `normalizedRows` private json, `diagnostics` private json, `committedAt` datetime nullable, `commitSummary` private json nullable. CreatedAt/updatedAt are framework fields. Server stores normalized content, never a public upload URL or raw source file. A daily LMS-gated cleanup removes uncommitted previews after 24 hours and purges committed normalizedRows/diagnostics after 24 hours, retaining digest/count/id links in the audit event; preview data is not audit history. No download of another actor’s preview, even by another Admin.

`ImportPreview`: `{documentId,kind,digest,status,expiresAt,updatedAt,counts:{rows,creates,errors},rows:[{rowNumber,key,action:CREATE/ERROR,values:typed normalized template row,errors:[{column,code,message}]}]}`; initial response returns first 100 rows. `ImportPreviewPage` adds the same metadata plus pagination for the row array; errors and later pages must remain accessible for the 50/500-row cases. `ImportCommit`: `{previewId,kind,created:number,documentIds:ID[],eventId:ID}`. Preview performs no enrolment/class/user/Role write; its own preview row and IMPORT_PREVIEWED event are allowed and disclosed.

Commit checks actor’s current grant, preview owner, TTL, status, request digest, concurrency and fresh duplicate/reference/ownership constraints. Lock preview and affected parent rows in stable order, then create all domain rows and audit events in one transaction or none. A stale reference/data conflict is 409 IMPORT_PREVIEW_STALE and requires a fresh preview; no partial success. Same committed request replays summary. Importing classes with Tutor links is authorized narrowly by the import Function and reuses exactly the class/Tutor validators; no arbitrary grant write is implied. The preview page names these effects before confirmation. Raw file content, emails and DOBs never enter audit payloads or logs.

## 8. Export columns and XLSX reason (P21-21, P21-22)

Every export is an explicit POST through the typed client; streaming/download transport must preserve the user's authorization without a frontend API facade or static API token. Server performs the released-only projection before building either file. Format CSV: UTF-8 BOM, comma delimiter, header row, escaped quotes/newlines and formula-neutralized text (leading =,+,-,@ or tab/control prefixes treated as literal). Format XLSX: real Office Open XML workbook, typed number/date/string cells, no formulas, macros, external links or arbitrary user sheet names. MIME `text/csv; charset=utf-8` or `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`, safe generated attachment name and no-store. XLSX has one sheet named Roster, Gradebook or Results; columns and row order match CSV. Maximum 10,000 output rows; 413 EXPORT_TOO_LARGE before file production, ask to narrow class/period. No silent truncation, public cache or stored public artifact.

| Export | Exact columns, in order | Row and order |
|---|---|---|
| Roster | studentId,studentName,yearLevel,campus,classId,className,academicPeriod,enrolmentId,lifecycleStatus | Current ENROLLED class members; studentName then studentId; reconcile legacy rows without inventing enrolmentId (blank when ambiguous) |
| Gradebook | studentId,studentName,classId,className,academicPeriod,workId,workTitle,workType,dueAt,submissionStatus,releaseStatus,score,maxScore,publishedAt,feedback | One learner/work item in class term, studentName/studentId then dueAt/workId; workType WRITING/ONLINE_TEST |
| Results | studentId,studentName,classId,className,academicPeriod,workId,workTitle,workType,attemptId,submittedAt,releaseStatus,score,maxScore,publishedAt,feedback | Submitted work in selected class/period, submittedAt then studentId/workId; no draft/in-progress attempt rows |

Allowed submissionStatus: NOT_STARTED, DRAFT, SUBMITTED. releaseStatus: Released or Not released. Unreleased gradebook/results rows have literal `Not released` and blank score, maxScore, publishedAt and feedback; no inferred draft score in a total. NOT_STARTED/DRAFT also have no result values. Released feedback is the family-safe Tutor publication only, never internal draft text. Exports never include `ai*`, unpublished `tutor*`, unpublished `finalScore`, question/answer text, correct-option flags, attendance notes, DOB, contact/guardian emails or token data. Admin cannot publish or amend. Dates serialize as ISO instants in CSV and typed UTC instants with a clear UTC header note in XLSX; class/period names use current DTOs. A fixture with unreleased sentinel values must show none in CSV, XML cells or download metadata.

**One new direct runtime dependency:** `write-excel-file` in `apps/backend`, Node entry `write-excel-file/node`. Maintained-package evidence checked 2026-12-06: upstream [changelog](https://github.com/catamphetamine/write-excel-file/blob/master/CHANGELOG.md) records 4.1.2/4.1.3 on 2026-12-05, including TypeScript fixes. Its [documentation](https://github.com/catamphetamine/write-excel-file/blob/master/README.md) describes Node output and typed cells. This export-only library meets the class-gradebook XLSX criterion; CSV renamed to XLSX cannot, and handwritten ZIP/XML adds avoidable maintenance. No browser bundle, spreadsheet reader, general workbook editor or second spreadsheet package is needed. Implementation pins the verified supported release and lockfile, checks license/runtime compatibility and round-trips a real workbook in validation. This approves one direct dependency with its necessary transitive tree, not a promise of zero transitives. No dependency is installed in this discussion.

## 9. Audit event model and audit view read (P21-23, P21-24)

Reuse `lms-event-log` / `LmsEventLog` and its trusted append-only path, dedupe key and schemaVersion. Add no second audit collection. Current required `userId` and `userDocumentId` cannot describe rejection before provisioning or a class/import action; make both nullable together for trusted centre-operation events only. Existing learner event validation remains required. Add optional `targetType` string120, `targetDocumentId` string24, `reason` private string500 and `correlationId` private UUID string36. New Admin events require all target/actor/time fields, reason where named, and `actorRole:"LMS Administrator"`; no request may set actor/time/dedupe/payload. Every new event has a safe target-label snapshot in its allowlisted payload, bounded to 200 characters. The subject remains the learner for learner-affecting actions and may be null for unprovisioned leads/classes/imports/exports. All subjectless events require an existing active authenticated actor and a permitted centre target. Legacy events retain adminUserId in payload and display `Strapi admin #id` or `System`; do not invent an IdamBox actor retroactively.

Event inputs include eventType/action, occurredAt, actor, subject or null, targetType/documentId (also existing sourceType/sourceDocumentId for compatibility), reason, correlationId/requestId, schemaVersion 2 and allowlisted payload: safe before/after state or relation ids, created counts, preview digest, export format/rowCount and delivery/contact outcome. Keep request dedupe/result metadata private. Never store tokens/hash, credentials, raw CSV, exported files, full work or sensitive identity blobs. Domain mutation and audit append share one transaction: if append fails, roll back. Export audit append is required before bytes leave the server; record generated/attempted download, never claim the user saved it. A delivery failure appends a separate outcome event; no overwrite of the original action.

| Action family | Event types |
|---|---|
| Decisions/lifecycle | ENROLMENT_APPROVED, ENROLMENT_REJECTED, ENROLMENT_PLACED, ENROLMENT_TRIAL_BOOKED, ENROLMENT_TRIAL_COMPLETED, ENROLMENT_WITHDRAWN, ENROLMENT_REENROLMENT_CREATED, ENROLMENT_TRANSFERRED (source), ENROLMENT_TRANSFER_RECEIVED (successor) |
| Contact/account setup | FAMILY_CONTACT_RECORDED, FAMILY_CONTACT_CANCELLED, PASSWORD_SETUP_REQUESTED plus existing safe delivery outcomes |
| People/family | LEARNER_PROFILE_UPDATED, GUARDIAN_LINKED, GUARDIAN_UNLINKED, CONSENT_RECORDED, TUTOR_ROLE_GRANTED, TUTOR_ROLE_REVOKED |
| Classes/timetable | CLASS_CREATED, CLASS_UPDATED, CLASS_TUTORS_CHANGED, SESSIONS_GENERATED, SESSION_CANCELLED, SESSION_MOVED, SESSION_MAKE_UP, ATTENDANCE_CORRECTED |
| Placement | PLACEMENT_ASSIGNED, PLACEMENT_LINK_REQUESTED, PLACEMENT_LINK_SENT or PLACEMENT_LINK_FAILED, PLACEMENT_REVOKED, PLACEMENT_COMPLETED |
| Data | IMPORT_PREVIEWED, IMPORT_COMMITTED and per-created-record events, DATA_EXPORTED |
| Record reads | LEARNER_RECORD_OPENED, existing Phase 20 hourly dedupe per actor/learner/resource |

Historical APPROVED events remain; new portal approvals write the version-2 ENROLMENT_APPROVED event with a migration-aware dedupe rule so replay of an old approval cannot create another identity or approval. Existing Phase 19/20 events keep their meaning; decorate the trusted actor/target data, do not duplicate events merely to rename them. New class/session fan-out may retain existing per-learner events with one correlation id, and the Admin view groups them to avoid misleading duplicate actions.

`GET /audit_events`: only the `admin-audit` rule and `function.admin.audit`. Optional filters in section 3, bounded from/to range 366 days, default last30 days, UTC instants, from≤to. Exact target/actor ids, enum action/targetType allowlists; join only within LMS. `AuditEvent`: `{documentId,occurredAt,actor:{documentId:ID|null,displayName,role},action,target:{type,documentId,label},student:{documentId,displayName}|null,reason:string|null,summary:string,changes:[{field,before:string|null,after:string|null}],correlationId:string|null}`. Only safe before/after scalar summaries, no raw payload/dedupe/request digest. Return a named action even if the target was archived, based on stored safe label snapshot. Stable occurredAt/documentId descending, paginate before joining large labels. Learner history further filters the subject and applicable enrolment target events. Audit list read creates no audit event itself, avoiding recursion. Other administrative reads need not log every page refresh; learner opens do retain Phase 20 events. Every successful administrative write, preview, send and export is shown, including Role and guardian changes.

Retention remains `docs/privacy/lms-retention.md`: only record-opened events expire at 24 months; other events retained while the learner exists, and subjectless centre-operation events have no deletion schedule in this phase (an explicit extension for operator approval). Document the extension in that policy after approval. Import preview cleanup is separate from event retention. No generic edit/delete endpoint for audit data, including Strapi content-manager.

## 10. Strapi admin retirement and model guards (P21-25)

| Existing page/panel/action | Retirement in the shipping plan |
|---|---|
| Enrolment approval and password-setup panel; `admin::lms.enrolment.approve` | Portal approve/reject/lifecycle and resend E2E pass, then remove panel, action registration and admin routes |
| Families/guardian/paper-consent operations; `admin::lms.families.manage` | Portal family/link/revoke/consent E2E pass, then remove operational page/action/routes |
| Learner history; `admin::lms.learner-history.read` | Portal learner-history and audit E2E pass, then remove old operational page/action/routes |
| Timetable generator; `admin::lms.sessions.generate` | Portal generate E2E pass, then remove menu/page/action/routes |
| Session editor changes/corrections; `admin::lms.sessions.change` | Portal cancel/move/make-up and roll correction E2E pass, then remove session side panel/action/routes |
| ENTRANCE assignment selectors and exam-link panels; operations half of `admin::lms.test-assignment.manage`, `admin::lms.exam-link.send` | Placement send/revoke E2E pass, then enforce the MODULE-only split in section 6 and retire operations action |
| `admin::lms.online-test.author`, `admin::lms.online-test.import`, `admin::lms.offline-exam.import` and math custom fields | Stay LMS-gated for content authoring until v3.0 Phase 23 |

The decision record says eleven actions but enumerates ten; the named action ids and actual registrations are authoritative. This record does not invent an eleventh grant. Some family/history surfaces are server registrations rather than links in `apps/backend/src/admin/app.tsx`; remove the registered server surface as well as whatever UI exists. Direct requests to retired routes must fail after retirement; hidden links alone fail the gate.

Guard portal-owned fields through Document Service and database lifecycle boundaries, covering content-manager, inverse relations, bulk edits and nested connect/disconnect/set. Refuse unmanaged writes to enrolment decision/lifecycle/user association, class students/tutors, session timing/status and roll correction, guardian links and consent records, and LMS User Role links. Do not prohibit other applications' Role links or IAM/superuser's authorized Administrator grants. The trusted identity-owner path, narrowly checked Tutor grant path, family Parent assignment and public pending-lead path each need explicit transaction-bound capabilities. Generic content-manager edits to operational fields remain refused even when the viewer has Strapi admin access; platform superusers retain platform administration, not a silent second operational workflow. Content authoring stays available with its existing guards and LMS flag behavior. Never unregister content types when LMS is off (D-02).

## 11. Personas and UAT fixtures (P21-26, P21-27)

Use `IDAMBOX_SEED_LMS` and the existing development-only identity bridge. Add Administrator One, fixed subject `lms-admin-one`, LMS Administrator with no class membership (Student birthright scope empty); Administrator Two, subject `lms-admin-two`, LMS Administrator plus Tutor and Parent, linked to one class and one learner. Resolve exact fixture-subject namespace consistently with `apps/backend/src/keycloak/development-fixture-subjects.ts`; update realm/development chooser and its digest pins only after approval, never ship a production chooser or default-enabled auth flag. Existing Student/Tutor/Parent/cross-application personas remain.

| Fixture/journey | Required evidence |
|---|---|
| Pending single and two-child family lead | Approve into class or waitlist, family linking and consents once; no-own-email child still refused |
| QA-07 rejected-enrolment state | Development-only fixture runner invokes the real rejection service with a reason, records family contact through the real contact service, and returns sanitized ids; no direct state patches. Repeat is idempotent, refused outside development |
| Trial | Book one dated session from WAITLIST, record ATTENDED/NO_SHOW/CANCELLED and explicit class placement; trial gives no regular work access |
| Placement (carry-in 8.6 and D6) | Create ENTRANCE assignment, send with stub clearly simulated, exercise real issued token, private exam images, expiry/revoke and submitted result; operator checks actual configured delivery separately |
| Term lifecycle | Waitlist to class, withdrawal, same-term transfer and later-term re-enrolment; retained history, no duplicate user/membership, stale/racing action refused |
| Data | A valid CSV of exactly 50 Students (unique emails and file keys), preview and commit through real services; family and class CSVs; invalid row/duplicate/reference/expired-preview cases |
| Release | Published and unreleased sentinel work; inspect roster/gradebook/results in both CSV and XLSX, no draft field or answer key anywhere |
| Authority | Student, Tutor, Parent and anonymous denied all Admin operations; combined-role person gets Admin scope only here; another Admin’s preview refused; LMS/CSRM cross-audience refused; LMS disabled refused |
| Role/family | Tutor grant/revoke, preserve CSRM and Administrator Roles, class assignment/revocation, guardian revoke and stale child URL/API refusal |
| Audit/retirement | Named actor/reason/target for every mutation/import/export/contact; no event on rollback, idempotent retry, historical admin actor; retired direct routes fail while MODULE authoring succeeds |

These are synthetic fixtures, not production ETL (D-07). Portal Admin Home shows pending enrolment and contact work; URL filters and role union follow the existing shell. Required loading, empty, error, denied and populated states, semantic tokens and accessible confirmation forms at 320, 375, 768 and 1440 px, both themes. Keep domain logic in typed services and Strapi, never JSX, page fetch or a new frontend API facade.

## 12. JDL/content-type delta, reversibility and verification

Proposed JDL additions: `LmsEnrolmentLifecycleStatus`, `LmsTrialOutcome`, `LmsPlacementPurpose`, `LmsImportKind`, `LmsImportPreviewStatus`; `LmsImportPreview` and its actor relation; fields/relations on `LmsEnrolment` and `LmsOnlineTestAssignment`; nullable subject and target/reason/correlation fields on `LmsEventLog`. The existing JDL entity names were checked: LmsEnrolment, LmsOnlineTestAssignment and LmsEventLog. Use those names, not competing entities. Role/Function/FunctionAPI schema stays unchanged; add catalogue data only. No new membership entity, notification collection, user password or competing family type. Database indexes only for the named enrolment queue, preview owner/expiry and audit target/time filters, idempotently installed PostgreSQL-only where required by existing convention; integrity is also enforced in transaction guards on SQLite.

**Reversibility:** the Role and its links, lifecycle rows and predecessor history, nullable-subject audit rows and committed previews make this one-way once used: rollback needs a data migration preserving Role links, lifecycle/identity links and all events. Add fields without dropping existing enrolment/guardian/class fields. Backfill old approved rows only where known; ambiguous rows keep current access and go to review. Test a populated pre-Phase-21 database and a fresh database. Disabling LMS refuses routes/jobs/grants and leaves tables registered. Restoring removed Strapi pages is technically reversible, but must restore guarded audited services and an approved operator amendment; do not restore an unaudited parallel path. Contracts already served cannot simply be removed. Before approval all choices here are documentation only and amendable.

Every future plan’s verification must name the standing gate in `docs/migration/lms/PHASES.md`: reached backend tests, authorization-matrix when routes/policies/grants/catalogues/permissions change, CSRM typecheck and reached unit/E2E checks, CSRM Phase 8 performance spec when a measured path changes, approved contract-gap records naming csrm/lms for type/contract changes. Check shared backend divergence against the default integration source and reconcile under `.planning/PROJECT.md` before execution; this discussion does not change checkout or history. Run served-operations and every application's API check on contract changes, regenerate only LMS’s client. Catalogue counts/copies and role-bound branches are explicit regression checks.

Targeted backend unit/integration tests: all new descriptors and grant negatives, app disabled and source principals; learner/guardian identity guards and no-own-email refusal; lifecycle/replay/race/rollback on PostgreSQL and SQLite; transfer and membership cleanup; trial no-access; assignment split both directions and token replay/revoke; profile/consent/Role ownership and inverse relation bypass; 50-Student/family/class imports with validation/staleness/owner/atomicity/expiry; literal-safe CSV/XLSX and released projection; subjectless event invariant, append failure, legacy event compatibility, safe audit pagination and retention. Web unit/E2E: all lifecycle and contact journeys, imports/exports, Admin/combined-role navigation, two campuses, unauthorized deep links, retirement direct routes, accessibility and responsive both themes. No speculative full-suite run at each plan; milestone close is where touched suites run in full as standing rules require. Skipped checks are not passes.

**Discussion validation:** documentation only. Context/log and contract checked for decision coverage, unique operation/FunctionAPI mappings, relative repository paths and five requirement traces. Runtime tests, typechecks and builds are not run for docs-only changes (`SingleAgentPrompt.md`, Validation scope). This statement does not claim the future implementation passes any gate.

## 13. Review amendment: no self-administration (P21-31)

Added at orchestrator review on 2026-12-06, before the record goes to the operator. Without it, an Administrator could grant themselves the Tutor Role and add themselves to a class, which would give them marking and publish rights. That would get round decision 2's "published results only" choice and its rule that only IAM or a platform superuser changes an Administrator's own access.

No portal write may target the authenticated actor's own person. The server refuses each of the following with 409 `SELF_ADMINISTRATION_REFUSED`, writes no event and leaves no state behind:

- `grantTutor` or `revokeTutor` where `personId` is the actor.
- `setClassTutors`, `createClass`/`updateClass`, or a CLASSES import row, whose resulting Tutor set adds the actor. Removing the actor from a class is allowed, because it only reduces their access.
- `linkGuardian` where the actor is the learner or the resolved guardian; `revokeGuardian` or `recordConsent` on a link or learner where the actor is either party.
- `updateLearnerProfile` where the actor is the learner; every enrolment lifecycle, placement or contact action whose enrolment's `provisionedUser` is the actor, or whose stored applicant email matches the actor's primary email.
- `correctSessionRoll` with an entry for the actor (already in section 5).

The rule is enforced in the service layer, inside the same transaction as the eligibility recheck, and does not rely on the web hiding the control. An Administrator who also needs Tutor, Parent or learner standing gets it from IAM, a platform superuser or the existing family enrolment path, as the Administrator Two persona's seeded Roles do. Tests: each listed operation refuses a self-target for Administrator One and for the combined Administrator Two, and the same operation succeeds for another person.

## Operator decision

Operator decision: approved as written — vanbui — 2026-12-06 — sections 1 to 13, including the no-self-administration amendment (P21-31), the one XLSX runtime dependency (`write-excel-file`), the subjectless centre-event retention extension and the IAM confirmation (no IAM type, grant or SCIM change).
