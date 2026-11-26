# Requirements: IdamBox LMS v2.0 LMS Tutoring Portal

**Defined:** 2026-11-26
**Core Value:** A Student sees only their own classes and work, and never sees a mark until a Tutor publishes it, while adding LMS costs CSRM nothing in speed or behaviour.
**Source:** `uat/product-gaps/V2.0-MILESTONE-INPUT.md` §4. Findings are `LUAT-nnn` in `uat/product-gaps/FINDINGS.md`; capabilities are `K1`–`K16` in `uat/product-gaps/CAPABILITY-MATRIX.md`; `RR-nn` are v1.1 known issues. Earlier milestones used STU-01..09, TUT-01..05, ENR-01..05, QA-01..05 and ADM-01; ADM-02 and ADM-03 carry over from v1.0's deferred list.

## v2.0 Requirements

### Fix what is there

- [ ] **STU-10**: Writing drafts save automatically while the Student types and show a visible "Saved" state; leaving with unsaved changes, by any route, asks first (LUAT-006).
- [ ] **ENR-06**: Each child submitted at `/enrol` becomes its own pending enrolment even when the family uses one email, and the form confirms only what was stored (LUAT-003).
- [ ] **STU-11**: Progress and Mastery name every knowledge point by title and code, grouped by subject (LUAT-014).
- [ ] **TUT-06**: Test Insights name every knowledge point and never show a raw identifier (LUAT-023).
- [ ] **STU-12**: Practice shows the question's explanation after each answer (LUAT-018).
- [ ] **STU-13**: Every date and time a Student or Tutor sees is in the centre's local time, with no "UTC" label on the test introduction, exam-link expiry or Progress (LUAT-019, RR-01).
- [ ] **STU-14**: Students and Tutors see writing scores as "n out of m" with the achieved tier description for each criterion (LUAT-027).
- [ ] **TUT-07**: Tutor dashboard and Marking count "To mark" and "Ready to publish" separately and correctly (LUAT-030).
- [ ] **STU-15**: Class modules appear in their authored order, date-only values show without times, breadcrumbs name the class, and empty descriptions are hidden (LUAT-035, RR-02, RR-03).
- [ ] **STU-16**: A recording that is not ready or can't play says so in plain words and never reads as a refusal (LUAT-037).
- [ ] **STU-17**: Student copy in the writing editor, test player and results meets the voice guide at a Year 3 reading level, and mark release has one name per audience (LUAT-050, LUAT-051).
- [ ] **QA-06**: Refused routes return 404 or 403 with the uniform message, queue rows have one link each, and the product icon loads (LUAT-002, 054, 057).
- [ ] **QA-07**: A development-only UAT fixture runner creates published, AI-drafted, reset, approved, rejected and exam-token states through the real services (LUAT-056).

### Student clarity

- [ ] **STU-18**: Test lists, class pages and the dashboard show each Student's own state for each test (Not started, In progress, Submitted with score, Missed) and link to the result (LUAT-010, LUAT-034).
- [ ] **STU-19**: A "To do" list groups homework and tests as Overdue, This week and Later, each with its class (LUAT-013).
- [ ] **STU-20**: One writing page per homework holds the prompt, the open rubric with total marks, and the editor, whatever the draft state (LUAT-008, LUAT-009).
- [ ] **STU-21**: One result page shows "n of m (x%)", marks right and wrong answers, shows explanations and topics to practise, and labels an auto-submitted timed attempt (LUAT-011, LUAT-012).
- [ ] **STU-22**: Progress shows one trend per subject with test names and leads with the strongest and weakest topics and a practise button (LUAT-015, LUAT-020).
- [ ] **STU-23**: Practice answers count towards mastery, a Student can practise any subject and topic, and missed test questions join practice automatically (LUAT-016, LUAT-017).
- [ ] **STU-24**: Announcements have working links, an all-announcements list, and no internal metadata or refresh buttons (LUAT-036).
- [ ] **STU-25**: On phones, long pages lead with a summary and collapse secondary detail (LUAT-052).

### Tutor workspace

- [ ] **TUT-08**: A Tutor sees each class's roster with every Student's status for each homework and test, linking to the work (LUAT-032).
- [ ] **TUT-09**: A Tutor sees a class gradebook and a Student page across all that Student's work (LUAT-033).
- [ ] **TUT-10**: The marking queue sorts by submitted or due date, shows class and homework, filters by class, homework, Student and state, and separates To mark from Ready to publish (LUAT-022, P13-01).
- [ ] **TUT-11**: The workspace shows class context and the Student's history, offers "Publish and next", and gives AI suggestions room to read (LUAT-026).
- [ ] **TUT-12**: A Tutor can amend a published mark; it republishes as a new version, and the Student sees that it changed (LUAT-025).
- [ ] **TUT-13**: Test Insights show the test name, a score distribution, per-Student results and per-question correct rates (LUAT-024).
- [ ] **TUT-14**: A Tutor can open their classes' materials, announcements and homework (LUAT-038, P10-01).

### Navigation

- [ ] **NAV-01**: Students navigate by Home, To do, Results, My classes, Practice and Progress, with Profile in the account menu (LUAT-029; REPORT.md §6).
- [ ] **NAV-02**: Tutors navigate by Home, Marking, Classes, Students and Tests (LUAT-028).
- [ ] **NAV-03**: A Student's Home shows the next class, due this week, came back and news; no item type is crowded out, and past-term classes are labelled or hidden (LUAT-031).
- [ ] **NAV-04**: A Tutor's Home shows today's sessions, To mark, Ready to publish and Students to follow up.

### Timetable and attendance

- [ ] **SCH-01**: Each class has a schedule within the term that produces sessions with date, time, campus, room or online link (LUAT-040).
- [ ] **SCH-02**: A session can be cancelled or moved and a make-up booked, and affected people see the change.
- [ ] **SCH-03**: Students, Tutors and parents see a week view of their sessions. (The calendar-feed half of the input's SCH-03 is deferred as SCH-06.)
- [ ] **SCH-04**: A Tutor takes attendance per session, with absence reasons (LUAT-041).
- [ ] **SCH-05**: A Student, and their parents, see attendance history.

### Families and consent

- [ ] **FAM-01**: A Parent is linked to one or more Students and reads only those Students' records (LUAT-042).
- [ ] **FAM-02**: A Parent sees each child's sessions, due work, published marks, attendance and progress.
- [ ] **FAM-03**: A family enrols one or more children in one form, with each child's date of birth, year level, school, subjects and consents, and the parent as the required contact (LUAT-004).
- [ ] **FAM-04**: Guardian consents (AI-assisted marking, media, communication) are recorded per learner, and AI suggestions can't be requested without AI consent (LUAT-001).
- [ ] **FAM-05**: The centre can see a per-learner access and event history, and the retention period is documented and applied (LUAT-001).
- [ ] **QA-08**: The development identity chooser offers a Year 2 Student, a Year 11 Student, a second Tutor, a parent with two children and a new Student with nothing (LUAT-055).

### Communication

- [ ] **COM-01**: Students and parents get in-app and email notifications for work due soon, overdue work, published marks and session changes, with preferences and quiet hours for minors (LUAT-044).
- [ ] **COM-02**: A Tutor posts announcements to their classes in the web app, and announcements have read state (LUAT-045, P13-02).

### Authoring and homework types

- [ ] **ADM-02**: A Tutor authors online tests in the web app instead of Strapi admin (carried from v1.0).
- [ ] **AUT-01**: A Tutor creates writing homework with prompt, dates and rubric, and materials, in the web app.
- [ ] **HWK-01**: A Tutor sets worksheet homework that a Student hands in as photos or a PDF from a phone, marked through the same publish gate (LUAT-007).
- [ ] **HWK-02**: A Tutor sets short-answer homework and reading logs (LUAT-007).

### Administration

- [ ] **ADM-03**: An LMS administrator role manages LMS records outside Strapi admin (carried from v1.0).
- [ ] **ENR-07**: An administrator approves or rejects an enrolment with a reason; approval places the learner in a class or on a waitlist, and the family is told (LUAT-005).
- [ ] **ENR-08**: The enrolment lifecycle covers trial lessons, placement tests (entrance tests and exam links), waitlists, term re-enrolment, transfers and withdrawals (LUAT-005).
- [ ] **ADM-04**: An administrator imports Students, families and classes from CSV with a preview, and exports rosters, gradebooks and results as CSV or XLSX (LUAT-049).
- [ ] **ADM-05**: Administrative actions appear in an audit view.

### Reports

- [ ] **RPT-01**: A Tutor writes a term report comment per Student; the report combines published marks, test results and attendance, is published through a release gate, and a parent can read or download it as PDF (LUAT-046).
- [ ] **RPT-02**: The owner sees active Students, enrolment pipeline, retention, attendance rate, marking turnaround and outcomes by class, subject and campus (LUAT-047).

### Young learners and curriculum

- [ ] **CUR-01**: Year levels run from Prep to Year 12, named "Year", with the subjects the centre teaches (LUAT-039).
- [ ] **CUR-02**: Knowledge points and tests carry curriculum and exam tags (Australian Curriculum, NAPLAN, selective entry, senior), and Students and Tutors can filter by them (LUAT-039).
- [ ] **CUR-03**: A child without an email has a managed account and a sign-in they can use (LUAT-043).
- [ ] **CUR-04**: Prep–Year 3 Students get a presentation with large targets, icons and short words (LUAT-053).
- [ ] **CUR-05**: Students can keep a practice streak and earn badges (LUAT-021; differentiator).

## Applies to every phase

Carried once into `ROADMAP.md` "Standing rules", not per requirement (input §6):

- Strapi is the only API; the web calls it through `packages/strapi-client`. No BFF facade, no raw `fetch` in page components.
- Keycloak authenticates. Strapi enforces Role → Function → FunctionAPI plus record scope, including the new Parent and LMS Administrator roles. Navigation visibility is not authorisation.
- A Student never reads another Student's records and never receives `ai*` or `tutor*` fields before publish. A Parent reads only linked children's released records.
- AI is advisory. Publish is the only release and is Tutor-only, including amendments (TUT-12) and term reports (RPT-01).
- JDL terminology (new entities go into the JDL), semantic tokens, shadcn/ui first, WCAG 2.2 AA from 320 to 1440 px in both themes (EdBright default, BProton); light-only per ADR 0012.
- Every content-type or shared-contract change starts with an approved `docs/contract-gaps/` record naming `csrm` and `lms`. The standing gate (D-21) and the CSRM performance budget apply.
- No new runtime dependency without a recorded reason; PDF rendering and XLSX are the expected ones.
- Every phase ships its tests, axe at 320, 375, 768 and 1440 in both themes for the routes it touches, and a repeat of the relevant UAT journey.

## Future Requirements

Deferred by the operator at the v2.0 start (2026-11-26). Tracked, not in this roadmap.

- **COM-03**: Tutors and parents exchange messages that are audited; there is no private Student–Tutor chat (LUAT-045). Deferred: depends on the unsettled messaging-scope-for-minors decision (input §9, decision 7).
- **SCH-06**: Students, Tutors and parents can subscribe to their sessions as a calendar feed (the second half of the input's SCH-03).

## Out of Scope

| Feature | Reason |
|---------|--------|
| Billing: fees, invoices, payments, discounts (LUAT-048, K7) | Usually a separate system; needs a decision and a partner choice. A later milestone, as an integration (input §9, decision 11) |
| Admin impersonation (ADM-01) | Needs Keycloak support and an audit design; not needed for the portal's journeys. Backlog (D-17) |
| Data migration and identity re-link (MIG-01, MIG-02) | Own ETL milestone (D-07) |
| Deployment (DEP-01) | Infrastructure; delivery milestone |
| Dark mode | ADR 0012: light-only |
| Native mobile apps, tutor payroll, online self-booking, message translation | Beyond essential; the responsive web works on phones (CAPABILITY-MATRIX.md, "outside the K list") |
| Live video provider run and captions (audit F2, D5) | v1.0 carry-in, independent of these phases |

## Traceability

Which phases cover which requirements. Filled in by the roadmap (`ROADMAP.md`, 2026-11-26), from input §5 "Covers".

| Requirement | Phase | Status |
|-------------|-------|--------|
| STU-10 | Phase 15 | Pending |
| STU-11 | Phase 15 | Pending |
| STU-12 | Phase 15 | Pending |
| STU-13 | Phase 15 | Pending |
| STU-14 | Phase 15 | Pending |
| STU-15 | Phase 15 | Pending |
| STU-16 | Phase 15 | Pending |
| STU-17 | Phase 15 | Pending |
| ENR-06 | Phase 15 | Pending |
| TUT-06 | Phase 15 | Pending |
| TUT-07 | Phase 15 | Pending |
| QA-06 | Phase 15 | Pending |
| QA-07 | Phase 15 | Pending |
| STU-18 | Phase 16 | Pending |
| STU-19 | Phase 16 | Pending |
| STU-20 | Phase 16 | Pending |
| STU-21 | Phase 16 | Pending |
| STU-22 | Phase 16 | Pending |
| STU-23 | Phase 16 | Pending |
| STU-24 | Phase 16 | Pending |
| STU-25 | Phase 16 | Pending |
| TUT-08 | Phase 17 | Pending |
| TUT-09 | Phase 17 | Pending |
| TUT-10 | Phase 17 | Pending |
| TUT-11 | Phase 17 | Pending |
| TUT-12 | Phase 17 | Pending |
| TUT-13 | Phase 17 | Pending |
| TUT-14 | Phase 17 | Pending |
| NAV-01 | Phase 18 | Pending |
| NAV-02 | Phase 18 | Pending |
| NAV-03 | Phase 18 | Pending |
| NAV-04 | Phase 18 | Pending |
| SCH-01 | Phase 19 | Pending |
| SCH-02 | Phase 19 | Pending |
| SCH-03 | Phase 19 | Pending |
| SCH-04 | Phase 19 | Pending |
| SCH-05 | Phase 19 | Pending |
| FAM-01 | Phase 20 | Pending |
| FAM-02 | Phase 20 | Pending |
| FAM-03 | Phase 20 | Pending |
| FAM-04 | Phase 20 | Pending |
| FAM-05 | Phase 20 | Pending |
| QA-08 | Phase 20 | Pending |
| COM-01 | Phase 21 | Pending |
| COM-02 | Phase 21 | Pending |
| ADM-02 | Phase 22 | Pending |
| AUT-01 | Phase 22 | Pending |
| HWK-01 | Phase 22 | Pending |
| HWK-02 | Phase 22 | Pending |
| ADM-03 | Phase 23 | Pending |
| ENR-07 | Phase 23 | Pending |
| ENR-08 | Phase 23 | Pending |
| ADM-04 | Phase 23 | Pending |
| ADM-05 | Phase 23 | Pending |
| RPT-01 | Phase 24 | Pending |
| RPT-02 | Phase 24 | Pending |
| CUR-01 | Phase 25 | Pending |
| CUR-02 | Phase 25 | Pending |
| CUR-03 | Phase 25 | Pending |
| CUR-04 | Phase 25 | Pending |
| CUR-05 | Phase 25 | Pending |

Deferred at the v2.0 start and not mapped: COM-03 and SCH-06 (see "Future Requirements").

The milestone acceptance criteria (input §10, adjusted for those two deferrals) are milestone-wide checks. They are in `ROADMAP.md`, "Milestone acceptance criteria", and are judged at the milestone audit rather than in one phase.

**Coverage:**
- v2.0 requirements: 61 total
- Mapped to phases: 61 (Phase 15: 13, Phase 16: 8, Phase 17: 7, Phase 18: 4, Phase 19: 5, Phase 20: 6, Phase 21: 2, Phase 22: 4, Phase 23: 5, Phase 24: 2, Phase 25: 5)
- Unmapped: 0

---
*Requirements defined: 2026-11-26*
*Last updated: 2026-11-26 after the v2.0 roadmap (traceability and coverage filled)*
