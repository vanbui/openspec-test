---
phase: 21-admin-web-portal-and-enrolment-lifecycle
workstream: lms
plan: "23"
task: 3
status: human_needed
updated: 2026-12-12
audit_acknowledged:
  milestone: v2.0
  at: 2026-12-13
  status: human_needed
---

# Phase 21 evidence reconciliation

**Task 3, plan 21-23 and Phase 21 remain open.** This is an evidence audit at `89336dacb` plus the uncommitted Task 3 changes. A historical host result means an actual run recorded in its shipping SUMMARY; it is not a new run or a claim that all requirement sentences are fulfilled. Plans, test source, protocol stand-ins and compilation alone do not verify workflows. [Validation](21-VALIDATION.md) records local results and the literal 49-row reconciliation. [21-23 SUMMARY](21-23-SUMMARY.md) contains exact final host commands and the resume point.

## Evidence index: actual recorded jobs

All SUMMARY links are relative to this directory. Each row names actual recorded commands/results and a revision containing the implementation or accepted evidence. The commands below resolve backend `B(name)` to `pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/<name>.integration.test.js`; source and test compiles precede runtime boot. Browser `W(spec)` means `env -u LMS_E2E_JOURNEY_FIXTURE LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 IDAMBOX_LMS_THEME=<theme> pnpm --dir apps/lms exec playwright test e2e/<spec>.spec.ts --project=desktop --project=mobile`. Each referenced SUMMARY records the actual selection/options and environment, including exceptions to these abbreviations. Both themes means edbright and bproton. These abbreviations identify historical executions, not commands run in this continuation.

| Evidence | Commit / SUMMARY | Recorded command and result |
|---|---|---|
| E01 | `dfd3d9eaa`, [21-01](21-01-SUMMARY.md), Task 3 host verification | B(lms-admin-enrolments) 4/4; B(lms-authorization-matrix) 912/912; B(authorization-matrix) 263/263; B(contract-catalogue) 55/55; B(served-operations) 15/15; CSRM `e2e/performance.spec.ts` 25/25 and app-shell/navigation 45/45 |
| E02 | `6b9bac334`, [21-02](21-02-SUMMARY.md), host verification | B(lms-admin-upgrade) SQLite 2 + 1 PG skip, disposable gate 3/3; model 6/6, seeds 35/35, invariants 29/29, boot 28/28 on required gate; legacy ambiguity/backfill and preserved access |
| E03 | `84bd03e48`, [21-03](21-03-SUMMARY.md), host verification | B(lms-admin-audit) SQLite 13 + 1 skip, gate 19/19; replay 11/11 and record-scope 32/32 gate; LMS matrix 958/958; two audit/history rows moved to served |
| E04 | `c172f5a84`, [21-04](21-04-SUMMARY.md), host verification | B(lms-admin-lifecycle) gate 16/16; contact 35/35; classes 1/1; LMS matrix 1119/1119; seven mounted rows including list-classes/get-references; no live delivery |
| E05 | `97fb20bb8`, [21-05](21-05-SUMMARY.md), host verification | B(lms-admin-trial) SQLite 10 + 1 skip, gate 20/20; withdrawal 20/20, lifecycle 18/18 and record-scope 34/34 gate; five mounted operations include list-sessions; CSRM performance 25/25 |
| E06 | `21d2f3c35`, [21-06](21-06-SUMMARY.md), Validation | B(lms-admin-successors) SQLite 13/13; gate selection 200/200 with successors 13 per dialect; same-term atomic transfer, later-term pending successor and explicit approval; 1894 pass/11 PG skips in SQLite regression selection |
| E07 | `f2a2ef0e4`, [21-07](21-07-SUMMARY.md), Task 3 host verification | W(admin-enrolment-decisions) 4 per theme after locator fix/rerun; both Administrators, CLASS/WAITLIST/reject/recorded PHONE, own-email, second campus, lost-response/stale recovery; fixtures/contact backend 26 pass + 1 PG skip; simulated conversation only |
| E08 | `149982258`, `a66586308`, [21-08](21-08-SUMMARY.md), Tasks 2/3 host verification | W(admin-enrolment-lifecycle) + W(admin-enrolment-decisions) 8/8 each theme before and after retirement rebuild; authoring routes 11/11, extensions 3/3; contact gate 35/35; CSRM performance 25/25 |
| E09 | `14a1b1684`, `413fb5d45`, `2ac311e4b`, [21-09](21-09-SUMMARY.md), task host appendices | People/family/Tutor services and raw/bulk/inverse guards; actual self/other-party and identity-owner controls; Task 1 people/family/Tutor PostgreSQL selection 82/82, Tutor-role gate 24/24, family 43/43, people 15/15 after the guard correction; LMS matrix 1471/1471 and CSRM performance 25/25 in the same record |
| E10 | `cc9f25fab`, `129ed2f10`, [21-10](21-10-SUMMARY.md), Tasks 2/3 host verification | W(admin-people-family) 8/8 each theme before and after retirement; B(lms-family-admin) 6/6 with five direct retired-route negatives; B(lms-authoring-routes) 11/11; historical history remained 200 at that revision |
| E11 | `c2ab2d7ef`, [21-11](21-11-SUMMARY.md), Task 3 host evidence | B(lms-admin-classes) gate 44/44, Tutor-role 25, family-model 33; LMS matrix 1586, CSRM 289; classes detail/create/update/Tutors/roster served without duplicate early reads |
| E12 | `57917d44a`, [21-12](21-12-SUMMARY.md), Task 3 host evidence | W(admin-classes) 4/4 each theme; B(lms-admin-classes) 26 SQLite /44 gate; extensions 6/6; raw/inverse frozen-reference defect fixed; class domain 48 gate; CSRM matrix 289 and LMS 1586 |
| E13 | `91237bcd4`, [21-13](21-13-SUMMARY.md), Task 3 host evidence | B(lms-admin-roll) 12 SQLite /20 gate; timetable model 63 gate, concurrency 18 gate, withdrawal 20 gate; LMS matrix 1725; dedicated roll version and after-window correction |
| E14 | `2a5419675`, `90ae3e04f`, [21-14](21-14-SUMMARY.md), Task 3 host verification | W(admin-timetable) 12/12 each theme before and after retirement; B(lms-timetable-admin) 4/4 retired routes with stored permissions and unchanged state; extensions 6/6; admin build pass |
| E15 | `d81131ad9`, [21-15](21-15-SUMMARY.md), Task 3 host verification | B(lms-admin-placement) 34 SQLite/68 gate, withdrawal 30 gate, record-scope 36 gate; matrices 1865 LMS/289 CSRM; six placement rows served; private media separately approved |
| E16 | `b3ddead3b`, `5f15aa2e9`, [21-16](21-16-SUMMARY.md), Tasks 2/3 host verification | W(admin-placement)+W(exam-link)+W(private-media) 12/12 each theme before and after retirement; MODULE assignments 13/13, authoring 11/11, extensions 7/7; redemption 20 gate, placement 70 gate |
| E17 | `b23ca596c`, `02835439c`, [21-17](21-17-SUMMARY.md), Task 3 host verification | B(lms-admin-import-preview) 11 SQLite/22 gate, record-scope 38 gate; LMS matrix 1912/1912; two preview rows served; quoted-newline clarification recorded before implementation |
| E18 | `a1629a45e`, `6c3901ef0`, `6d917eff5`, [21-18](21-18-SUMMARY.md), Task 3 host evidence | B(lms-admin-import-commit) 28/28 gate; class imports 18/18, cleanup 8/8, preview 22/22; matrix 1935; concurrent commit/cleanup, rollback and purge/restart replay; zero gate skips |
| E19 | `b9b8e8716`, [21-19](21-19-SUMMARY.md), Task 3 host verification | W(admin-import-preview) 8/8 each theme; backend preview 24/24 required gate, three kinds, all-row validation, TTL/foreign/grant and unchanged domain counts |
| E20 | `be88a8ebb`, [21-20](21-20-SUMMARY.md), Task 3 host verification | W(admin-import-commit)+W(admin-import-preview) 12/12 each theme; exactly 50 Students on desktop per Administrator; family/class exact effects; backend commit 30/30, classes 20/20, cleanup 10/10 required gate |
| E21 | `5436e737f`, `8726b55da`, `41d6a3f6f`, [21-21](21-21-SUMMARY.md), Tasks 2/3 host review | B(lms-admin-exports) 15 SQLite/30 gate; LMS matrix 2005/2005 both engines after token fix; CSRM exports 61/61; shared-client 38/38; CSRM library 3703/3703; all 49 rows served |
| E22 | `6276161cd`, `799f9b9be`, [21-22](21-22-SUMMARY.md), Tasks 2/3 host verification | W(admin-export-production)+W(admin-exports) 12/12 each theme, production build/start, all six files and 10000/10001 boundaries; later exports+preview 12/12 each theme; bounded byte transport accepted, stream error path disproved |
| E23 | `fc2a00299`, `89336dacb`, [21-23](21-23-SUMMARY.md), Task 2 pre/post-retirement host verification | Audit+family portal 16/16 each theme before and after retirement; final SQLite selection 2477 pass, 3 PG skips; audit+matrix gate 2025/2025, family+people gate 58/58; no remaining gate skips in these selections |

## Five roadmap success criteria

| Criterion (ROADMAP.md Phase 21) | Actual evidence / disposition |
|---|---|
| 1. Approve into a class or reject with reason in the web app | E07/E08: real CLASS approval and rejection, both themes/personas; E04 transactional backend and E23 trusted audit. Historical host evidence recorded. |
| 2. Trial, placement exam link, waitlist place and withdrawal end to end | E05 trial/no normal work access; E08 real lifecycle; E15/E16 issue/redeem/complete and explicit class decision. Configured delivery remains missing UAT; simulation is labelled. |
| 3. CSV of 50 Students imports with preview | E20 exactly 50 per desktop Administrator, pending/unprovisioned with exact domain/event counts and replay; E19 every preview row/error. Historical host evidence recorded. |
| 4. Gradebook exports to XLSX | E21 real generated bytes/release projection and E22 inspected production browser download/workbook for gradebook XLSX. Deployment proxy and disk-save guarantee remain unmeasured. |
| 5. Every admin action appears in audit view | E23 actual services produce each action family and compare trusted event references/actor/target/reason to audit/history, replay once and rollback none; audit reads nonrecursive. No configured-delivery success is inferred. Final Task 3 host rerun pending. |

## Requirement sentences, including their additional clauses

| Requirement sentence / clause | Trace and honest acceptance limit |
|---|---|
| ADM-03: An LMS administrator role manages LMS records outside Strapi admin (carried from v1.0). | E01/E03/E04/E05/E09/E11/E13/E15/E17/E18/E21 exact grants and guarded services; E07/E08/E10/E12/E14/E16/E19/E20/E22/E23 actual portal jobs. All six operational retirements have ordered host evidence below; authoring remains separate. Final live parity pending. |
| ENR-07: An administrator approves or rejects an enrolment with a reason | E04/E07/E08, E23 historical audit; CLASS, WAITLIST and rejection reason tested. |
| ENR-07: approval places the learner in a class or on a waitlist | E04/E05/E07/E08, provision through trusted boundary, waitlist without membership, explicit place and uniform refusal. |
| ENR-07: and the family is told | E07 real-backend PHONE acknowledgement clears a task and writes the actual event; E04 contact gate 35/35 proves recipient/version/time/backlog/send-reference rules; E23 compares contact events in history/audit. This is software-recording evidence. **No actual family conversation or real inbox/configured delivery evidence is recorded** (E04/E08/E16); this sentence is not fully verified as real-world UAT. |
| ENR-08: lifecycle covers trial lessons | E05 gate trial 20/20; E08 real trial booking/outcome, return to waitlist, no class membership/homework/content/attendance access; E23 action audit. |
| ENR-08: placement tests (entrance tests and exam links) | E15/E16 actual capability issuance/redemption, private images, submit/manual completion, expiry/revoke/withdraw and MODULE separation; delivery is simulated, configured-provider UAT pending. |
| ENR-08: waitlists | E04/E05/E07/E08 campus/term/subject scope, no automatic membership or promotion, explicit placement. |
| ENR-08: term re-enrolment | E06 same verified learner, later-term PENDING successor/predecessor, explicit approval, duplicate and concurrency refusal; E08 real portal successor journey. |
| ENR-08: transfers | E06 atomic same-term source TRANSFERRED and ENROLLED successor with history/locks; E08 real portal; E15 placement cleanup; E23 linked events. |
| ENR-08: withdrawals | E05/E08 preserved work/history with conditional membership removal; E15 outstanding capability cleanup; E23 events. |
| ADM-04: imports Students, families and classes from CSV with preview | E17/E18 parser/atomicity/owner/TTL/races; E19 real previews for STUDENTS, FAMILIES, CLASSES with no domain writes; E20 commits all three, exactly 50 Students and family/class exact effects. No identity, Role or membership migration is inferred. |
| ADM-04: exports rosters as CSV or XLSX | E21 real backend fixed columns/released-safe bytes; E22 production roster CSV and roster XLSX inspected/downloaded in both themes; empty second-campus file and no-grant refusal. |
| ADM-04: exports gradebooks as CSV or XLSX | E21 and E22 gradebook CSV and gradebook XLSX, released/unreleased sentinels, headers and row limits. |
| ADM-04: exports results as CSV or XLSX | E21 and E22 results CSV and results XLSX, zero/one/many, published boundary and long values. All six outputs have actual host evidence; proxy/memory/concurrency/disk-save limits are separate. |
| ADM-05: Administrative actions appear in an audit view. | E03 safe immutable DTOs; E23 actual portal action-family comparison, trusted actor/time/target/reason, subjectless/historical/correlated events, safe changes, no recursion, replay once and rollback none. Current final rerun remains pending. |

## Retirement evidence: five register entries, six operational actions

The authoritative §10 enumerates ten historical actions despite the older eleven-action wording. Six operational actions retire; three author/import actions and MODULE manage remain. MODULE send is residual functionality under retained authoring/manage authority, not a resurrected operational send grant. Static complete checks reject restored registrations, source/startup/advertisement tokens and routes. Stored historical permission/event records are preserved.

| Shipping plan / retired action | Before actual portal evidence | Rebuild / after actual evidence / revision |
|---|---|---|
| 21-08 `admin::lms.enrolment.approve` (approval/password routes/panel) | E08 Task 2 decisions+lifecycle 8/8 each theme at `149982258` | Task 3 rebuild/admin build and same portal 8/8 each; legacy endpoints, extensions, retained authoring 11/11; `a66586308`; [SUMMARY](21-08-SUMMARY.md) |
| 21-10 `admin::lms.families.manage` (five routes) | E10 Task 2 family/history 8/8 each theme at `cc9f25fab` | Task 3 rebuilt family 8/8 each theme, direct five-route negatives with real stored permissions, no changes, authoring positive; `129ed2f10`; [SUMMARY](21-10-SUMMARY.md) |
| 21-14 `admin::lms.sessions.generate` | E14 12/12 each theme at `2a5419675` on 2026-12-09 | Task 3 rebuild/admin build, 12/12 each theme, four-route refusal on/off with live positive mount and unchanged data; `90ae3e04f`; [SUMMARY](21-14-SUMMARY.md) |
| 21-14 `admin::lms.sessions.change` | Same E14 pre-retirement proof includes cancel/move/make-up/roll correction | Same rebuilt E14 portal and direct negatives, extensions 6/6 retained; [SUMMARY](21-14-SUMMARY.md) |
| 21-16 `admin::lms.exam-link.send` and operational ENTRANCE half of retained manage | E16 Task 2 placement/exam/media 12/12 each theme at `b3ddead3b` | Task 3 rebuild/admin build, 12/12 each theme; four retired routes refused, MODULE assignment 13/13 and authoring 11/11; `5f15aa2e9`; [SUMMARY](21-16-SUMMARY.md) |
| 21-23 `admin::lms.learner-history.read` | E23 pre-retirement audit+family 16/16 each theme at `fc2a00299`, audit gate 19/19 | Post-retirement audit+family 16/16 each theme; 2477 SQLite pass, required gates 2025/2025 and 58/58, single hook, parent/self/dedupe/retention, exact old path refused; `89336dacb`; [SUMMARY](21-23-SUMMARY.md) |

Retained actions: `admin::lms.online-test.author`, `admin::lms.online-test.import`, `admin::lms.offline-exam.import`, plus `admin::lms.test-assignment.manage` restricted to MODULE. E08/E10/E16/E20 contain rebuilt HTTP author/import/math positives, old operational grant refusal and LMS-disabled controls. E16 covers residual MODULE send and raw/bulk/inverse ENTRANCE refusals. Both math custom fields retain payload round-trip evidence in the authoring route tests. E08 explicitly says a hand-driven editor/math browser smoke was not run; compilation and HTTP payload proof do not establish that visual smoke. No type is unregistered or historical grant deleted.

## Every Phase 21 decision

P21 identifiers refer to `21-CONTEXT.md`; approval of operations record §§1–13 supersedes the earlier pending/documentation-only stop text. Evidence references below resolve to actual commands/results/commits/SUMMARY in the index. No decision is accepted solely because it appears in a plan.

| Decision | Evidence and remaining qualification |
|---|---|
| P21-01 | Contract gate: E01 approved record and additive catalogue/operation enforcement; no new approval implied by current run. |
| P21-02 | Scope and QA-07: E07 rejected fixture through actual services, E08 lifecycle, E19/E20 imports, E22 exports, E23 audit. Real-world contact UAT still missing. |
| P21-03 | Explicit Administrator, eight Functions plus self reads, union navigation: E01 matrices, E07/E10 both-persona portal, current closed-delta checks. |
| P21-04 | Role-bound branch/whole-centre and fail closed: E01/E03/E04/E09 matrices and E07/E10 second-campus/direct refusals; current descriptor mutations. |
| P21-05 | Identity ownership and Tutor-only grants: E09 actual raw/inverse guard correction and identity-owner positives, E11 revoke/assignment, E23 retained controls. |
| P21-06 | Dedicated exact operations and preserved prior grants/projections: E01–E06/E09/E11/E13/E15/E17/E18/E21; current 49-row and canonical-history checks. |
| P21-07 | Decision/lifecycle/predecessor separate: E02 backfill, E04/E05 lifecycle, E06 successors and E08 portal. |
| P21-08 | Approval and own-email refusal without email-only identity takeover: E04 gate services, E07/E08 actual portal/refusals. |
| P21-09 | Reasoned PENDING rejection without provisioned identity: E04/E07 QA-07 and E23 subjectless audit. |
| P21-10 | Supervised trial/no normal work access: E05 trial gate 20/20 and E08 real lifecycle journey. |
| P21-11 | ENTRANCE placement returns to waitlist, manual decision: E15/E16 actual issue/redeem/submit/completion; real delivery UAT pending. |
| P21-12 | Waitlist provisions without membership: E04/E05 service/record-scope and E07/E08 portal; deterministic order is backend evidence, no automatic promotion. |
| P21-13 | Withdrawal revokes row capabilities, preserves work: E05/E15 gate and E08 portal; E23 audit. |
| P21-14 | Term successor and atomic same-term transfer: E06 both-dialect concurrency and E08 portal; E23 paired events. |
| P21-15 | Contact task/acknowledgement distinct from decision: E04 contacts 35/35, E07/E08 recorded PHONE and E23 events; actual conversation/inbox remains missing. |
| P21-16 | Profile/family/consent/Tutor/history with identity-owner limits: E09/E10/E23 both personas, direct refusals, stored history and owner positives. |
| P21-17 | Classes/Tutors/rosters/timetable/roll: E11/E12 frozen-reference host fix and E13/E14 roll/generation/portal; existing session-link length gap below. |
| P21-18 | ENTRANCE/MODULE split including send: E15/E16 reciprocal service/HTTP negatives, MODULE positives, production admin build and both-theme portal. |
| P21-19 | Three CSV templates/500-row bound/50 Students: E17 parser, E19 full-file previews, E20 exact effects and exactly-50 portal proof. |
| P21-20 | Actor-bound private preview/atomic commit/revalidation/replay: E17/E18 required-gate races/rollback/cleanup and E19/E20 real browser recovery. |
| P21-21 | All six CSV/XLSX released-only POST exports: E21 backend files/sentinels and E22 real production browser inspection. Proxy/disk-save bounds unmeasured. |
| P21-22 | Installed spreadsheet writer reused at 4.1.1: E21 real file/readback and E22 workbook inspection. Approved extra dependency allowance unused; no dependency change. |
| P21-23 | Existing append-only event store, trusted subjectless centre events: E02/E03 gate, E23 real subjectless/archived/historical portal evidence. |
| P21-24 | Filterable safe audit/history, bounded opens, nonrecursive audit: E03 and E23 before/after host proof, single moved hook and retention. |
| P21-25 | Portal proof before shipping retirement and guarded model writes: six-row retirement table above, E09/E12 bypass defects fixed on host; final rerun pending. |
| P21-26 | Both personas/campuses/lifecycle/QA-07/50 fixtures exercised: E07/E08/E10/E12/E14/E16/E19/E20/E22/E23 real portal; seed presence alone is not acceptance. |
| P21-27 | Capability navigation/URL filters/centre time/tokens/accessibility: E07–E16/E19/E20/E22/E23 real portal gates at four widths/both themes. Current inventory 13/13. |
| P21-28 | Standing gate: each E01–E23 SUMMARY records reached selection/attribution; shared-path performance E01/E05/E08/E09 25/25; final host selection pending. No full-suite claim. |
| P21-29 | Legacy fields/relations retained and unambiguous backfill: E02 required gate upgrade 3/3 and invariants, E06 successors, E23 retained history. No schema edit in current run. |
| P21-30 | Historical documentation-only stop superseded by approved record and explicit implementation instructions; no runtime acceptance derived from that decision. This run remains uncommitted and limited to Task 3. |
| P21-31 | No self-administration: operation-by-operation evidence below, both personas and other-person positive controls; current metadata alone does not prove service refusals. |

## Section 13 self-operation reconciliation

Each entry traces the actual runtime suite containing both-persona service-transaction refusals, unchanged state/events and other-person positives to a recorded host execution. Source assertions were inspected only to identify precisely which operation the recorded suite covers. The runtime result comes from the cited SUMMARY, never from source inspection alone. Lifecycle tests cover both provisionedUser and normalized stored-email equality. Family tests cover learner and guardian parties. No new self-operation grant is added.

| Operation | Runtime evidence / revision / SUMMARY |
|---|---|
| `grantTutor` | E09/E11 Tutor-role; gate 25 passed; `2ac311e4b`, `c2ab2d7ef` |
| `revokeTutor` | E09/E11 same suite; class detaches and preserved other Roles |
| `setClassTutors` | E11 classes gate 44 passed, self add refused; retaining/removing existing self allowed |
| `createClass` | E11 classes both-persona resulting Tutor set, gate 44; E12 class portal/bypass |
| `updateClass` | E11/E12 same classes gate and scalar/other Tutor positive |
| `CLASSES import row` | E18 class-import gate 18/18, E20 20/20; `6c3901ef0`, `be88a8ebb`; late-row self refusal no partial records |
| `linkGuardian` | E09 family learner and resolved-guardian parties; E10 real portal; E23 family required gate |
| `revokeGuardian` | E09 family either party with no state/event delta; E10 stale guardian access refused; E23 gate |
| `recordConsent` | E09 family either party; E10 portal and E23 gate |
| `updateLearnerProfile` | E09 people both-persona/other-person; E23 family+people required gate 58/58 |
| `approveEnrolment` | E04 lifecycle/contact gate; E06 successor self approval; `c172f5a84`, `21d2f3c35` |
| `rejectEnrolment` | E04 contacts gate 35/35 both identity equalities; `c172f5a84` |
| `placeEnrolment` | E05 lifecycle gate 18/18; `97fb20bb8` |
| `bookTrial` | E05 trial gate 20/20, no effects for both identity equalities |
| `completeTrial` | E05 same trial gate and other-person successful outcomes |
| `withdrawEnrolment` | E05 withdrawal gate 20/20; E15 30/30 with capability cleanup |
| `reenrolEnrolment` | E06 successors 13 per dialect, both identities/personas; `21d2f3c35` |
| `transferEnrolment` | E06 same successors suite, atomic other-person positive |
| `recordFamilyContact` | E04 contacts 35/35; E08 gate 35/35; `c172f5a84` |
| `resendPasswordSetup` | E04 contacts same both-persona user/email self refusals and safe replay/send positive |
| `assignPlacement` | E15 placement both equality cases; gate 68/68; `b18a476e4` and `d81131ad9` |
| `sendExamLink` | E15 placement send both identity equalities/personas and other-person positive; `fa9e1c7f0` |
| `revokePlacement` | E15 decision self cases; gate 68/68; `d81131ad9` |
| `completePlacement` | E15 same both-persona decision cases; E16 gate 70/70 |
| `correctSessionRoll` | E13 roll SQLite 12 /gate 20, both actual personas, no effects and other member corrected; `91237bcd4` |

Read-only placement lists are not self writes. Removing the actor from class Tutors only reduces access and is an approved positive control. Exports and preview reads do not gain a new identity-write rule under §13.

## Standing gate and unresolved evidence

Final Task 3 integration, served inventory, both matrices, catalogue/seeds/extensions, browser and disposable PostgreSQL execution are **host-pending**, with exact commands in 21-23 SUMMARY. The source reconciliation found one defect (list-sessions owner metadata); it was corrected without changing runtime behavior. No datamodel/schema, identity-provider flag, committed configuration, dependency, catalogue, served inventory or historical event was changed. Production backend and shared-consumer request/performance paths remain unchanged by the current diff; no new CSRM performance probe is reached. E01/E05/E08/E09 record actual 25/25 checks when shared paths changed. E17 and E16 later host reviews explicitly explain their narrow middleware/guard scope and do not claim a new performance run.

Known limitations and attribution:

- **Configuration-settings bootstrap unit failure:** reproduced locally with `node --test .tmp/tests-dist/tests/*run-boot.unit.test.js` from `apps/backend` after test compilation. 1 pass and 2 failures; the failures match E05/E08: configuration-store loading calls `db.query` on a boot double without that method, outside LMS behavior. Kept as pre-existing shared-consumer test debt; not fixed or counted as a pass.
- **PostgreSQL practice materialisation race:** E03 first concurrency run 12/14 (duplicate materialised question-set items), rerun 14/14; practice path outside the changed audit modules. Not reproduced locally because database/runtime tests remain host-pending.
- **Concurrency-file authentication hang:** E12 first gate run hung after a refused reference write; six isolated SQLite repetitions and full gate 16/16 then passed. Attribution is recorded as unexplained intermittent behavior, not an established root cause. Watch on host; no fresh reproduction claimed.
- **Seed environment:** E01/E08 served-inventory test 7 fails when a local environment seeds LMS; accepted runs use `IDAMBOX_SEED_LMS=false`. This is environmental, not a reason to omit the live test.
- **Write-inventory timing:** E09 records 42/43 in `iam-write-discipline.unit`: the forbidden-write inventory was empty, but the 60-second timing assertion took 88 seconds under host load. The same assertion failed against the pre-change committed source copy at 81,356 ms. This is attributed timing debt, with no authorization violation established. Current isolated diagnostic reproduced the timing failure at 113,614 ms with the forbidden-write equality assertion passing; exact command/result is in the execution SUMMARY.
- **Historical composition/seed failures:** E01 initially recorded catalogue additive-contract failure and inventory pending-reason failures; its Task 3 host verification subsequently passed catalogue 55/55 and inventory 15/15 after exact composition/inventory corrections. The effective-grants birthright-conflict fixture failure shares the local seed cause; its accepted host rerun is 1/1. These initial failures are not left silently pending or called passes.
- **Expired matrix tokens:** E21 reproduced late Administrator refusals on a pre-export revision and corrected the 300-second fixture lifetime in `8726b55da`; both-engine matrix 2005/2005 afterward, E23 gate 2025/2025 later. Historical failure is closed by those actual reruns, not by this record.
- **Session online-link contract/model gap:** E13 documents contract 2048 versus existing model 500 characters; current model still has 500. This is an unresolved pre-existing field-bound mismatch. No schema change or complete business-boundary acceptance is inferred from the static contract pass.
- **Communication:** recorded PHONE/in-person acknowledgement functionality has real-backend evidence, but no actual conversation, real inbox or configured-provider UAT is recorded. Do not mark ENR-07's real-world communication clause fully verified. Placement simulated-send proof cannot replace configured delivery.
- **Export production:** E22 disproved streamed action failure propagation, then accepted bounded byte action in both themes. It observed no file on interruption/abandonment, immediate identical retry and once-only audit. Browser abandonment cannot cancel upstream server work. Deployment-proxy delivery, application-server memory/concurrency and successful disk-save guarantees remain unmeasured. The accepted production probe is historical evidence and is not rerun by this continuation.
- **Manual authoring smoke:** E08 has HTTP MODULE/import/math positives and admin build, but expressly lacks the hand-driven editor/math smoke. Do not promote it to visual acceptance.
- Historical Phase 20 and full milestone-suite debt remains owned by its existing records. This continuation neither reruns nor closes it. No milestone close or next phase is started.

Next action: obtain final Task 3 host results using the SUMMARY commands, resolve/attribute failures and append actual results for review. Do not mark Task 3, plan 21-23, requirements or Phase 21 complete from this record.

## Final host results (2026-12-12)

The host-pending checks above ran after this reconciliation, recorded in the 21-23 SUMMARY ("Task 2 post-retirement host verification" and "Task 3 host verification"): complete checker verified with 49 served and none pending; checker tests 207/207; on SQLite the matrices, served-operations, endpoints-contract, catalogue, seeds, extensions, authoring, assignments, audit, family and people files passed with only PostgreSQL-only skips; on the disposable PostgreSQL gate audit plus LMS matrix 2025/2025, family plus people 58/58 and domain seeds 35/35, none skipped; `admin-audit` plus `admin-people-family` 16/16 in edbright and in bproton. No failure was found, so none of the historical failures above recurred in these selections.

**Status: human_needed.** All automated Phase 21 evidence is in. Three operator UAT items remain, and nothing here marks them verified: configured delivery to a real inbox, an actual family conversation (ENR-07 communication clause), and the hand-driven authoring editor and math smoke. The session online-link 2048/500 mismatch stays an open, pre-existing contract gap.
