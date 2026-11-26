# Roadmap: IdamBox LMS

## Milestones

- ✅ **v1.0 LMS Migration**: Phases 1–9 (shipped 2026-11-19, override closeout). Detail, including the standing gate (D-21): [milestones/v1.0-ROADMAP.md](milestones/v1.0-ROADMAP.md). Requirements: [milestones/v1.0-REQUIREMENTS.md](milestones/v1.0-REQUIREMENTS.md). Audit: [milestones/v1.0-MILESTONE-AUDIT.md](milestones/v1.0-MILESTONE-AUDIT.md)
- ✅ **v1.1 LMS UI Consistency and Usability**: Phases 10–14 (shipped 2026-11-26, verified closeout). Detail, including the standing rules for UI work: [milestones/v1.1-ROADMAP.md](milestones/v1.1-ROADMAP.md). Requirements: [milestones/v1.1-REQUIREMENTS.md](milestones/v1.1-REQUIREMENTS.md). Audit: [milestones/v1.1-MILESTONE-AUDIT.md](milestones/v1.1-MILESTONE-AUDIT.md)
- 🚧 **v2.0 LMS Tutoring Portal**: Phases 15–25 (planned 2026-11-26)

## v2.0 — LMS Tutoring Portal

**Milestone goal:** Turn the LMS from a two-role classroom tool into a portal a K–12 tutoring business can run on. Students always know what to do and what came back. Tutors work class-first and Student-first. Families see their children's timetable, attendance, work and progress. The centre runs enrolment, timetable and reports in the web app. The v1.0 guarantees hold throughout: own records only, advisory AI, and publish as the only release (`.planning/workstreams/lms/PROJECT.md`, "Current Milestone: v2.0").

**Sources:**
- `uat/product-gaps/V2.0-MILESTONE-INPUT.md`: the milestone input. Its §5 "Suggested phases" is this roadmap. §6 gives the standing rules, §8 the carry-ins, §9 the operator decisions and §10 the milestone acceptance criteria.
- `uat/product-gaps/REPORT.md` (decision options in §7, proposed navigation in §6), `FINDINGS.md` (LUAT-001 to LUAT-057) and `CAPABILITY-MATRIX.md` (K1 to K16), in the same folder.
- `.planning/workstreams/lms/REQUIREMENTS.md`: 61 requirements, each mapped to exactly one phase below.

Paths that don't start with `docs/`, `apps/`, `packages/`, `scripts/` or `.planning/` are relative to `.planning/workstreams/lms/`.

**Adopted from the input.** The eleven phases, their names, stories, requirement sets, dependencies, waves, decisions-first and sizes come from the input's §5, numbered on from v1.1's last phase. The shared configuration's fine granularity is not applied, as in v1.0 and v1.1. Plan counts are TBD; `/gsd-plan-phase` sets them. Phase directories 01 to 14 stay in `phases/`, and v2.0's sit beside them.

**Operator changes at the milestone start (2026-11-26):**
- **COM-03 (Tutor–parent messaging) is deferred** to Future Requirements, because it depends on decision 7 (messaging scope for minors). Phase 21 covers COM-01 and COM-02 only, and drops the input's success criteria 4 (a parent and a Tutor exchange audited messages) and 5 (a Student can't start a private chat).
- **SCH-03 is narrowed to the week view.** The calendar feed is deferred as SCH-06, and Phase 19 drops the input's success criterion 6 (a calendar feed imports into a phone calendar).
- **The v1.1 milestone audit** named in the input's §8 has already run (2026-11-26, `milestones/v1.1-MILESTONE-AUDIT.md`, status tech_debt, G-1 closed). It is not a phase dependency.

### Standing rules (every phase in this milestone)

Every phase below meets these rules as well as its own success criteria. They come from REQUIREMENTS.md, "Applies to every phase" (input §6). They are not requirements of their own and are not repeated in each phase.

- **API boundary:** Strapi is the only API. The web calls it through `packages/strapi-client`. No BFF facade, no raw `fetch` in page components.
- **Authorisation:** Keycloak authenticates. Strapi enforces Role → Function → FunctionAPI plus record scope, including the new Parent (Phase 20) and LMS Administrator (Phase 23) roles. Navigation visibility is not authorisation: hiding or relabelling a link never replaces a server-side check.
- **Privacy:** a Student never reads another Student's submissions, answers, attempts or marks, and never receives `ai*` or `tutor*` fields before a Tutor publishes. A Parent reads only linked children's released records.
- **AI and release:** AI output is advisory. Publish is the only release, and it is Tutor-only, including amendments (TUT-12) and term reports (RPT-01).
- **Design:** JDL terminology, with new entities added to the JDL (`docs/references/idambox-datamodel.jdl`). Semantic tokens, shadcn/ui first, and WCAG 2.2 AA from 320 to 1440 px in both themes (EdBright, the default, and BProton). Light-only stays (ADR 0012).
- **Shared backend:** the backend is shared with CSRM. Every content-type or shared-contract change starts with a `docs/contract-gaps/` record naming `csrm` and `lms`, approved by the operator at a checkpoint before the change. Any such change runs the v1.0 standing gate (D-21; `milestones/v1.0-ROADMAP.md`, "Standing gate", with targeted validation per `SingleAgentPrompt.md`, "Validation scope"), including the authorization-matrix test whenever authorisation surfaces change. Phases that change shared backend code on a measured path re-run the CSRM Phase 8 performance spec with no budget breach (`docs/performance/phase-08-baseline.md`). Before executing a backend change, pull in the other workstreams' latest backend changes and re-run the plan check against them.
- **Dependencies:** no new runtime dependency without a recorded reason. PDF rendering (Phase 24) and XLSX (Phase 23) are the expected ones.
- **Every phase ships:** its tests; axe at 320, 375, 768 and 1440 in both themes for the routes it touches; and a repeat of the relevant UAT journey (`uat/product-gaps/JOURNEYS.md`).
- **Repository rules:** `AGENTS.md` applies in full. Paths are repository-relative, and no branch is named (`.planning/PROJECT.md`, "Portable briefs and prompts").

### Execution order

```
Wave 1   P15 ──┬──► P16 Student clarity ───┬──► P18 Role navigation and dashboards
               └──► P17 Tutor workspace ───┘
Wave 2   P19 Timetable and attendance ─────┬──► P21 Notifications and messaging
         P20 Parents, families and consent ┘
Wave 3   P22 Tutor authoring and homework types    P23 Admin web portal and enrolment lifecycle
Wave 4   P24 Reports and business oversight        P25 Young learners and curriculum
```

The waves are the input's order (§5):
1. **Wave 1: 15, then 16 and 17 in parallel, then 18.** Fix what exists first: it is small and touches screens the later phases build on. Students (16) and Tutors (17) touch different screens. Navigation lands once the pages it points to exist.
2. **Wave 2: 19 and 20 in parallel, then 21.** Timetable and families are the main datamodel work. Notifications need families and sessions to notify about.
3. **Wave 3: 22 and 23.** Authoring and the admin portal reverse locked decisions (D-18, D-26) and build on waves 1 and 2.
4. **Wave 4: 24 and 25.** Reports need attendance, families and the admin role. Young-learner identity and curriculum need the decisions settled in waves 2 and 3.

Each phase's "Depends on" line gives its hard edges. Two phases also take a later input from Phase 19 that does not hold them back, so it sits on its own "Later input" line:
- **Phase 18:** sessions on Home (NAV-04's "today's sessions") need Phase 19's sessions, which land in wave 2.
- **Phase 20:** the parents' session and attendance views (FAM-02) need Phase 19, which runs alongside it.

Phases that run in parallel and both change the shared backend (16 and 17, then 19 and 20) each carry their own contract-gap record. The second to execute pulls in the first's backend change and re-runs its plan check (standing rules). A phase starts once its dependencies have landed and the decisions that block it are settled (see below).

Decimal insertions run between their surrounding integers.

**Running a phase:**

```
/gsd-discuss-phase N --ws lms
/gsd-ui-phase N --ws lms        # every v2.0 phase is a UI phase; before planning
/gsd-plan-phase N --ws lms
/gsd-execute-phase N --ws lms
/gsd-verify-work N --ws lms
/gsd-code-review N --ws lms
```

### Operator decisions to settle first

From input §9, ordered by how much they block. Options and recommendations are in `uat/product-gaps/REPORT.md` §7. The input's phase sections (§5) number decisions by REPORT.md §7, not by §9; the second column gives that number, so "Decisions first" in each phase below uses §9's numbers.

| §9 | REPORT §7 | Decision | Blocks | Status |
|----|-----------|----------|--------|--------|
| 1 | 1 | Parent role and linking (reverses D-26) | 20, and through it 21, 24 and 25 | Open |
| 2 | 2 | Admin web portal versus Strapi admin (ADM-03; reverses D-18 and D-26) | 19 (who maintains schedules before ADM-03: Strapi admin or the web app), 23 and 24. Phase 22's Tutor web authoring is the D-18 reversal (PROJECT.md, "Key Decisions") | Open |
| 3 | 7 | Shared-contract batch for Phases 15 to 17 (topic names, own attempt state, queue filters, Tutor reads) | 15, 16 and 17 | Open |
| 4 | 6 | Amending published marks (D-14) | 17 (TUT-12) | Open |
| 5 | 5 | AI on minors' work and parental consent | 20 (FAM-04) | Open |
| 6 | 4 | Children without email | 25 (CUR-03) | Open |
| 7 | 9 | Messaging scope for minors | COM-03, now deferred. The input also lists it for 21; neither option changes notifications or announcements, so it is not expected to block Phase 21's narrowed scope. Confirm at `/gsd-discuss-phase 21` | Open |
| 8 | 8 | New sign-in personas (`docs/contract-gaps/lms-domain-seeds-people.md`) | 20 (QA-08) and the milestone acceptance UAT | Open |
| 9 | 10 | Duplicate rule for enrolment leads | 15 (ENR-06) | Open |
| 10 | 11 | Year naming and range | 25 (CUR-01) | Open |
| 11 | 3 | Billing in or out | No phase. Confirms the out-of-scope entry (REQUIREMENTS.md) and settles K7 for acceptance criterion 6 | Out of scope recorded; confirmation pending |
| 12 | 12 | Whether v2.0 waits for the v1.1 audit and the deferred v1.0 UAT | No phase | v1.1 audit done 2026-11-26 (tech_debt, G-1 closed). The deferred-UAT half is open; until it is settled, the remaining tests are carry-ins (below), not dependencies |

### Carry-ins

From input §8, mapped to the phases they bear on.

| Carry-in | Bears on | Note |
|----------|----------|------|
| v1.1 milestone audit | None | Ran 2026-11-26 (`milestones/v1.1-MILESTONE-AUDIT.md`). Not a dependency |
| Deferred v1.0 UAT (`phases/09-hardening-and-uat/09-UAT.md`): J1, J2, J3, 7.2 to 7.5 | None | Passed in the product-gap run |
| 7.6 test preview and insights | 15 (TUT-06), 17 (TUT-13) | Passed with defects LUAT-023 and LUAT-024 |
| J5 accessibility, 7.1 marking queue and counts | J5: every phase's axe rule and acceptance criterion 5. 7.1: 15 (TUT-07) and 17 (TUT-10) | Partly passed. The input does not map these two; this mapping is the roadmap's |
| J4 one person, two applications | 20 | A third LMS role must not break the cross-app token rules |
| J6 it feels fast | Every phase's performance check | Standing rules, "Shared backend" |
| 7.7 AI suggestion quality, with the configured provider | 20 | Consent |
| 7.8 look and feel in both themes | 18 | |
| 8.6 exam links | 23 | Placement tests |
| 8.7 online test authoring and DOCX import, 8.8 offline exam (OMR) import | 22 | |
| 8.9 LMS off: no admin extensions | Every phase | |
| D4 correctness flags | 20 | |
| D5 captions | 15 (STU-16, recordings) | |
| D6 exam images | 23 | |
| D8 CSRM E2E failures | The standing gate | |
| Audit F2: the video-upload contract gap and one live tus/Vimeo run | None (out of scope) | Phase 15's recording message (STU-16) doesn't depend on it; real playback does |

### Milestone acceptance criteria

From input §10, adjusted for the two deferrals (COM-03, SCH-06).

1. Every blocker and major finding mapped to Phases 15 to 25 is closed. Each minor finding is closed or explicitly deferred with a reason. LUAT-045 (major) closes on its announcements half (COM-02, Phase 21). Its Tutor–family messaging half is deferred with COM-03, pending decision 7.
2. This UAT's journeys are repeated with the new personas (`uat/product-gaps/BRIEF.md` areas 1 to 9), and every one completes: the Student, Tutor, parent and administrator journeys, including enrolling two siblings and a child without email, a timetable change and attendance, a notification, and a term report. There is no Tutor–parent message journey, because COM-03 is deferred.
3. Isolation is checked with a parent and an administrator persona, as well as Students and Tutors. Every direct-URL check is refused with no record data in the page or responses, and no unpublished mark reaches a Student or parent.
4. No "UTC", raw identifier or system-voiced text appears on any Student, parent or Tutor page.
5. Axe passes with no horizontal overflow at 320, 375, 768 and 1440 in both themes, across the route inventory and the hard states (mid-test, long essay, AI adopted, refused exam link, long roster, empty new Student).
6. `uat/product-gaps/CAPABILITY-MATRIX.md` is re-run. K1, K4, K5, K6, K8, K10, K11, K12, K13, K14 and K15 are Built; K2, K3 and K9 are at least Partly; K7 is decided. K8 is judged on notifications and announcements, because Tutor–family messages are deferred (COM-03).
7. Every datamodel change has an approved contract-gap record naming `csrm` and `lms`. The CSRM gates and performance budget hold.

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

The phase directories of both milestones stay in `phases/`:
- **v1.0:** the backend test `apps/backend/tests/lms-transport-identity.unit.test.ts` and the `scripts/lms/verify-*` evidence checks read them there.
- **v1.1:** `docs/contract-gaps/lms-marking-queue-status-filters.md` links into Phase 13's directory.

The operator's deferred v1.0 UAT results go in `phases/09-hardening-and-uat/09-UAT.md`.

v2.0's phase directories (15 to 25) sit beside them.

### 🚧 v2.0 LMS Tutoring Portal (Phases 15–25)

**Phase Numbering:**
- Integer phases (15, 16, 17): planned milestone work
- Decimal phases (15.1, 15.2): urgent insertions (marked with INSERTED)

- [ ] **Phase 15: Fix what is there (gap closure)** - Writing autosaves, each sibling's enrolment is kept, topics have names, times are local, scores read clearly and refused routes refuse
- [ ] **Phase 16: Student clarity** - One To do, one writing page, one result page, the Student's own test state everywhere, readable progress and practice that counts
- [ ] **Phase 17: Tutor workspace** - Class roster and gradebook, a Student page, a sortable and filterable queue, Publish and next, amending a published mark and richer Insights
- [ ] **Phase 18: Role navigation and dashboards** - Student and Tutor navigation and Home pages that match their week
- [ ] **Phase 19: Timetable and attendance** - Class schedules produce sessions with a place or link, cancellations and make-ups, a week view and attendance
- [ ] **Phase 20: Parents, families and consent** - A Parent role linked to children, family enrolment, guardian consents that gate AI, and a per-learner access history
- [ ] **Phase 21: Notifications and messaging** - In-app and email notifications with quiet hours for minors, and Tutor announcements with read state (Tutor–parent messaging deferred)
- [ ] **Phase 22: Tutor authoring and homework types** - Tutors author writing homework, online tests and materials in the web app, and set worksheets, short answer and reading logs
- [ ] **Phase 23: Admin web portal and enrolment lifecycle** - An LMS administrator runs enrolments, people, classes, import and export in the web app, with an audit view
- [ ] **Phase 24: Reports and business oversight** - Published term reports that parents download as PDF, and an owner dashboard
- [ ] **Phase 25: Young learners and curriculum** - Prep to Year 12 with curriculum and exam tags, managed child accounts, a young-learner presentation and practice streaks

## Phase Details

### Phase 15: Fix what is there (gap closure)
**Goal**: The screens Students and Tutors already use keep their work safe and speak plainly. Writing drafts are never lost, each sibling's enrolment is kept, every topic has a name, every time is local, scores read "n out of m", the Tutor's counts agree with the queue, and refused routes answer with a refusal.
**Story**: As a Student and a Tutor, I want the screens I already use to keep my work safe and speak plainly, so that I can trust them.
**Depends on**: Nothing (first v2.0 phase)
**Requirements**: STU-10, STU-11, STU-12, STU-13, STU-14, STU-15, STU-16, STU-17, ENR-06, TUT-06, TUT-07, QA-06, QA-07
**Findings**: LUAT-002, 003, 006, 014, 018, 019, 023, 027, 030, 035, 037, 050, 051, 054, 056, 057. Known issues: RR-01, RR-02, RR-03.
**Success Criteria** (what must be TRUE):
  1. A Student types, clicks any navigation link and returns: nothing is lost, and the page said "Saved" before they left.
  2. Two children submitted with one parent email produce two pending enrolments.
  3. Progress, Mastery and Insights show topic names; no raw ID appears anywhere.
  4. No "UTC" appears on any Student or Tutor page.
  5. Scores read "n out of m" for writing and tests.
  6. The Tutor dashboard's counts equal the queue's To mark and Ready to publish.
  7. Refused routes return 404 or 403.
**Requirement checks**: these have no criterion of their own and are verified against their requirement sentence: STU-12 (practice explanation), STU-15 (module order, date-only values, class breadcrumbs, hidden empty descriptions), STU-16 (a recording that isn't ready says so), STU-17 (Year 3 copy, one release name per audience), QA-07 (the UAT fixture runner), and QA-06's single queue-row link and product icon.
**Contract and datamodel**:
  - One contract-gap batch naming `csrm` and `lms` for response shapes: knowledge-point titles in `progress/mastery` and `kp_cohort`, explanation in practice, split marking counts.
  - The enrolment duplicate rule is a service change.
  - No content-type change.
**Decisions first**: 3 (shared-contract batch), 9 (enrolment duplicate rule)
**Carry-ins**: 7.6's defect LUAT-023 closes here (TUT-06). 7.1's counts (TUT-07). D5 captions bear on recordings (STU-16); audit F2 does not block STU-16's message.
**Size**: M
**Plans**: TBD
**UI phase**: yes
**UI hint**: yes

### Phase 16: Student clarity
**Goal**: A Student has one place for what's due, one place for what came back, and progress they can read, so they always know what to do next. Every test shows the Student's own state, and practice counts towards mastery.
**Story**: As a Student, I want one place for what's due, one place for what came back, and progress I can read, so that I know what to do next.
**Depends on**: Phase 15
**Requirements**: STU-18, STU-19, STU-20, STU-21, STU-22, STU-23, STU-24, STU-25
**Findings**: LUAT-008, 009, 010, 011, 012, 013, 015, 016, 017, 020, 034, 036, 052
**Success Criteria** (what must be TRUE):
  1. After submitting a test, every list shows Submitted with the score.
  2. An in-progress test shows In progress.
  3. A homework page shows prompt, rubric with total and editor together.
  4. One result page shows right and wrong answers, explanations and "Practise these".
  5. Progress shows a trend per subject and the three weakest topics.
  6. A practice answer changes mastery.
  7. Any subject can be practised without a test first.
**Requirement checks**: these have no criterion of their own and are verified against their requirement sentence: STU-19 (the To do list grouped Overdue, This week and Later), STU-24 (announcement links, an all-announcements list, no internal metadata), STU-25 (summary-first long pages on phones), and STU-23's missed test questions joining practice.
**Contract and datamodel**:
  - Contract-gap records for:
    - the test list (own attempt state)
    - the practice-by-topic read and practice in mastery
  - No content-type change expected.
**Decisions first**: 3 (shared-contract batch)
**Size**: L
**Plans**: TBD
**UI phase**: yes
**UI hint**: yes

### Phase 17: Tutor workspace
**Goal**: A Tutor sees who is behind in each class, follows any Student across all their work, and gets through marking in order, including amending a published mark without re-marking. Each Tutor still reaches only their own classes.
**Story**: As a Tutor marking between lessons, I want to see who is behind in each class and get through my marking in order, so that I can follow up every Student.
**Depends on**: Phase 15
**Requirements**: TUT-08, TUT-09, TUT-10, TUT-11, TUT-12, TUT-13, TUT-14
**Findings**: LUAT-022, 024, 025, 026, 032, 033, 038. Earlier readings it revisits: P13-01 (queue filters), P10-01 (Tutor access to materials and announcements).
**Success Criteria** (what must be TRUE):
  1. A Tutor opens a class and sees which Students haven't submitted the recount.
  2. The gradebook lists every Student by homework and test.
  3. The queue sorts oldest first and filters by homework.
  4. "Publish and next" opens the next item.
  5. A published mark can be amended without re-marking, and the Student sees the change.
  6. Insights shows the test name, a distribution and the most-missed questions.
  7. Tutor Analyst still can't open Tutor One's classes.
**Requirement checks**: these have no criterion of their own and are verified against their requirement sentence: TUT-14 (a Tutor opens their classes' materials, announcements and homework) and TUT-09's Student page across all that Student's work.
**Contract and datamodel**:
  - New Tutor reads (roster with status, gradebook, Student overview) and their FunctionAPIs and catalogue grants.
  - Queue filters and sort (P13-01).
  - An amend transition: a release-gate change under D-14.
  - Contract-gap records naming `csrm` and `lms` for each.
**Decisions first**: 3 (shared-contract batch), 4 (amending published marks)
**Carry-ins**: 7.6's defect LUAT-024 closes here (TUT-13). 7.1's queue (TUT-10).
**Size**: L
**Plans**: TBD
**UI phase**: yes
**UI hint**: yes

### Phase 18: Role navigation and dashboards
**Goal**: Students and Tutors navigate by their week, and each role's Home leads straight to what matters without crowding out any kind of item.
**Story**: As a Student or a Tutor, I want navigation and a Home page that match my week, so that I go straight to what matters.
**Depends on**: Phase 16, Phase 17
**Later input**: sessions on Home after Phase 19 (wave 2). NAV-04's "today's sessions" needs Phase 19's sessions. `/gsd-discuss-phase 18` settles whether this phase ships that item on the class's current day and time and Phase 19 switches it to sessions, or whether it closes with Phase 19.
**Requirements**: NAV-01, NAV-02, NAV-03, NAV-04
**Findings**: LUAT-028, 029, 031. Proposed navigation: `uat/product-gaps/REPORT.md` §6.
**Success Criteria** (what must be TRUE):
  1. A Student reaches any due item, result or class in one click from Home.
  2. A Tutor reaches a Student page in two clicks.
  3. Profile lives in the account menu.
  4. Home never hides a whole item type.
  5. Axe passes and nothing overflows at 320–1440 in both themes.
**Requirement checks**: verified against their requirement sentence as well: NAV-03's past-term classes labelled or hidden, and NAV-04's To mark, Ready to publish and Students to follow up.
**Contract and datamodel**: none (UI only).
**Decisions first**: none
**Carry-ins**: 7.8 (look and feel in both themes).
**Size**: M
**Plans**: TBD
**UI phase**: yes
**UI hint**: yes

### Phase 19: Timetable and attendance
**Goal**: Every class has dated sessions within the term, each with a campus, room or online link. Students, Tutors and parents see their week, cancellations and make-ups reach the people affected, and a Tutor takes the roll quickly on a phone.
**Story**: As a Student, a Tutor and a parent, I want to see when and where each session is, and as a Tutor I want to take the roll, so that nobody misses a class unnoticed.
**Depends on**: Phase 15
**Requirements**: SCH-01, SCH-02, SCH-03, SCH-04, SCH-05
**Findings**: LUAT-040, 041. Capabilities: K4, K5.
**Success Criteria** (what must be TRUE):
  1. A class schedule produces dated sessions for the term with a campus, room or link.
  2. A cancelled session shows as cancelled for its Students and Tutor.
  3. A make-up session appears in the week view.
  4. A Tutor marks the roll in under a minute for 20 Students on a phone.
  5. A Student sees their attendance.
**Requirement checks**: verified against their requirement sentence as well: SCH-02's "affected people see the change" for a moved session, and SCH-04's absence reasons. SCH-03 and SCH-05 name parents; the Parent role arrives in Phase 20, which verifies the parents' views (FAM-02, its success criterion 2).
**Scope change**: SCH-03 is the week view only; the calendar feed (the input's success criterion 6) is deferred as SCH-06.
**Contract and datamodel**:
  - New content types: session, attendance. LmsClass keeps `classDayTime` until migrated.
  - FunctionAPIs and grants.
  - A contract-gap record naming `csrm` and `lms`, with operator approval.
**Decisions first**: 2 (who maintains schedules before ADM-03: Strapi admin or the web app)
**Size**: L
**Plans**: TBD
**UI phase**: yes
**UI hint**: yes

### Phase 20: Parents, families and consent
**Goal**: A parent is linked to their children and sees only them: each child's sessions, due work, published marks, attendance and progress. A family enrols several children in one form, guardian consent governs AI-assisted marking, and the centre sees who opened a learner's records.
**Story**: As a parent, I want to enrol my children and see how each is going, and I want my consent to count, so that I can support them and trust the centre.
**Depends on**: Phase 15
**Later input**: Phase 19 for the attendance and session views (FAM-02). Phases 19 and 20 run in parallel in wave 2.
**Requirements**: FAM-01, FAM-02, FAM-03, FAM-04, FAM-05, QA-08
**Findings**: LUAT-001, 004, 042, 055. Capabilities: K1, K15.
**Success Criteria** (what must be TRUE):
  1. A parent with two children sees both, and neither sees another family.
  2. A parent sees sessions, due work, published marks (never unpublished), attendance and progress.
  3. One family form enrols two children.
  4. Without AI consent, "Request AI suggestions" is unavailable for that learner.
  5. The centre sees who opened a learner's records.
  6. The isolation checks of this UAT pass with a parent persona.
**Requirement checks**: verified against their requirement sentence as well: FAM-05's retention period, documented and applied, and QA-08's Year 2, Year 11, second-Tutor and new-Student personas.
**Contract and datamodel**:
  - Parent role and guardian link, consent records, and record-scope policy for parents.
  - Grants per Function.
  - Changes the shared IdamBox User and Role usage (a third LMS role).
  - A contract-gap record naming `csrm` and `lms`, with operator approval.
  - Identity-bridge personas (`docs/contract-gaps/lms-domain-seeds-people.md`).
**Decisions first**: 1 (Parent role and linking; reverses D-26), 5 (AI on minors' work and consent), 8 (new sign-in personas)
**Carry-ins**: J4 (a third role must not break the cross-app token rules), 7.7 (AI suggestion quality with the configured provider, for consent), D4 (correctness flags).
**Size**: L
**Plans**: TBD
**UI phase**: yes
**UI hint**: yes

### Phase 21: Notifications and messaging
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
**Decisions first**: 1 (through Phase 20). The input also lists 7 (messaging scope for minors); with COM-03 deferred it is not expected to block this phase. Confirm at `/gsd-discuss-phase 21`.
**Size**: M
**Plans**: TBD
**UI phase**: yes
**UI hint**: yes

### Phase 22: Tutor authoring and homework types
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

### Phase 23: Admin web portal and enrolment lifecycle
**Goal**: The centre's administrator runs enrolments through their whole lifecycle, people, classes and data in the web app, so the front desk works without the Strapi admin. Every administrative action appears in an audit view.
**Story**: As the centre's administrator, I want to run enrolments, people, classes and data in the web app, so that the front desk works without the Strapi admin.
**Depends on**: Phase 19, Phase 20
**Requirements**: ADM-03, ENR-07, ENR-08, ADM-04, ADM-05
**Findings**: LUAT-005, 049. Capabilities: K6, K12, K14.
**Success Criteria** (what must be TRUE):
  1. An enrolment is approved into a class, or rejected with a reason, in the web app.
  2. A trial, a placement test via exam link, a waitlist place and a withdrawal each work end to end.
  3. A CSV of 50 Students imports with a preview.
  4. The class gradebook exports to XLSX.
  5. Every admin action appears in the audit view.
**Requirement checks**: verified against their requirement sentence as well: ENR-07's "the family is told", ENR-08's term re-enrolment and transfers, and ADM-04's family and class imports and roster and results exports.
**Contract and datamodel**:
  - LMS administrator role and grants.
  - Enrolment lifecycle states.
  - Import and export operations.
  - A contract-gap record naming `csrm` and `lms`.
**Notes**: XLSX is one of the two expected new runtime dependencies (standing rules); record its reason here.
**Decisions first**: 2 (admin web portal versus Strapi admin; reverses D-18 and D-26)
**Carry-ins**: 8.6 (exam links) for placement tests, D6 (exam images).
**Size**: L
**Plans**: TBD
**UI phase**: yes
**UI hint**: yes

### Phase 24: Reports and business oversight
**Goal**: A parent reads and keeps a published term report for each child, and the owner sees the numbers the business runs on, by class, subject and campus.
**Story**: As a parent, I want a term report I can keep, and as the owner, I want the numbers I run the business on, so that progress and performance are visible.
**Depends on**: Phase 19, Phase 20, Phase 23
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
**Goal**: The portal serves Prep to Year 12. The centre's year levels, subjects and curriculum and exam tags are in it, a child without an email signs in with a managed account, young learners find their work without help, and Students can keep a practice streak.
**Story**: As a Year 1 child and their parent, I want to sign in and find my work without help, and as the centre, I want our levels and exams in the portal, so that it serves Prep to Year 12.
**Depends on**: Phase 20
**Requirements**: CUR-01, CUR-02, CUR-03, CUR-04, CUR-05
**Findings**: LUAT-021, 039, 043, 053. Capabilities: K2, K3, K16.
**Success Criteria** (what must be TRUE):
  1. A Prep class and a Year 11 class can be created.
  2. Knowledge points filter by NAPLAN and selective-entry tags.
  3. A child without email signs in with a managed account.
  4. The Prep–Year 3 Home has four or fewer destinations with 44 px targets.
  5. A practice streak shows on Home.
**Requirement checks**: verified against their requirement sentence as well: CUR-02's tags on tests and Tutor filtering, and CUR-05's badges.
**Contract and datamodel**:
  - Reference data for levels and subjects, and tags on knowledge points and tests.
  - Managed accounts touch the shared IdamBox User and Keycloak (ADR 0003, D-17).
  - A contract-gap record naming `csrm` and `lms`.
**Decisions first**: 6 (children without email), 10 (year naming and range), and 1 through Phase 20
**Size**: M
**Plans**: TBD
**UI phase**: yes
**UI hint**: yes

## Progress

**Execution Order:**
15 → (16, 17 in parallel) → 18 → (19, 20 in parallel) → 21 → (22, 23) → (24, 25). Decimal insertions run between their surrounding integers.

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 15. Fix what is there (gap closure) | 0/TBD | Not started | - |
| 16. Student clarity | 0/TBD | Not started | - |
| 17. Tutor workspace | 0/TBD | Not started | - |
| 18. Role navigation and dashboards | 0/TBD | Not started | - |
| 19. Timetable and attendance | 0/TBD | Not started | - |
| 20. Parents, families and consent | 0/TBD | Not started | - |
| 21. Notifications and messaging | 0/TBD | Not started | - |
| 22. Tutor authoring and homework types | 0/TBD | Not started | - |
| 23. Admin web portal and enrolment lifecycle | 0/TBD | Not started | - |
| 24. Reports and business oversight | 0/TBD | Not started | - |
| 25. Young learners and curriculum | 0/TBD | Not started | - |

## Backlog (not in this milestone)

Tracked in REQUIREMENTS.md, "Future Requirements" and "Out of Scope", in [milestones/v1.1-REQUIREMENTS.md](milestones/v1.1-REQUIREMENTS.md), and in the v1.1 audit's tech debt.

- **Deferred at the v2.0 start (Future Requirements):**
  - COM-03: audited Tutor–parent messages, with no private Student–Tutor chat. Waits for decision 7 (messaging scope for minors).
  - SCH-06: sessions as a calendar feed that Students, Tutors and parents subscribe to.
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
  - The deferred UAT's remaining tests and decisions are mapped under v2.0, "Carry-ins".
- **Billing:** fees, invoices, payments and discounts (LUAT-048, K7). A later milestone, as an integration (decision 11).
- **Beyond essential:** native mobile apps, tutor payroll, online self-booking, message translation.
- **Dark mode** (`prefers-color-scheme`): an optional later phase. ADR 0012 keeps LMS light-only and does not schedule it.
- **Data:** ETL of EdBright data and re-linking identities to Keycloak (D-07). MIG-01, MIG-02.
- **Administration:** Keycloak impersonation with an audit trail (D-17). ADM-01. ADM-02 (Tutor web authoring) and ADM-03 (an LMS administrator role) are now in Phases 22 and 23.
- **Delivery:**
  - Dockerfiles, Terraform and deployment. DEP-01.
  - REA parity capture (D-08, optional). DEP-02.

---
*Roadmap created: 2026-10-20 from `docs/migration/lms/PHASES.md`*
*v1.0 archived 2026-11-19 (`milestones/v1.0-ROADMAP.md`)*
*v1.1 archived 2026-11-26 (`milestones/v1.1-ROADMAP.md`)*
*v2.0 roadmap created: 2026-11-26 from `uat/product-gaps/V2.0-MILESTONE-INPUT.md`*
