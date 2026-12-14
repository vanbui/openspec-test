# Phase 21 plan check

Date: 2026-12-06. Planning review only: no implementation, application test, install, build, browser journey or commit ran. All 23 plans were reviewed inline under `SingleAgentPrompt.md`, against the five ROADMAP success criteria, the five requirement sentences, `21-CONTEXT.md` P21-01..P21-31, `21-UI-SPEC.md`, existing `21-RESEARCH.md`, the first-half handoff and approved `docs/contract-gaps/lms-phase-21-admin-operations.md` §§1–13. Format follows the Phase 16 and Phase 20 plan checks. No independent review is claimed. Existing research was used; no new research was performed.

**Result: PASS after corrections. No outstanding BLOCKER or WARNING.** This accepts planning coverage, not served behavior or phase completion. Future host checks remain required execution evidence.

## Coverage

| Requirement (full scope) | Implementing plans | Goal proof |
|---|---|---|
| ADM-03: explicit LMS Administrator operates LMS records in the portal outside Strapi admin | 01–16, 19–20, 22–23 | Dedicated Role-bound scope, operational job pages and shipping-plan retirement with direct-route negatives |
| ENR-07: approve/reject with reason, class or waitlist destination, family told | 04, 07, 08 | CLASS/WAITLIST provisioning once; rejection without User; real phone/in-person contact acknowledgement with rejection reason, not a mail stub |
| ENR-08: trials, placement/exam links, waitlist, later-term re-enrolment, transfers, withdrawal | 05–06, 08, 13–16 | Trial no-work, dated session selection, manual placement after submitted test, source-bound cleanup, successor approval without new identity, atomic transfer |
| ADM-04: Students/families/classes CSV preview+commit; roster/gradebook/results CSV+XLSX | 02, 17–22 | Three exact templates; all-row diagnostics; actor/TTL/digest/current-grant/atomic/replay; exactly 50 Students; six real export combinations |
| ADM-05: every administrative action in an audit view | 02–06, 09, 11, 13, 15, 17–18, 21, 23 (history presentation also 10) | Transactional append/replay, trusted actor/target/reason, safe immutable audit and learner history, final action-family reconciliation |
| QA-07 carry-in | 07 | Rejected lead fixture calls real rejection and successful contact services, repeats safely and refuses outside development |

| Success criterion | Backend tasks | Portal and actual-service proof |
|---|---|---|
| SC1: approve into class or reject with reason in web app | 04 tasks 1–3 | 07 tasks 2–3; 08 tasks 2–3; family-contact evidence included |
| SC2: trial, placement exam link, waitlist and withdrawal E2E | 04–06, 13, 15 | 08 task 2, 14 task 3, 16 tasks 2–3; term successors/transfers checked beyond headline criterion |
| SC3: CSV of 50 Students imports with preview | 17 tasks 1–3, 18 tasks 1/3 | 19 task 3; 20 task 3 proves exactly 50 new pending applications and no Users/Roles/membership, including identical-request replay |
| SC4: class gradebook exports to XLSX | 21 tasks 1–3 | 22 task 2 actual production build/action/browser workbook inspection; roster/results and CSV also included |
| SC5: every administrative action appears in audit view | 03 plus every mutation owner | 23 tasks 1–3 reconcile real action families, safe history, no event on rollback and no duplicate on replay |

Every P21-01..P21-31 is referenced and translated into action or an explicit scope ruling. P21-01's gate is already approved; P21-30's discussion-only stop is historical and superseded by the explicit planning instruction. Neither requires asking for the same approval again. D-01..D-30 remain fixed with the approved D-26 reversal and D-18 operational/authoring split. No identity editor, impersonation, production ETL, automatic placement, notification composer or early Tutor authoring is introduced.

## Exact 49-operation ownership

The register below was extracted from contract §3 and compared against each plan's new **Operation ownership** section. There are 49 distinct method/path pairs, 49 distinct operation ids and 49 distinct FunctionAPI suffixes, each with one first-serving owner. The common prefix is `/api/v1/lms/admin`; operation ids are `lms/admin-<name>`, FunctionAPI ids are `functionApi.admin.<suffix>`. Later web, completion and integration plans consume or regression-test the owner; they do not register the operation again. This is planned ownership, not a claim that any Phase 21 route is currently served.

| Method and relative path | Operation name / FunctionAPI suffix | Sole first-serving owner |
|---|---|---|
| GET `/enrolments` | list-enrolments / listEnrolments | 21-01 |
| GET `/enrolments/{enrolmentId}` | get-enrolment / getEnrolment | 21-04 |
| POST `/enrolments/{enrolmentId}/approve` | approve-enrolment / approveEnrolment | 21-04 |
| POST `/enrolments/{enrolmentId}/reject` | reject-enrolment / rejectEnrolment | 21-04 |
| POST `/enrolments/{enrolmentId}/place` | place-enrolment / placeEnrolment | 21-05 |
| POST `/enrolments/{enrolmentId}/trial` | book-trial / bookTrial | 21-05 |
| POST `/enrolments/{enrolmentId}/trial_outcome` | complete-trial / completeTrial | 21-05 |
| POST `/enrolments/{enrolmentId}/withdraw` | withdraw-enrolment / withdrawEnrolment | 21-05 |
| POST `/enrolments/{enrolmentId}/reenrol` | reenrol-enrolment / reenrolEnrolment | 21-06 |
| POST `/enrolments/{enrolmentId}/transfer` | transfer-enrolment / transferEnrolment | 21-06 |
| POST `/enrolments/{enrolmentId}/family_contact` | record-family-contact / recordFamilyContact | 21-04 |
| POST `/enrolments/{enrolmentId}/password_setup` | resend-password-setup / resendPasswordSetup | 21-04 |
| GET `/people` | list-people / listPeople | 21-09 |
| GET `/people/{personId}` | get-person / getPerson | 21-09 |
| PUT `/people/{personId}/learner_profile` | update-learner-profile / updateLearnerProfile | 21-09 |
| GET `/people/{personId}/family` | get-family / getFamily | 21-09 |
| POST `/people/{personId}/guardians` | link-guardian / linkGuardian | 21-09 |
| POST `/guardian_links/{linkId}/revoke` | revoke-guardian / revokeGuardian | 21-09 |
| POST `/people/{personId}/consents` | record-consent / recordConsent | 21-09 |
| POST `/people/{personId}/tutor_role` | grant-tutor / grantTutor | 21-09 |
| POST `/people/{personId}/tutor_role/revoke` | revoke-tutor / revokeTutor | 21-09 |
| GET `/people/{personId}/history` | get-learner-history / getLearnerHistory | 21-03 |
| GET `/classes` | list-classes / listClasses | 21-04 |
| GET `/classes/{classId}` | get-class / getClass | 21-11 |
| POST `/classes` | create-class / createClass | 21-11 |
| PUT `/classes/{classId}` | update-class / updateClass | 21-11 |
| PUT `/classes/{classId}/tutors` | set-class-tutors / setClassTutors | 21-11 |
| GET `/classes/{classId}/roster` | get-roster / getRoster | 21-11 |
| GET `/references` | get-references / getReferences | 21-04 |
| GET `/sessions` | list-sessions / listSessions | 21-05 |
| POST `/classes/{classId}/sessions/generate` | generate-sessions / generateSessions | 21-13 |
| POST `/sessions/{sessionId}/cancel` | cancel-session / cancelSession | 21-13 |
| POST `/sessions/{sessionId}/move` | move-session / moveSession | 21-13 |
| POST `/sessions/{sessionId}/make_up` | book-make-up / bookMakeUp | 21-13 |
| GET `/sessions/{sessionId}/roll` | get-session-roll / getSessionRoll | 21-13 |
| PUT `/sessions/{sessionId}/roll` | correct-session-roll / correctSessionRoll | 21-13 |
| GET `/placement_tests` | list-placement-tests / listPlacementTests | 21-15 |
| GET `/placement_assignments` | list-placement-assignments / listPlacementAssignments | 21-15 |
| POST `/enrolments/{enrolmentId}/placement_assignments` | assign-placement / assignPlacement | 21-15 |
| POST `/placement_assignments/{assignmentId}/exam_link` | send-exam-link / sendExamLink | 21-15 |
| POST `/placement_assignments/{assignmentId}/revoke` | revoke-placement / revokePlacement | 21-15 |
| POST `/enrolments/{enrolmentId}/placement_complete` | complete-placement / completePlacement | 21-15 |
| POST `/imports/preview` | preview-import / previewImport | 21-17 |
| GET `/imports/{previewId}` | get-import-preview / getImportPreview | 21-17 |
| POST `/imports/{previewId}/commit` | commit-import / commitImport | 21-18 |
| POST `/exports/roster` | export-roster / exportRoster | 21-21 |
| POST `/exports/gradebook` | export-gradebook / exportGradebook | 21-21 |
| POST `/exports/results` | export-results / exportResults | 21-21 |
| GET `/audit_events` | list-audit-events / listAuditEvents | 21-03 |

Ownership totals: 01: 1; 03: 2; 04: 7; 05: 5; 06: 2; 09: 9; 11: 5; 13: 6; 15: 6; 17: 2; 18: 1; 21: 3 = **49**. The eight Function families remain enrolments 12, people 10, classes 7, timetable 7, placement 6, import 3, export 3, audit 1. Schema/ledger work in 01 is not falsely counted as serving all 49.

Early read handoffs checked: 04 owns list-classes/get-references before 07/08 consume them; 11 completes the other five class operations. 05 owns list-sessions before 08 trial forms; 13 adds six timetable operations. 03 owns history/audit reads before 10/23 consume them. Dedicated class/timetable read grants are required; missing prerequisites disable dependent controls without broadening authority. All 49 retain app-enabled → exact FunctionAPI → explicit Role-bound admin scope plus service checks. Raw CRUD stays closed.

D6 is a separately flagged non-Admin carry-in: there is currently no token-scoped media route and image-bearing sends are refused. Plan 15 task 2 owns a concrete additive v2 exam-image record/spec/policy/handler/checker delta for `lms/get-exam-file`, using the approved §11 private-image carry-in scope; 16 task 2 owns typed token-only player rendering. It does not count as a 50th Admin operation, add a FunctionAPI, grant file authority to the Admin Role or change the four existing exam envelopes. The record is a future owned artifact, not a claim of an already served or previously documented exact route. The existing bearer file path remains unchanged. This explicitly flags the old D6 contract gap instead of pretending a media endpoint exists.

## Dependencies and waves

| Waves | Plans | Dependencies / reason |
|---|---|---|
| 1–6 | 01–06, one per wave | Contract/scope → additive model → audit/replay → decisions → trial/place/withdraw → successors/transfer |
| 7–8 | 07, 08 | 07 after 04; 08 after 06/07; complete lifecycle job owns approval/password retirement |
| 9–12 | 09–12 | 09 after 03; 10 after 07/09; 11 after 06/09; 12 after 07/11 |
| 13 | 13 | 03/11; shared session rules and explicit Admin recorder capability |
| 14 | 14 | 07/13; timetable portal then generator/session retirement |
| 15 | 15 | 05/03; row-bound token cleanup, placement and private-media carry-in |
| 16 | 16 | 08/15; placement portal then ENTRANCE/MODULE split |
| 17 | 17 | 04/09/11; shared lead/family/class/Tutor validation, private preview |
| 18 | 18 | 17; atomic commit/replay/cleanup |
| 19 | 19 | 07/17; Data/upload/preview presentation |
| 20 | 20 | 18/19; commit/recovery and real exactly-50 proof |
| 21 | 21 | 03/11; released export selection, writer, required audit and typed streaming |
| 22 | 22 | 07/21; export portal and actual production transport/download |
| 23 | 23 | 08/10/12/14/16/20/22; audit, final history retirement and all-operation/retirement parity |

Numbering, waves and second-half dependency lists match every research row exactly. All dependencies exist and point to earlier waves; graph traversal found no cycle. There is one plan per wave, so **zero same-wave `files_modified` intersections**. Shared route/controller, register, writer, inventory, fixture and checker files are edited serially. Existing source paths were checked at the relevant seams; proposed targets and future dependency SUMMARY references are explicitly distinguished from existing files.

## Retirement ownership

| Contract §10 row | Shipping owner | Required order and retained positive controls |
|---|---|---|
| Enrolment approval/password panel, action and routes | 08 task 3 | 08 task 2 actual lifecycle/contact/password job first; stop backend; remove; rebuild; rerun portal/direct refusal; retained authoring |
| Family/guardian/paper-consent operational registration/action/routes | 10 task 3 | Full People/family job first; remove actual server registrations as well as UI; retain legacy history/read hook until 23 |
| Learner history registration/action/routes | 23 task 2 | Portal learner-history **and audit** first; then retire and rehome read hook, preserving hourly opens, Parent/self behavior and retention |
| Timetable generator page/menu/action/routes | 14 task 3 | Actual generation job first; then remove generator/action/index registration; rebuilt portal/direct-route negatives |
| Session editor/roll side panel/actions/routes | 14 task 3 | Actual cancel/move/make-up/correction first; remove panel injection and direct routes; rebuilt portal and Tutor-rule positives |
| ENTRANCE assignments/exam-link operations | 16 task 3 | Actual issue/private-image/submit/manual completion/revoke/withdraw job first; filter MODULE before pagination; every old exact-id ENTRANCE read/write/send/revoke refuses |
| Authoring/import/math fields remain | 08/10/14/16/23 retained controls | Keep online-test.author, online-test.import, offline-exam.import; MODULE-only test-assignment.manage plus module-exam-link.send; all LMS-gated |

All seven table rows have an owner, including the explicit retained row. The six operational retirements have no duplicate owner. The named ten historical actions are authoritative; no invented eleventh action. Class operational bypasses are covered in 11/12; no fictional legacy class action is removed. Data import/export has no matching operational retirement; unrelated authoring imports remain.

## Reached self-administration checks

| §13 rule | Owning tasks and tests |
|---|---|
| grantTutor/revokeTutor targeting actor | 09 task 3: guarded service, both personas, nonself positives, Role preservation and no event/state |
| Resulting class Tutor set adds actor through set/create/update | 11 tasks 2–3: service resulting-set and all nested/inverse paths; closed ClassInput field refusal separately; allow self removal/unchanged prior assignment |
| CLASSES import adds actor | 17 task 2 preview diagnostics; **18 task 2 transaction-time commit refusal**, both personas, nonself success, mixed-file late self row and no partial class/relation/event/status writes |
| Guardian/consent actor as learner or resolved guardian | 09 task 2: link/revoke/consent each tests both party identities, both personas and other-person success |
| Own learner profile | 09 task 1: locked service target, both personas/nonself and no audit state on refusal |
| Own enrolment lifecycle/contact/password | 04 tasks 1–3, 05 tasks 1–3, 06 tasks 1–2: each action tests provisionedUser equality and normalized stored applicant-email equality, both personas/nonself |
| Own placement assign/send/revoke/complete | 15 tasks 1–3: each action resolves stored row under transaction; both personas/user-email matches/nonself; no token/send/state/event effect |
| Own roll entry | **13 task 3**: both personas/nonself; whole-roll self entry fails transactionally, not just hidden controls |

The 409 `SELF_ADMINISTRATION_REFUSED` is checked at the guarded service boundary. A shape-level 400 for an unsupported field and unavailable UI controls are additional checks, not substitutes. Reached web tasks handle refusals without optimistic state.

## Findings and corrections

1. **BLOCKER — new protected pages would fail the existing Student coverage contract mid-plan.** Required property: each page-creation task leaves route/accessibility coverage valid before the next task. Evidence: `apps/lms/src/lib/testing/student-accessibility.test.ts` enumerates every protected page and currently recognizes no Admin-only routes; inventory requires an existing spec with `AxeBuilder` and `inventoryGate()`. The draft page tasks deferred these files/specs to later shipping tasks. **Fixed:** 07/10/12/14/16/19/22/23 page tasks now own exact Admin-only classifications, inventory/tests and covering active real-backend specs/harness changes in the same task, with immediate gate execution. 20's newly enabled commit state gets the same treatment. No blanket route exclusion or weakened Student count.
2. **BLOCKER — first/null roll version was not fixed at schema creation.** Required property: schema, input, client and service use the same Phase 19 roll version. Evidence: Phase 19 Roll.updatedAt is null initially and max recordedAt thereafter; Session.updatedAt is a different version, while generic W is Instant. **Fixed:** 01 task 1 encodes the dedicated incorporated Phase 19 nullable roll case from the start, leaving all other W actions unchanged. 13 task 3 tests first/null, stale despite unchanged session timestamp, two concurrent initial corrections, replay and self entry. 14 consumes the same field. No invented timestamp or general W relaxation.
3. **BLOCKER — D6 lacked executable backend and player ownership.** Required property: real issued placement links can display private images without public file authority. Evidence: `apps/backend/src/lms/exam/token-service.ts` currently refuses media, `lms-exam-token` matches only four fixed operations and the player renders an unavailable message. Referring to an existing exam-media surface was inaccurate. **Fixed:** 15 task 2 flags/documents and owns the closed non-Admin token-only v2 image delta plus policy/route/controller/storage/checker/tests, with send refusal removed only after proof; 16 task 2 owns actual typed token-only image rendering and URL cleanup. Ordinary bearer file grants and the 49 Admin rows remain unchanged.
4. **BLOCKER — final history E2E referred to a different People spec.** Required property: final retirement consumes the actual shipping People/history proof. Evidence: draft 23 named `admin-people.spec.ts`, but 10 creates `admin-people-family.spec.ts`. **Fixed:** all 23 references/files now use the actual same spec and add audit proof before hook retirement.
5. **BLOCKER — reached self checks were not explicit per owning task.** Required property: every reached §13 action has both-persona service refusal and other-person success evidence before that task closes. Evidence: several earlier verifies said only generic self checks or left class create/update checks until the later Tutor task. **Fixed:** 04/05/06/09/11/13/15/18 verifies now name each reached action, actor variants, no-side-effect assertions and positive counterpart; preview/shape checks cannot substitute for guarded commit/action tests.
6. **WARNING — ownership wording could count early reads twice.** Required property: one first-serving owner per operation. Evidence: 11 said update all seven rows after 04 had served two. **Fixed:** 11 explicitly adds only five; every plan now declares its own exact operation table or no new operations; the extracted register has 49 unique owners.
7. **WARNING — copied verification narrowed reached scope.** Required property: every touched transport/token/media surface is verified in its owning plan. Evidence: 21 task 3 changes typed web/shared stream code but its copied verification said backend only; 15 had inherited an inaccurate no-token-change statement. **Fixed:** 21 explicitly runs Vitest/package/consumer checks and retains production browser proof in 22. 15 explicitly includes token/redemption/private-image/policy/checker/shared-contract checks, with player/browser proof and retirement in 16.
8. **INFO — historical first-half text and discussion stop.** 12 now points to the written later plans instead of calling them unplanned; 01 explicitly records P21-30's superseded discussion scope. Historical CONTEXT/GATE/SUMMARY documents remain intact. No new approval or execution was inferred.

All BLOCKER/WARNING entries above are resolved in the plans and were rechecked after edits.

## Reviewed and kept as written

- **Rulings:** reuse installed write-excel-file 4.1.1, no dependency/lockfile delta; UTC typed instant adapter preserves CSRM date-only output. The approved dependency allowance remains unused. No later-release provenance claim is made.
- **Validator:** minItems/minProperties declarations do not implement service cardinality. Empty partial updates/rolls/rows, distinctness and domain limits have explicit negative service tests; empty Tutor set remains allowed.
- **Scope:** new explicit Role requires a tested admin record-scope branch, not catalogue-only admission. Combined-role navigation does not merge Admin/Tutor projections. Raw event/preview/token/enrolment CRUD and inverse/bulk operational paths remain denied.
- **Atomicity:** private persisted replay before version checking, current grant/owner/self rechecks, stable parent locking, actual parallel requests on both engines, no success after append failure, safe unknown sends and transfer/withdraw row-bound cleanup.
- **Task size:** 68 ordered tasks, two in 06 and three in every other plan; exact research decomposition preserved. Manifests range 13–44 paths and exceed a generic small-plan file heuristic because they include existing guard seams, test harnesses, route inventories and mandatory regression files. No numerical context estimate is claimed. These are bounded named service/page slices with per-task stop/resume evidence, not a license to skip tests or fold all backend/UI work into one task. If a task cannot finish within one run, save its current evidence and resume that task before the next; do not silently alter scope or numbering.
- **Host split:** every plan names PHASES.md, CSRM typecheck/reached tests, matrix on route/policy/grant/catalogue/permission changes, measured-path Phase 8 performance, approved contract record, all-app API checks and host-reviewed declarations. pnpm frozen install when needed, real Strapi HTTP, Playwright, PostgreSQL and production build/download work are explicitly host-only. Socket-binding attempts and skips are missing evidence, never passes.
- **Exports:** multi-chunk transport tests are distinct from workbook buffering and browser Blob buffering. 22 owns actual production serialization/proxy/download/cancellation proof; any bounded byte-action fallback must be labelled and retested, never reported as a stream pass.
- **Retirement:** actual real-backend portal pass → stop all backend boots/runs → edit → rebuild → rerun portal/direct refusal/retained-authoring positives. Private runtime contexts come from the server's same compiled instance. Never edit backend src during a boot/run.
- **Prior evidence:** earlier PostgreSQL, real-Strapi, served-operation and UI gaps must be reproduced/attributed when reached; they are not converted into new passes. Actual configured delivery remains distinct from deterministic simulated transport and successful recorded phone/in-person family contact.
- **Source/decision audit:** existing migration inventory/model map/research dispositions are used read-only; no source static credential, web proxy, old identity scheme or historical migration is ported. Current JDL terminology, Strapi production boundary, strict TypeScript, typed services and semantic responsive UI remain mandatory. No runtime dependency, IAM type/grant or SCIM change is planned.

## Documentation validation and result

Standard-library YAML parsing and structural/semantic assertions passed for all 23 frontmatters, 68 complete task blocks, exact manifest/task file-set equality, artifact ownership, context input existence (future execution SUMMARY references excluded), requirement/decision coverage, research dependency lists, acyclicity and same-wave file conflicts. All referenced backend test basenames either exist or are explicitly owned proposed targets. Contract-row extraction and sole-owner comparison passed 49/49; no wildcard or pending row was credited as served. Diff whitespace, relative-path and attribution checks are part of the final docs validation.

This plan check passes after corrections. It does not mark any requirement implemented or accept a standing gate, host test, retirement or Phase 21 completion. Execution begins with 21-01 and its reached checks. Next: `/gsd-execute-phase 21 --ws lms`.
