# LMS product-gap UAT: report

Run 2026-11-26 on the local stack, EdBright theme (BProton spot-checked). Inputs for v2.0: [V2.0-MILESTONE-INPUT.md](V2.0-MILESTONE-INPUT.md). Register: [FINDINGS.md](FINDINGS.md) / [FINDINGS.csv](FINDINGS.csv). Journeys and seed: [JOURNEYS.md](JOURNEYS.md). K–12 sweep: [CAPABILITY-MATRIX.md](CAPABILITY-MATRIX.md). Screenshots: [evidence/](evidence/).

## 1. Summary

**What works.** Today's LMS does what the product page promises at its core:
- Students see only their own classes and work.
- A mark stays hidden until a Tutor publishes it: 13 direct-URL isolation checks found no leak in the page or in any response.
- AI suggestions are advisory and publish is the only release.
- Tests are timed, autosave and auto-submit.
- Marking works on a 375 px phone.
- The visual system is consistent and accessible: no horizontal overflow from 320 to 1440 px, and no axe violations in the hard states tested, in either theme.

**Where it falls short of the intended product.**
- **It is a classroom tool for two roles, not a portal a K–12 tutoring business can run on.** There are no parents, no timetable or sessions, no attendance, no notifications or messaging, no reports to families, no business overview, and no billing.
- **Everyday flows have defects that hurt children and Tutors:**
  - writing drafts don't autosave, and unsaved work is lost silently;
  - a second sibling's enrolment is silently discarded;
  - progress and insights show unnamed or raw-ID topics;
  - tests stay "Open" after they're done;
  - the Tutor has no roster, gradebook or useful queue order.

**Findings:** 57 in total.

| Type | blocker | major | minor | cosmetic | Total |
|---|---:|---:|---:|---:|---:|
| Gap | 0 | 20 | 0 | 0 | 20 |
| Defect | 2 | 2 | 6 | 1 | 11 |
| UX | 0 | 5 | 16 | 0 | 21 |
| Improvement | 0 | 0 | 5 | 0 | 5 |
| **Total** | **2** | **27** | **27** | **1** | **57** |

Known deferrals are not counted again: ADM-01, ADM-02, ADM-03, MIG-01, MIG-02, DEP-01, F2, D1 to D8, and dark mode (ADR 0012). Known issues that still reproduce are referenced in §4.

## 2. Top 15 gaps, by value to Students, Tutors and the business

| # | Finding | Why it matters |
|---|---|---|
| 1 | LUAT-042 No parent or guardian account | Parents pay, book and want to know how their child is going. Every competitor's table stakes (K1). |
| 2 | LUAT-006 Drafts don't autosave; edits lost silently (blocker) | A child loses homework by tapping the menu. |
| 3 | LUAT-003 Second sibling's enrolment silently discarded (blocker) | Lost revenue and a family told "received". |
| 4 | LUAT-040 No timetable or sessions | "Where and when is my class?" has no answer; no cancellations or make-ups (K4). |
| 5 | LUAT-041 No attendance | Core to tutoring operations, family trust and reports (K5). |
| 6 | LUAT-032 / LUAT-033 No roster, gradebook or per-Student view | A Tutor can't see who is behind or follow up a Student (K11, N2). |
| 7 | LUAT-044 No notifications | Due work and published marks go unnoticed; the product's workflow stops at the Tutor (K8, P8). |
| 8 | LUAT-022 Marking queue: no order, columns or filters | Marking 59 items across 3 pages wastes the Tutor's time between lessons (N2). |
| 9 | LUAT-014 / LUAT-023 Topics unnamed in Progress; raw IDs in Insights | The progress and insights features can't be read, so they can't be used (P5). |
| 10 | LUAT-010 Tests say "Open" after submission, no score in lists | Students don't know what is done or how they went (N1). |
| 11 | LUAT-005 / LUAT-004 Enrolment lifecycle and family enrolment form | No reject, no placement, no trial or waitlist; parents can't enrol two children or a child without email (K6). |
| 12 | LUAT-046 No reports to families | Term reports are how centres show value (K10). |
| 13 | LUAT-045 No messaging; Tutors can't announce | Tutors depend on an admin to talk to their class (K8). |
| 14 | LUAT-016 / LUAT-017 Practice doesn't count and has no bank | "Practice by subject with score trends and mastery" (P5) is only half there. |
| 15 | LUAT-001 No consent for AI on a child's work, no retention or access view | Obligations for minors' data and AI use (K15). |

Known deferrals the intended product also depends on:
- **ADM-02 (Tutor authoring):** homework, tests and announcements in the web app.
- **ADM-03 (LMS administrator role):** the K12 admin portal.

## 3. The intended product, built or not

| ID | Capability or quality | Status | Findings |
|---|---|---|---|
| P1 | Enrolment and access | Partly | LUAT-003, LUAT-004, LUAT-005, LUAT-043 |
| P2 | Classes and materials (schedules, PDFs, recordings, announcements) | Partly: PDFs and announcements work; schedules are free text; recordings can't play locally (F2) | LUAT-031, LUAT-034 to LUAT-038, LUAT-040 |
| P3 | Writing homework (prompts, due dates, rubrics, draft and submit) | Built, with defects | LUAT-006, LUAT-008, LUAT-009 |
| P4 | Online tests (timed, autosave, results, analysis, exam links) | Built (exam-link send not run) | LUAT-010 to LUAT-013, LUAT-023, LUAT-024 |
| P5 | Practice and progress (by subject, score trends, topic mastery) | Partly | LUAT-014 to LUAT-020 |
| P6 | AI-assisted marking; Tutor edits, scores and publishes | Built | LUAT-025 to LUAT-027, LUAT-001 |
| P7 | Privacy: own classes, work and published marks only | Built; every check passed | LUAT-002 |
| P8 | Workflow from enrolment to progress | Partly: works end to end, but no notifications and no family leg | LUAT-042, LUAT-044 |
| N1 | Student navigation without help | Partly | LUAT-010, LUAT-029, LUAT-031 |
| N2 | Tutor navigation to work from | Partly | LUAT-022, LUAT-028, LUAT-030, LUAT-032 |
| N3 | Clean and consistent | Partly: visual system consistent; words and terms not | LUAT-050, LUAT-051, LUAT-013 |
| N4 | Says what to do next; no dead ends | Partly | LUAT-006, LUAT-009, LUAT-020, LUAT-026 |
| N5 | Phone and laptop | Built: no overflow 320–1440; marking on a phone works | LUAT-052 |
| N6 | Suits Year 2 to Year 12 | Not built for the youngest | LUAT-043, LUAT-050, LUAT-053 |
| K1 | Parents and guardians | Not built | LUAT-042, LUAT-004 |
| K2 | Young learners | Not built | LUAT-043, LUAT-053 |
| K3 | Year levels, subjects, curriculum | Partly | LUAT-039 |
| K4 | Timetable and sessions | Partly (terms only) | LUAT-040 |
| K5 | Attendance | Not built | LUAT-041 |
| K6 | Enrolment lifecycle | Partly | LUAT-003, LUAT-005 |
| K7 | Billing | Not built | LUAT-048 |
| K8 | Communication | Partly (announcements only) | LUAT-044, LUAT-045 |
| K9 | Homework types | Not built | LUAT-007 |
| K10 | Reports to families | Not built | LUAT-046 |
| K11 | Tutor workspace | Partly | LUAT-022 to LUAT-026, LUAT-032, LUAT-033, LUAT-038; ADM-02 |
| K12 | Admin web portal | Not built (Strapi admin) | ADM-03; LUAT-005, LUAT-049 |
| K13 | Business oversight | Not built | LUAT-047 |
| K14 | Data in and out | Not built | LUAT-049 |
| K15 | Child safety and privacy | Partly (scope strong; consent, retention and access view missing) | LUAT-001, LUAT-002 |
| K16 | Engagement | Not built | LUAT-021 |

## 4. What v1.1 fixed and what still reproduces

The 2026-11-25 review scored 15/24 and the Phase 14 re-run scored 21/24, but the implementing session ran both. This independent check agrees on the visual system and accessibility. It finds the usability score generous against the intended product, because of LUAT-006, LUAT-010, LUAT-014, LUAT-022 and LUAT-023, none of which the review's pillars weighed.

| Item | v1.1 claim | This UAT |
|---|---|---|
| UX-01 Tutor dead ends on class pages | Fixed | Fixed: no "not enrolled" text; items render as labelled non-links (see LUAT-038 for what the Tutor still can't open) |
| UX-02 Branded error and exam-link pages | Fixed | Fixed: branded refusal pages |
| UX-03 Typography and PageHeader | Fixed | Consistent on every page seen |
| UX-04 Form primitives | Fixed | Fixed: enrol form errors are inline and accessible |
| UX-05 Marking workspace on phones | Fixed | Fixed: full mark and publish at 375 px |
| UX-06 Actionable dashboards | Fixed (narrower readings P13-01, P13-02) | Works; mislabelled counts (LUAT-030); Next up capped (LUAT-031) |
| UX-07 Lists with status and due dates | Fixed | Partly: homework has status; tests (LUAT-010) and class items (LUAT-034) don't |
| UX-08 State panels | Fixed | Consistent refused, empty and loading states |
| UX-09 Wayfinding | Fixed | Drawer and breadcrumbs work; RR-02 still reproduces |
| UX-10 Copy | Mostly closed | Still reproduces: LUAT-050, LUAT-051, RR-01, RR-03 |
| UX-11 PDF toolbar | Fixed | Fixed: compact toolbar; 80-page PDF opens in about 2.3 s |
| UX-12 Public frames | Fixed | Fixed |
| UX-13 Target sizes | Fixed | Meets 24 px; young-learner sizing is LUAT-053 |
| UX-14 Style guard | Fixed | Not observable in UAT |
| UX-15 Dark mode | Closed by decision (ADR 0012) | Not re-checked |
| RR-01 UTC on test introduction and exam-link expiry | Open | **Still reproduces** on the test introduction; also new on Progress (LUAT-019, LUAT-015). Exam-link expiry not seen (no link sent). |
| RR-02 Breadcrumb "Class" instead of the class name | Open | **Still reproduces** (material, announcement) |
| RR-03 System-voiced empty copy | Open | **Still reproduces** ("No module description has been provided.") |
| RR-04 Criteria card spacing on phones | Open | Not checked |
| RR-05 Flaky specs | Open | Not run (automated suites out of scope) |
| P10-14 Exam-link uniform refusal | Accepted | Still in place; distinct expired and used states remain unavailable |

**Deferred v1.0 UAT (09-UAT.md) observed here** (details in JOURNEYS.md, area 9):
- **Passed:** J1, J2, J3 and 7.2 to 7.5 (on the deterministic provider).
- **Passed with defects:** 7.6 (LUAT-023, LUAT-024).
- **Partly passed:** J5 and 7.1.
- **Not run:** J4, J6 formally, 7.7, 7.8, and 8.6 to 8.9.

## 5. Dashboards and progress: inventory and metrics proposal

**Widget inventory.** "Match" means the numbers matched the seed plus the records created in the run.

| Screen | Widget | Question it answers | Match | Links to list | Helps act |
|---|---|---|---|---|---|
| Student dashboard | Next up (6 items) | What should I do now? | Yes (overdue recount, draft letter, open tests, not started, feedback ready) | Each item opens its page | Yes; but capped, so announcements are dropped (LUAT-031) |
| Student dashboard | Your classes | Which classes am I in? | Yes, but a past-term class is unlabelled | Class pages | Weak: no next session |
| Tutor dashboard | To mark per class | Where is my marking? | Counts match (1, 32, 6, 19) but include marked-unpublished work; header says "awaiting publish" (LUAT-030) | Marking filtered by class | Partly |
| Tutor dashboard | Your classes | Which classes do I teach? | Yes | Class pages | Weak: no roster |
| Marking | Submitted / Awaiting publish / Published tiles | How much is left? | 59 / 59 / 0, then 1 published after the run | "Show in queue" | No: tiles repeat one number |
| Progress | Subject and level statistics | How am I doing in my latest subject? | Yes (Maths Grade 5: 5 attempts, 44%) | No | Little |
| Progress | Score trend and attempts table | Am I improving? | Yes, but mixes subjects (LUAT-015) | No link to each test | No |
| Progress and Mastery | Knowledge-point evidence | Which topics do I know? | Counts right, names missing (LUAT-014) | No | No |
| Test Insights | Score statistics | How did the class do? | Yes (17 attempts, 72.94%, 20–100%) | No | Partly |
| Test Insights | Knowledge-point cohort table | What should I reteach? | Raw IDs (LUAT-023) | No | No |

**Proposed metrics.** "Data today" says whether today's data supports each metric, or what is missing.

| Audience | Metric | Data today |
|---|---|---|
| Student | Due this week and overdue (homework and tests) | Yes (dueDate, submissions, attempts) |
| Student | Came back: marks and feedback published in the last 14 days | Yes (releasedAt) |
| Student | Next class: date, time, room or link | Missing: sessions (LUAT-040) |
| Student | Average per subject this term, with trend | Yes (attempts by subject-level); add practice (LUAT-016) |
| Student | Three weakest topics, with a practise button | Yes once names are returned (LUAT-014) |
| Student | Practice streak (days practised) | Yes (LmsQuestionAttempt.attemptedAt) |
| Tutor | To mark / Ready to publish per class, and oldest waiting (days) | Yes (submissions); split counts in the API |
| Tutor | Marking turnaround (submitted to published, median) | Yes (submittedAt, releasedAt) |
| Tutor | Missing submissions per homework | Yes with a roster read (LUAT-032) |
| Tutor | Class test mean and distribution; topics to reteach | Yes (attempts, knowledge-point cohort) |
| Tutor | Students at risk: low scores, missing work, absences | Partly: attendance missing (LUAT-041) |
| Parent | Per child: due and overdue, new marks, upcoming sessions, attendance, progress by subject | Partly: no parent link (LUAT-042), sessions or attendance |
| Parent | Term report | Missing (LUAT-046) |
| Business owner | Active Students by campus, class, subject and year | Yes (class membership, campus) |
| Business owner | Enrolment pipeline: pending, approved, rejected, time to approve | Partly: approve only, createdAt available; reject missing (LUAT-005) |
| Business owner | Retention term to term | Missing: membership has no history per academic period |
| Business owner | Attendance rate | Missing (LUAT-041) |
| Business owner | Outstanding marking and turnaround by Tutor | Yes |
| Business owner | Outcomes by class, subject and campus | Yes (attempts, published marks) |
| Business owner | Fill rate against capacity | Missing: class capacity |
| Business owner | Revenue, debtors | Missing: billing (LUAT-048, out of scope) |

## 6. Proposed navigation

**How often each item was needed in the journeys:**
- Every visit: Dashboard.
- Most: Homework, Online tests, Marking.
- Occasionally: My Classes, Practice, Progress.
- Once: Profile.

**Principles:**
- Few items with plain names.
- "To do" before "where it lives".
- Class-first and Student-first ways in for Tutors.
- Profile goes into the account menu.

**Student, Years 4–12:**

| Section | Item | Description |
|---|---|---|
| Home | Home | Next class, due this week, came back, news |
| Work | To do | Homework and tests, grouped Overdue, This week, Later; each opens the one writing or test page (replaces Homework and Online tests) |
| Work | Results | Every published mark and test result, newest first, with feedback (new) |
| Learn | My classes | Class: overview and schedule, materials and recordings, announcements |
| Learn | Practice | By subject and topic; due review count |
| Learn | Progress | One page per subject: trend, strongest and weakest topics (merges Progress and Mastery) |
| Account menu | Profile, sign out | Moved from the main navigation |

**Student, Prep–Year 3:** a Home of large tiles ("My work", "Practice", "My stars") with the next class on Home. No more than four destinations, and icons with words.

**Tutor:**

| Section | Item | Description |
|---|---|---|
| Today | Home | Today's sessions, to mark, ready to publish, Students to follow up |
| Marking | Marking | Tabs: To mark, Ready to publish, Published; sortable and filterable by class, homework and Student |
| Teach | Classes | Class: Roster and attendance, Work and gradebook, Tests and insights, Materials and announcements |
| Teach | Students | Search; Student page with all work, results, trend and notes (new) |
| Teach | Tests | All tests for my classes: preview, insights (moves out of class module cards) |
| Create (after ADM-02) | New homework, test, announcement | Web authoring |
| Account menu | Profile, sign out | |

**Parent (future):**

| Item | Description |
|---|---|
| Home | Per child: next session, due and overdue, new marks, messages |
| Child switcher | Header control for families with several children |
| Timetable | Sessions, cancellations, make-ups |
| Work and results | Read-only view of due work and published marks |
| Progress and reports | Trend by subject, term reports (PDF) |
| Attendance | Sessions attended, absences with reasons |
| Messages | With the child's Tutors and the centre |
| Account | Contact details, consents, linked children; billing link if integrated |

**Admin (future, ADM-03):**

| Item | Description |
|---|---|
| Home | Business dashboard (§5) |
| Enrolments | Pipeline: enquiry, trial or placement, offer, placed, waitlist, withdrawn |
| People | Students, families, Tutors |
| Classes and timetable | Classes, sessions, rooms, capacity |
| Content | Homework, tests, materials, announcements (until Tutors author) |
| Exam links | Assign, send, revoke |
| Reports | Term reports, attendance, outcomes |
| Data | Import and export |
| Settings and audit | Roles, consents, retention, access log |

**What moves, merges or goes:**
- Homework and Online tests merge into To do, with Results added.
- Progress and Mastery merge.
- Result and Analysis merge.
- Insights and Preview move from class module cards to Tutor Tests.
- Profile moves to the account menu.
- Dashboard is renamed Home.

## 7. Operator decisions

These are ordered by how much they block v2.0 planning.

| # | Decision | Options | Recommendation |
|---|---|---|---|
| 1 | Parent role and how it links to Students. Reverses D-26 ("exactly two roles"). | (a) A Parent role, many-to-many to Students, read-only family views with record scope by link. (b) Parents use the child's login. (c) Defer. | (a). Option (b) breaks privacy and audit. |
| 2 | Admin web portal versus Strapi admin. Reverses D-18 and D-26 (ADM-03). | (a) An LMS Administrator role in the web app for enrolments, people, classes, timetable and reports, keeping Strapi admin for content until ADM-02. (b) Everything in the web app. (c) Stay in Strapi admin. | (a), then retire Strapi admin authoring with ADM-02. |
| 3 | Billing in or out of the portal | (a) Out of v2.0; integrate later with a payments or accounting system. (b) Build invoices in the portal. | (a). The portal stays the source of enrolment and attendance. |
| 4 | Sign-in for children without email | (a) Managed child accounts (username, parent or centre held) in Keycloak. (b) Picture or QR sign-in. (c) Child uses the parent's email. | (a) in v2.0, (b) later. Option (c) collides with sibling and username rules (LUAT-003, LUAT-005). |
| 5 | AI on minors' work and parental consent | (a) Consent captured at enrolment; AI requests blocked without it. (b) Centre-level notice only. | (a), with a clear default for existing learners. |
| 6 | Amending a published mark (D-14) | (a) Amend as a new published version with a note to the Student. (b) Keep Reset only. | (a); publish stays the only release. |
| 7 | Shared-contract changes for phase 15 and 16: progress and insights responses with topic names, test list with own attempt status, queue sort and filters (P13-01) | Approve one contract-gap batch naming `csrm` and `lms`, or defer | Approve: small, additive response changes. |
| 8 | New sign-in personas for UAT (`docs/contract-gaps/lms-domain-seeds-people.md`) | Add a Year 2 Student, a Year 11 Student, a second Tutor per class, a parent with two children, and a brand-new Student | Add them with phase 20, when the Parent role exists. |
| 9 | Messaging scope for minors | (a) Tutor and parent messages only; Students get announcements. (b) Student and Tutor chat as well. | (a), with audit and quiet hours. |
| 10 | Duplicate rule for public enrolment leads | By learner (name plus date of birth) per campus, or by contact email | By learner (fixes LUAT-003). |
| 11 | Year naming and range | Rename "Grade" to "Year"; add Prep–Year 12 and subjects | Yes; reference-data change with a contract-gap record. |
| 12 | Whether v2.0 waits for the v1.1 audit and the deferred v1.0 UAT | Wait, or plan in parallel | Run the v1.1 milestone audit and the remaining deferred UAT tests (J4, J6, 7.7, 7.8, 8.6 to 8.9) before phase 15 closes; planning can start now. |

## 8. Operator checks

| Check | Why not done | Steps |
|---|---|---|
| Enrolment approval to first sign-in in Strapi admin | No admin login documented in the repository | Sign in to `http://localhost:1337/admin`. Open LMS Enrolment "Oscar Lindqvist" and choose Approve, then Confirm. Check that the password email arrives in Mailpit. Add Oscar to a class's Students. Sign in as Oscar. Time each step. Also confirm there is no Reject action. |
| Exam link: send, redeem, reuse a used link, an expired link, another Student's link; "valid until" in UTC (RR-01) | Strapi uses the `sendmail` provider; the brief forbids a real mailbox | Run Mailpit and configure the stub mail. In Strapi admin open LMS test assignments for "UAT2: Maths Grade 5 placement test", assign a Student and send. Open the link twice, after expiry, and as another person. |
| A brand-new Student with nothing (empty states) and the isolated fixtures (`no-enrolment`, `tutor-student`) | Only four sign-in personas exist in the dev identity chooser | Use the test runtime fixtures, or add a persona (decision 8). |
| Test player in BProton | Avoided creating another attempt | Restart the LMS with `IDAMBOX_LMS_THEME=bproton`; start "UAT2: Reading comprehension check" as Student One. |
| Recording playback and captions | No video provider configured (F2, D5) | One live tus/Vimeo run per audit F2. |
| AI suggestion quality | No live provider configured; deterministic output only | 7.7 in 09-UAT.md with the configured AI provider (5 requests at most). |
| Network error state | Not triggered | Stop Strapi while a Student page is open; reload. |
| RR-04 criteria card spacing on phones | Not checked | Open a homework with a four-criterion rubric at 375 px. |

## 9. Run facts

- **Date:** 2026-11-26.
- **Branch:** the branch checked out at the start; it was never switched.
- **Commits:**
  - starting commit: `49b48080`
  - this run's commits: `7a358783`, `94aeb4da`, `32cd362b`, `872cb96e`, and the final deliverables commit (see `git log 49b48080..HEAD`)
  - identity: the repository's configured user
- **Strapi (port 1337):**
  - It was already running from this repository, started outside the run. It was stopped by PID for the backup and restarted from the `strapi` launch configuration.
  - It runs with the LMS on and both seed flags, as the startup log confirms.
  - Keycloak provisioning is off, and the development identity bridge is on.
  - Mail provider: `sendmail`, so no mail was triggered.
- **LMS web app (port 3001):**
  - Started from the shell with `IDAMBOX_LMS_THEME=edbright`, because the local environment file builds BProton.
  - Restarted once with `bproton` for the spot check, then back to EdBright.
- **Database backup:** `apps/backend/.tmp/data.pre-lms-uat.db`, taken before any write. Integrity: ok.
- **Seed:** `apps/backend/src/bootstrap/seed-lms-uat2-term.ts`, behind `IDAMBOX_SEED_LMS_UAT=true`. Its focused test is `apps/backend/tests/lms-uat2-term.unit.test.ts`: 5/5 passed, backend typecheck clean. A second boot created nothing.
  - **Rebuild:** restore the backup, set `IDAMBOX_APP_LMS_ENABLED`, `IDAMBOX_SEED_LMS` and `IDAMBOX_SEED_LMS_UAT` to `true`, and boot Strapi (JOURNEYS.md, "Seed").
- **AI requests:** 0 live (no live provider configured); 2 on the deterministic provider.
- **Records created through the product:** listed in JOURNEYS.md, "Records created through the product".
- **Left running:**
  - Strapi and the LMS, so the operator can look at the records.
  - Strapi was started from the `strapi` launch configuration and the LMS from a background shell; either may stop when this run's session ends. Restart them with the launch configurations.
- **Cleanup:** the untracked `apps/lms/AGENTS.md` and `apps/lms/CLAUDE.md` written by `next dev` were deleted at the end, and not committed.
- **Brief accuracy:** the brief's baseline says the UAT seed adds a writing homework, an essay and two tests. It also adds two campuses, a pending enrolment lead, a Class A announcement and a PDF material. This does not change the findings.
