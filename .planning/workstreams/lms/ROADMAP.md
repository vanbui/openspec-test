# Roadmap: IdamBox LMS

## Milestones

- ✅ **v1.0 LMS Migration**: Phases 1–9 (shipped 2026-11-19, override closeout). Detail, including the standing gate (D-21): [milestones/v1.0-ROADMAP.md](milestones/v1.0-ROADMAP.md). Requirements: [milestones/v1.0-REQUIREMENTS.md](milestones/v1.0-REQUIREMENTS.md). Audit: [milestones/v1.0-MILESTONE-AUDIT.md](milestones/v1.0-MILESTONE-AUDIT.md)
- ✅ **v1.1 LMS UI Consistency and Usability**: Phases 10–14 (shipped 2026-11-26, verified closeout). Detail, including the standing rules for UI work: [milestones/v1.1-ROADMAP.md](milestones/v1.1-ROADMAP.md). Requirements: [milestones/v1.1-REQUIREMENTS.md](milestones/v1.1-REQUIREMENTS.md). Audit: [milestones/v1.1-MILESTONE-AUDIT.md](milestones/v1.1-MILESTONE-AUDIT.md)
- ✅ **v2.0 LMS Tutoring Portal**: Phases 15–21 (shipped 2026-12-13, override closeout). Detail: [milestones/v2.0-ROADMAP.md](milestones/v2.0-ROADMAP.md). Requirements: [milestones/v2.0-REQUIREMENTS.md](milestones/v2.0-REQUIREMENTS.md). Audit: [milestones/v2.0-MILESTONE-AUDIT.md](milestones/v2.0-MILESTONE-AUDIT.md)
- 📋 **v3.0 LMS v3.0**: Phases 22–25 (created 2026-12-06 from v2.0's Phases 21, 22, 24 and 25; to be scoped next)

## Phases

<details>
<summary>✅ v1.0 LMS Migration (Phases 1–9), shipped 2026-11-19</summary>

- [x] Phase 1: Platform authorization and the go/no-go gate (21/21 plans), completed 2026-10-22
- [x] Phase 2: Shared platform packages and the job runner (18/18 plans), completed 2026-10-25
- [x] Phase 3: LMS domain model (17/17 plans), completed 2026-11-06
- [x] Phase 4: LMS endpoints and the OpenAPI contract (17/17 plans), completed 2026-11-09
- [x] Phase 5: `apps/lms` shell (7/7 plans), completed 2026-11-12
- [x] Phase 6: Student journeys (15/15 plans), completed 2026-11-13
- [x] Phase 7: Tutor journeys and AI marking (17/17 plans; 07-07 records only), completed 2026-11-14
- [x] Phase 8: Enrolment, exam links and admin authoring (20/20 plans), completed 2026-11-18
- [x] Phase 9: Hardening and UAT (9/9 plans; UAT accepted for a deferred run), completed 2026-11-19

</details>

<details>
<summary>✅ v1.1 LMS UI Consistency and Usability (Phases 10–14), shipped 2026-11-26</summary>

- [x] Phase 10: Role-correct journeys and error recovery (5/5 plans), completed 2026-11-25
- [x] Phase 11: Design-system foundation (5/5 plans), completed 2026-11-26
- [x] Phase 12: Marking workspace redesign (5/5 plans), completed 2026-11-26
- [x] Phase 13: Dashboards, lists and progress (5/5 plans), completed 2026-11-26
- [x] Phase 14: Navigation, media and polish (5/5 plans), completed 2026-11-26

</details>

<details>
<summary>✅ v2.0 LMS Tutoring Portal (Phases 15–21), shipped 2026-12-13</summary>

- [x] Phase 15: Fix what is there (gap closure) (part 1 and 5/5 plans), completed 2026-11-27
- [x] Phase 16: Student clarity (14/14 plans), completed 2026-11-27
- [x] Phase 17: Tutor workspace (12/12 plans), completed 2026-11-28
- [x] Phase 18: Role navigation and dashboards (5/5 plans), completed 2026-11-28
- [x] Phase 19: Timetable and attendance (6/6 plans), completed 2026-11-28
- [x] Phase 20: Parents, families and consent (8/8 plans), completed 2026-11-28
- [x] Phase 21: Admin web portal and enrolment lifecycle (23/23 plans; 13 manual UAT tests accepted for a deferred run), completed 2026-12-12

</details>

The phase directories of all three milestones stay in `phases/`:
- **v1.0:** the backend test `apps/backend/tests/lms-transport-identity.unit.test.ts` and the `scripts/lms/verify-*` evidence checks read them there.
- **v1.1 and v2.0:** records in `docs/contract-gaps/` link into them.

Deferred UAT results go in `phases/09-hardening-and-uat/09-UAT.md` (v1.0) and `phases/21-admin-web-portal-and-enrolment-lifecycle/21-UAT.md` (v2.0). v3.0's phase directories (22 to 25) sit beside them.

**Phase numbers before 2026-12-06.** v2.0 was narrowed that day. Approved `docs/contract-gaps/` records and earlier phase files keep the old numbers:

| Old number | New number | Phase | Milestone |
|------------|------------|-------|-----------|
| 21 | 22 | Notifications and messaging | v3.0 |
| 22 | 23 | Tutor authoring and homework types | v3.0 |
| 23 | 21 | Admin web portal and enrolment lifecycle | v2.0 (last phase) |
| 24 | 24 | Reports and business oversight | v3.0 |
| 25 | 25 | Young learners and curriculum | v3.0 |

### 📋 v3.0 LMS v3.0 (Phases 22–25, planned)

Created 2026-12-06 from v2.0's unstarted phases. Scope, requirements and order are set when the milestone is scoped (`/gsd-new-milestone --ws lms` or `/gsd-discuss-phase N --ws lms`); the phases below are carried as they stood in v2.0.

- [ ] **Phase 22: Notifications and messaging** - In-app and email notifications with quiet hours for minors, and Tutor announcements with read state (Tutor–parent messaging deferred) (formerly Phase 21)
- [ ] **Phase 23: Tutor authoring and homework types** - Tutors author writing homework, online tests and materials in the web app, and set worksheets, short answer and reading logs (formerly Phase 22)
- [ ] **Phase 24: Reports and business oversight** - Published term reports that parents download as PDF, and an owner dashboard
- [ ] **Phase 25: Young learners and curriculum** - Prep to Year 12 with curriculum and exam tags, managed child accounts, a young-learner presentation and practice streaks

**Requirements:** the 14 planned v3.0 requirements (COM-01, COM-02, ADM-02, AUT-01, HWK-01, HWK-02, RPT-01, RPT-02, CUR-01 to CUR-05, FAM-06) are in [milestones/v2.0-REQUIREMENTS.md](milestones/v2.0-REQUIREMENTS.md), "v3.0 Requirements (planned)". `/gsd-new-milestone` carries them into a fresh `REQUIREMENTS.md`.

### Operator decisions still open

Numbers are those of v2.0's decision table (`milestones/v2.0-ROADMAP.md`); options are in `uat/product-gaps/REPORT.md` §7.

| Decision | Blocks |
|----------|--------|
| 6. Children without email | Phase 25 (CUR-03) |
| 7. Messaging scope for minors | COM-03 (deferred). Not expected to block Phase 22; confirm at `/gsd-discuss-phase 22` |
| 10. Year naming and range | Phase 25 (CUR-01) |
| D-18 reversal: Tutor authoring in the web app | Phase 23 |

**Acceptance carried from v2.0:** the child-without-email, notification and term-report journeys; findings LUAT-007, 021, 039, 043 to 047 and 053, and LUAT-004's subjects part; capabilities K8, K10, K11 and K13 (Built) and K2, K3, K9 and K16 (at least Partly).

### Standing rules for planned phases

Carried over from the last milestone until the next one is scoped.

Every phase below meets these rules as well as its own success criteria. They come from `milestones/v2.0-REQUIREMENTS.md`, "Applies to every phase" (input §6). They are not requirements of their own and are not repeated in each phase.

- **API boundary:** Strapi is the only API. The web calls it through `packages/strapi-client`. No BFF facade, no raw `fetch` in page components.
- **Authorisation:** Keycloak authenticates. Strapi enforces Role → Function → FunctionAPI plus record scope, including the new Parent (Phase 20) and LMS Administrator (Phase 21) roles. Navigation visibility is not authorisation: hiding or relabelling a link never replaces a server-side check.
- **Privacy:** a Student never reads another Student's submissions, answers, attempts or marks, and never receives `ai*` or `tutor*` fields before a Tutor publishes. A Parent reads only linked children's released records.
- **AI and release:** AI output is advisory. Publish is the only release, and it is Tutor-only, including amendments (TUT-12) and term reports (RPT-01).
- **Design:** JDL terminology, with new entities added to the JDL (`docs/references/idambox-datamodel.jdl`). Semantic tokens, shadcn/ui first, and WCAG 2.2 AA from 320 to 1440 px in both themes (EdBright, the default, and BProton). Light-only stays (ADR 0012).
- **Shared backend:** the backend is shared with CSRM. Every content-type or shared-contract change starts with a `docs/contract-gaps/` record naming `csrm` and `lms`, approved by the operator at a checkpoint before the change. Any such change runs the v1.0 standing gate (D-21; `milestones/v1.0-ROADMAP.md`, "Standing gate", with targeted validation per `SingleAgentPrompt.md`, "Validation scope"), including the authorization-matrix test whenever authorisation surfaces change. Phases that change shared backend code on a measured path re-run the CSRM Phase 8 performance spec with no budget breach (`docs/performance/phase-08-baseline.md`). Before executing a backend change, pull in the other workstreams' latest backend changes and re-run the plan check against them.
- **Dependencies:** no new runtime dependency without a recorded reason. XLSX (Phase 21) is the expected one in v2.0; PDF rendering (Phase 24) follows in v3.0.
- **Every phase ships:** its tests; axe at 320, 375, 768 and 1440 in both themes for the routes it touches; and a repeat of the relevant UAT journey (`uat/product-gaps/JOURNEYS.md`).
- **Repository rules:** `AGENTS.md` applies in full. Paths are repository-relative, and no branch is named (`.planning/PROJECT.md`, "Portable briefs and prompts").

## v3.0 Phase Details (planned)

Carried from v2.0 as they stood on 2026-12-06. Expect changes when v3.0 is scoped.

### Phase 22: Notifications and messaging
**Renumbered**: Phase 21 in v2.0 until 2026-12-06.
**Goal**: Students and parents are told when work is due soon or overdue, when a mark is published and when a session changes, with preferences and quiet hours for minors. Tutors post announcements to their classes in the web app, and announcements have read state.
**Story**: As a Student and a parent, I want to be told when work is due or marked, and as a Tutor I want to talk to my class and its families, so that nothing waits for someone to check.
**Depends on**: Phase 20, and Phase 19 for session-change notices
**Requirements**: COM-01, COM-02
**Findings**: LUAT-044, LUAT-045 (its announcements half; the messaging half is deferred with COM-03). Capability: K8. Earlier reading it revisits: P13-02 (announcement read state).
**Success Criteria** (what must be TRUE):
  1. Publishing a mark creates an in-app notice and an email within a minute.
  2. Quiet hours hold back messages to minors.
  3. A Tutor posts a class announcement in the web app.
**Requirement checks**: verified against their requirement sentence as well: COM-01's due-soon, overdue and session-change notices and its preferences, and COM-02's read state.
**Scope change**: COM-03 (Tutor–parent messaging) is deferred, so the input's success criteria 4 and 5 are dropped. In this milestone, "talk to my class and its families" means class announcements; Tutor–parent messages are Future Requirements.
**Contract and datamodel**:
  - Notification, preference and announcement read state. (The input's message entity goes with COM-03.)
  - Uses the platform job runner and mailer.
  - A contract-gap record naming `csrm` and `lms`.
**Decisions first**: 1 (through Phase 20). The input also lists 7 (messaging scope for minors); with COM-03 deferred it is not expected to block this phase. Confirm at `/gsd-discuss-phase 22`.
**Size**: M
**Plans**: TBD
**UI phase**: yes
**UI hint**: yes

### Phase 23: Tutor authoring and homework types
**Renumbered**: Phase 22 in v2.0 until 2026-12-06.
**Goal**: A Tutor sets writing homework, online tests and materials in the web app without waiting for an administrator, and sets worksheets, short-answer homework and reading logs that are marked and published through the same gate.
**Story**: As a Tutor, I want to set homework, tests and materials myself, including worksheets Students photograph, so that I don't wait for an administrator.
**Depends on**: Phase 17
**Requirements**: ADM-02, AUT-01, HWK-01, HWK-02
**Findings**: LUAT-007. Capabilities: K9, K11.
**Success Criteria** (what must be TRUE):
  1. A Tutor creates writing homework with a rubric and due date, and Students see it at once.
  2. A Tutor creates an online test that passes the existing grading.
  3. A Student hands in a worksheet with a phone camera.
  4. Worksheets are marked and published through the same gate.
**Requirement checks**: HWK-02 (short-answer homework and reading logs) has no criterion of its own and is verified against its requirement sentence, as are AUT-01's materials.
**Contract and datamodel**:
  - Write operations for homework, tests and materials, and their grants.
  - A new general homework type with attachments.
  - A contract-gap record naming `csrm` and `lms`.
**Decisions first**: the D-18 reversal (Tutor authoring in the web app), part of decision 2 (PROJECT.md, "Key Decisions").
**Carry-ins**: 8.7 (online test authoring and DOCX import), 8.8 (offline exam OMR import).
**Size**: L
**Plans**: TBD
**UI phase**: yes
**UI hint**: yes

### Phase 24: Reports and business oversight
**Moved**: from v2.0 on 2026-12-06; number unchanged.
**Goal**: A parent reads and keeps a published term report for each child, and the owner sees the numbers the business runs on, by class, subject and campus.
**Story**: As a parent, I want a term report I can keep, and as the owner, I want the numbers I run the business on, so that progress and performance are visible.
**Depends on**: Phase 19, Phase 20, Phase 21 (the admin role; formerly Phase 23)
**Requirements**: RPT-01, RPT-02
**Findings**: LUAT-046, 047. Capabilities: K10, K13.
**Success Criteria** (what must be TRUE):
  1. A Tutor writes report comments for a class.
  2. A published term report shows marks, results and attendance, and downloads as PDF.
  3. Unpublished reports are never visible to parents.
  4. The owner dashboard matches the seed's counts by campus and class.
**Contract and datamodel**:
  - Report and comment entities with a release gate.
  - Aggregate reads.
  - A PDF dependency, with its reason recorded.
  - A contract-gap record naming `csrm` and `lms`.
**Decisions first**: none beyond 1 and 2
**Size**: M
**Plans**: TBD
**UI phase**: yes
**UI hint**: yes

### Phase 25: Young learners and curriculum
**Moved**: from v2.0 on 2026-12-06; number unchanged.
**Goal**: The portal serves Prep to Year 12. The centre's year levels, subjects and curriculum and exam tags are in it, a child without an email signs in with a managed account, young learners find their work without help, and Students can keep a practice streak.
**Story**: As a Year 1 child and their parent, I want to sign in and find my work without help, and as the centre, I want our levels and exams in the portal, so that it serves Prep to Year 12.
**Depends on**: Phase 20
**Requirements**: CUR-01, CUR-02, CUR-03, CUR-04, CUR-05, FAM-06
**Findings**: LUAT-021, 039, 043, 053, and 004's subjects part. Capabilities: K2, K3, K16.
**Success Criteria** (what must be TRUE):
  1. A Prep class and a Year 11 class can be created.
  2. Knowledge points filter by NAPLAN and selective-entry tags.
  3. A child without email signs in with a managed account.
  4. The Prep–Year 3 Home has four or fewer destinations with 44 px targets.
  5. A practice streak shows on Home.
**Requirement checks**: verified against their requirement sentence as well: CUR-02's tags on tests and Tutor filtering, CUR-05's badges, and FAM-06's subjects on the family form and on the administrator's enrolment.
**Contract and datamodel**:
  - Reference data for levels and subjects, and tags on knowledge points and tests.
  - Managed accounts touch the shared IdamBox User and Keycloak (ADR 0003, D-17).
  - A public subject read, and subjects on the administrator's enrolment detail (FAM-06). The family enrolment API already accepts subjects.
  - A contract-gap record naming `csrm` and `lms`.
**Decisions first**: 6 (children without email), 10 (year naming and range), and 1 through Phase 20
**Size**: M
**Plans**: TBD
**UI phase**: yes
**UI hint**: yes

## Progress

**v3.0 (planned):**

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 22. Notifications and messaging | 0/TBD | Not started | - |
| 23. Tutor authoring and homework types | 0/TBD | Not started | - |
| 24. Reports and business oversight | 0/TBD | Not started | - |
| 25. Young learners and curriculum | 0/TBD | Not started | - |

## Backlog (not in v3.0)

Tracked in [milestones/v2.0-REQUIREMENTS.md](milestones/v2.0-REQUIREMENTS.md), "Future Requirements" and "Out of Scope", in [milestones/v1.1-REQUIREMENTS.md](milestones/v1.1-REQUIREMENTS.md), and in the v1.1 audit's tech debt.

- **Deferred at the v2.0 start (Future Requirements):**
  - COM-03: audited Tutor–parent messages, with no private Student–Tutor chat. Waits for decision 7 (messaging scope for minors).
  - SCH-06: sessions as a calendar feed that Students, Tutors and parents subscribe to.
- **v2.0 close (audit, [milestones/v2.0-MILESTONE-AUDIT.md](milestones/v2.0-MILESTONE-AUDIT.md)):**
  - Manual UAT tests 2 to 14 in `phases/21-admin-web-portal-and-enrolment-lifecycle/21-UAT.md`. Tests 11 and 12 close ENR-07.
  - The whole backend suite after the fixes, the performance suite and the live Keycloak journeys.
  - **Open defect (CSRM P22-E11), reproduced 2026-12-13 on `2105387d7`:** the relation-transaction fix `d8daac80e` makes some relation writes outside LMS wait 60 s for SQLite's only connection and fail. CSRM attachment upload returns 500 (`questionnaire-ai-proposals.integration`, two cases) and one owner update times out (`shared-view-governance.integration`). Both files run on SQLite only, so the PostgreSQL gate did not cover them. **Fixed 2026-12-14 in `2398f5978`:** the wait happens only when something has replaced `db.transaction` with a function bound to the real database, as those tests' doubles do; the real upload route is not affected. The wrapper now calls Strapi's own method. On SQLite the two CSRM files, the Tutor Role file and the attachment files pass (150 passed, 2 PostgreSQL cases skipped).
  - `iam-write-discipline.unit`: 117 s alone against its 60 s limit, with no violation found.
  - The capability matrix re-run, validation for Phases 15 to 21 and security records for Phases 15 to 21.
  - W2, W4 and W5, the session online-link length, and the open review items of Phases 17 and 18.
- **v1.1 tech debt (audit) not taken into v2.0:**
  - T1 to T6: test-analysis tables, "Not provided" copy, one empty state, the exam intro `<dl>`, the test-player breadcrumb and `font-medium` headings.
  - The intermittent E2E cases.
  - A performance run on a quiet machine.
  - An independent UI review re-run.
  - RR-01 (UTC rows) is now STU-13, in Phase 15.
- **The v1.0 carry-ins not in a v2.0 phase:**
  - Audit F2: the video upload contract gap and one live tus/Vimeo run.
  - The v1.0 verification and Nyquist records.
  - The Phase 7 evaluation gaps.
  - The deferred UAT's remaining tests and decisions are mapped in `milestones/v2.0-ROADMAP.md`, "Carry-ins".
- **Billing:** fees, invoices, payments and discounts (LUAT-048, K7). A later milestone, as an integration (decision 11; confirmed out of scope for v2.0 on 2026-12-13).
- **Beyond essential:** native mobile apps, tutor payroll, online self-booking, message translation.
- **Dark mode** (`prefers-color-scheme`): an optional later phase. ADR 0012 keeps LMS light-only and does not schedule it.
- **Data:** ETL of EdBright data and re-linking identities to Keycloak (D-07). MIG-01, MIG-02.
- **Administration:** Keycloak impersonation with an audit trail (D-17). ADM-01. ADM-03 (an LMS administrator role) shipped in Phase 21; ADM-02 (Tutor web authoring) is in v3.0's Phase 23.
- **Delivery:**
  - Dockerfiles, Terraform and deployment. DEP-01.
  - REA parity capture (D-08, optional). DEP-02.

---
*Roadmap created: 2026-10-20 from `docs/migration/lms/PHASES.md`*
*v1.0 archived 2026-11-19 (`milestones/v1.0-ROADMAP.md`)*
*v1.1 archived 2026-11-26 (`milestones/v1.1-ROADMAP.md`)*
*v2.0 roadmap created: 2026-11-26 from `uat/product-gaps/V2.0-MILESTONE-INPUT.md`*
*v2.0 narrowed to Phases 15–21 and v3.0 created (Phases 22–25): 2026-12-06*
*v2.0 archived 2026-12-13 (`milestones/v2.0-ROADMAP.md`)*
