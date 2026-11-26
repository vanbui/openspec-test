# K–12 tutoring portal: capability matrix

The UAT's area 6 sweep (2026-11-26). It covers each capability a K–12 tutoring business needs (K1–K16 from the brief), plus the capabilities that comparable products commonly offer outside that list.

For each capability, the table gives:
- **Status:** what the LMS has today, from the running app or inferred from code.
- **Classification:** essential, expected or differentiator.
- **Needs:** what it would take to build.
- **Findings:** the findings that cover it.

The competitor evidence, from public pages read 2026-11-26, is at the end.

Key:
- **Status:** Built, Partly, Not built.
- **Classification:**
  - **Essential:** a tutoring business can't run on the portal without it.
  - **Expected:** most competitors have it.
  - **Differentiator:** rare among tutoring products.
- **Needs:**
  - **UI:** `apps/lms` only.
  - **API:** new or changed Strapi operations and catalogue grants.
  - **Datamodel:** new or changed content types in the shared backend. This needs a `docs/contract-gaps/` record naming `csrm` and `lms`, and the operator's approval.

## K list

| # | Capability | Status in the LMS | Evidence | Class | Needs | Findings | v2.0 phase |
|---|---|---|---|---|---|---|---|
| K1 | Parents and guardians: linked parent account, family view of classes, due work, marks and progress; consent; no access to other families | **Not built.** Guardian name, email and phone are strings on LmsLearnerProfile and LmsEnrolment. There is no guardian identity, role or link, and the enrol form makes the parent optional. | `evidence/enrol-form.jpg`, `evidence/profile-student.jpg`; catalogue has 2 roles | Essential | Datamodel (guardian link), API and grants (Parent role and record scope), UI; operator decision reversing D-26 | LUAT-042, LUAT-004, LUAT-003 | 20 |
| K2 | Young learners: no own email (Prep–Year 3), a sign-in a child can manage, reading level and large targets | **Not built.** A learner email is required on the enrol form and on IdamBox User. Sign-in is a Keycloak password. Copy is above a Year 2 reading level, and some targets are 24 px. | `evidence/enrol-young-child-email-required.jpg`, `evidence/student-320-dashboard.jpg` | Differentiator for the sign-in method; essential that a young child can be enrolled at all | Datamodel (shared IdamBox User identity), possibly a new dependency, UI; operator decision | LUAT-043, LUAT-053 | 25 |
| K3 | Year levels Prep–Year 12, more subjects, curriculum or exam alignment (Australian Curriculum, NAPLAN, selective entry, senior exams) | **Partly.** Grade 2–7 only. Maths, GA and English only. 266 knowledge points with strands, tied to subject-levels. No curriculum or exam tags, and "Grade" instead of "Year". | `apps/backend/src/bootstrap/lms-reference-data.json`, `lms-knowledge-point-catalogue.json` (inferred from code); the seed could not build a Year 11 class | Expected for levels and subjects; differentiator for curriculum and selective alignment | Reference data; datamodel for tags | LUAT-039 | 25 |
| K4 | Timetable and sessions: terms, weekly sessions, calendar for Students, Tutors and parents, room or online link, cancellations and make-ups | **Partly.** LmsAcademicPeriod gives terms. LmsClass has a free-text `classDayTime` and a `zoomLink`. There are no sessions, calendar or room. "Meeting link not available" shows for in-person classes. | `evidence/class-page-student.jpg` | Essential | Datamodel (session), API, UI | LUAT-040, LUAT-031 | 19 |
| K5 | Attendance per session, visible to parents, with absence reasons | **Not built** | No entity or route | Essential | Datamodel, API, UI | LUAT-041 | 19 |
| K6 | Enrolment lifecycle: trial lessons, placement or entrance tests, waitlists, term re-enrolment, transfers, withdrawals | **Partly.** There is a public pending lead and approval in the Strapi admin. ENTRANCE tests and exam links exist. There is no reject action, no class placement on approval, no trial, waitlist, re-enrolment, transfer or withdrawal, and a sibling lead is silently lost. | `evidence/enrol-second-sibling-thank-you.jpg`; `apps/backend/src/lms/enrolment/approve.ts` (inferred from code) | Essential | Datamodel, API, UI; operator decision ADM-03 | LUAT-003, LUAT-004, LUAT-005 | 15 (sibling fix), 23 |
| K7 | Billing: fees, packages, term invoices, payments, sibling discounts, statements | **Not built** | n/a | Essential to the business, but usually a separate system | Integration (API, possibly a new dependency) or a separate product; operator decision | LUAT-048 | Out of scope for v2.0 |
| K8 | Communication: announcements, Tutor–family messages, email and in-app notifications, quiet hours for minors | **Partly.** Announcements are authored in the Strapi admin, targeted by class and audience, with no read state. No messages and no notifications. | `evidence/announcement-long.jpg`, `evidence/writing-submitted.jpg` | Essential | Datamodel, API (job runner for sends), UI | LUAT-044, LUAT-045, LUAT-036 | 21 |
| K9 | Homework types beyond writing and tests: worksheet photo or PDF upload, short answer, reading logs | **Not built** (writing homework and online tests only) | `evidence/homework-list.jpg` | Expected | Datamodel, API, UI | LUAT-007 | 22 |
| K10 | Reports to families: term or progress report from marks, attendance and comments, readable or downloadable as PDF | **Not built** | n/a | Expected (essential for many centres) | Datamodel, API, UI, new dependency (PDF) | LUAT-046 | 24 |
| K11 | Tutor workspace: roster, gradebook per class, per-Student view, workload and due-date planning, authoring homework and tests in the web app | **Partly.** There is a marking queue, a marking workspace, test insights and a test preview. There is no roster, gradebook, per-Student view, planning view or web authoring (ADM-02, a known deferral). | `evidence/tutor-class-page.jpg`, `evidence/marking-queue.jpg`, `evidence/test-insights-raw-ids.jpg` | Essential | API and grants, UI; authoring also needs write operations | LUAT-022 to LUAT-026, LUAT-028, LUAT-032, LUAT-033, LUAT-038; ADM-02 | 17, 22 |
| K12 | Admin web portal: LMS administrator role for people, classes, timetable, content, enrolments, exam links, with an audit trail | **Not built in the web app.** Administration stays in the Strapi admin (D-18, D-26; ADM-03 is a known deferral). LmsEventLog records events, with no view. | Catalogue (2 roles); `apps/backend/src/admin/lms/` | Expected | API and grants, UI; operator decision reversing D-26 | ADM-03 (known deferral), LUAT-005, LUAT-049 | 23 |
| K13 | Business oversight: enrolments, retention, attendance rates, outstanding marking, outcomes by class, subject and campus | **Not built.** LmsCampus, LmsEventLog and the attempt and submission data could feed it. | n/a | Expected | API (aggregates), UI | LUAT-047 | 24 |
| K14 | CSV import of Students, families and classes; CSV or XLSX export of rosters, gradebooks and results | **Not built.** OMR import of offline exam answers exists in the Strapi admin. | n/a | Expected | API, UI, possibly a new dependency (XLSX) | LUAT-049 | 23 |
| K15 | Child safety and privacy: minors' data obligations, retention, parental consent for AI on a child's work, audit of who saw what | **Partly.** Record-level scope is strong: every isolation check passed and unpublished marks never reached a Student. There is no consent, no retention policy surfaced, no access view, and no privacy notice on enrolment. | `evidence/isolation-student-two-denied.jpg`, `evidence/enrol-form.jpg` | Essential | Datamodel (consent), API, UI; operator decision | LUAT-001, LUAT-002 | 20 |
| K16 | Engagement: streaks, goals, badges, learning path for younger Students | **Not built.** `LmsLearnerProfile.points` exists but is unused. | n/a | Differentiator | API, UI | LUAT-021 | 25 |

## Capabilities outside the K list that comparable products commonly offer

| Capability | Status | Class | Recommendation |
|---|---|---|---|
| Lesson notes shared with families after each session | Not built | Expected | Fold into sessions (phase 19) and reports (phase 24) |
| Online self-booking of trials and make-ups | Not built | Expected | After timetable (phase 19); candidate for a later milestone |
| Calendar sync (iCal or Google) and video-meeting links per session | Not built (one `zoomLink` per class) | Expected | Phase 19: a session link, plus an iCal feed per Student and Tutor |
| Multi-campus management | Partly (LmsCampus exists; classes and enrolments link to it) | Expected | Use the campus in the admin portal, reports and timetable (phases 19, 23, 24) |
| Tutor payroll and timesheets | Not built | Expected among tutoring systems | Out of scope; derive from sessions and attendance later |
| CRM or lead pipeline for enquiries | Partly (pending enrolment lead only) | Expected | Phase 23: an enquiry status in the enrolment lifecycle |
| Mobile app or installable web app | Not built (responsive web works at 320–1440) | Expected | Out of scope for v2.0; consider an installable web app after notifications |
| Public API and webhooks for integrations (accounting, SMS) | Not built for third parties | Expected | Needed if billing is integrated rather than built; operator decision |
| Translation of family messages | Not built | Differentiator | Later |

## P and N coverage

The intended-product table (P1–P8, N1–N6, K1–K16) with finding IDs is in REPORT.md §3.

## Competitor sources

These are public product pages only, read 2026-11-26; nothing was entered into any site.
- **Y:** a public page covers it.
- **P:** a page covers part of it.
- **–:** no public evidence found. This is not proof that the product lacks it.

Pages that could not be read:
- seesaw.com home and privacy pages (server errors)
- teachworks.com/features (404)
- Education Perfect feature sub-pages (404)

Claims marked "(search summary)" come from a search result rather than a page read.

| Product | K1 | K2 | K3 | K4 | K5 | K6 | K7 | K8 | K9 | K10 | K11 | K12 | K13 | K14 | K15 | K16 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| TutorBird | P | – | – | Y | P | P | P | P | P | P | P | P | P | – | – | – |
| Teachworks | P | – | – | Y | P | P | Y | Y | – | P | P | – | Y | Y | – | – |
| TutorCruncher | P | – | – | Y | P | P | Y | Y | P | Y | P | P | Y | P | Y | – |
| Oases Online | Y | – | – | P | Y | P | P | P | P | Y | P | P | Y | P | – | – |
| Jackrabbit Class | Y | – | – | Y | P | P | Y | – | – | P | P | – | Y | P | – | – |
| Google Classroom | P | – | – | P | – | – | – | P | Y | P | Y | P | P | P | Y | – |
| Seesaw | Y | Y | P | – | – | – | – | Y | Y | P | P | P | – | – | Y | – |
| Compass | Y | – | P | Y | Y | P | P | Y | P | Y | P | P | P | – | P | – |
| Mathletics | P | – | Y | – | – | – | – | P | P | P | P | – | – | – | – | Y |
| Education Perfect | – | – | Y | – | – | – | – | – | P | – | Y | – | P | P | Y | Y |

Sources by capability:

- **K1, parents:**
  - https://oasesonline.com/features/tutoring-schedule/student-progress-report/ (family portal with progress reports and session notes)
  - https://teachworks.com/features/communication (parent accounts with schedule, lessons and invoices)
  - https://help.seesaw.me/hc/en-us/articles/203729445 (search summary: families invited by QR code or email)
  - https://edu.google.com/workspace-for-education/products/classroom/ (guardian email summaries)
- **K2, young learners:** https://help.seesaw.me/hc/en-gb/articles/360045960531 (search summary: class QR code and home learning codes). No tutoring-centre product describes this.
- **K3, curriculum:**
  - https://www.mathletics.com/au/features/ and https://www.mathletics.com/au/for-schools/australian-curriculum/ (Australian Curriculum v9)
  - https://www.educationperfect.com/naplan/ (NAPLAN Years 5, 7 and 9)
  - No product mentions selective-entry or General Ability alignment.
- **K4, timetable:**
  - https://www.tutorbird.com/calendar-attendance/ (calendar, cancellations, make-up credits, meeting links)
  - https://tutorcruncher.com/features/calendar-and-scheduling (recurring lessons, rooms)
  - https://www.jackrabbitclass.com/features/class-management/ (parents book make-ups)
  - https://www.compass.education/features (timetable and term dates)
- **K5, attendance:**
  - https://www.compass.education/features (roll marking; parents enter absences)
  - https://oasesonline.com/features/tutoring-schedule/student-schedules-attendance/
- **K6, enrolment lifecycle:**
  - https://www.jackrabbitclass.com/features/online-registration/
  - https://teachworks.com/features/calendar (class size limits)
  - No product describes the full trial, placement, waitlist and transfer flow publicly.
- **K7, billing:**
  - https://teachworks.com/features/billing and https://teachworks.com/features/integrations (invoices, packages, Stripe, QuickBooks)
  - https://tutorcruncher.com/llms-full.txt (Stripe, Xero, QuickBooks)
  - https://www.jackrabbitclass.com/features/billing-payment-processing/ (recurring tuition, discounts)
- **K8, communication:**
  - https://seesaw.com/family-communication/ (messages, translation, scheduling)
  - https://www.compass.education/compass-features/compass-for-parents/ (SMS, email and push)
  - https://teachworks.com/features/communication (SMS reminders)
- **K9, homework types:**
  - https://www.tutorbird.com/student-portal/ (homework upload)
  - https://seesaw.com/family-communication/ (photo and video portfolio)
  - https://edu.google.com/workspace-for-education/products/classroom/ (practice sets, Read Along)
- **K10, family reports:**
  - https://oasesonline.com/features/tutoring-schedule/student-progress-report/ (PDF, bulk send)
  - https://www.compass.education/features (semester reports)
  - https://tutorcruncher.com/features/calendar-and-scheduling (search summary: lesson report PDFs)
- **K11, Tutor workspace:**
  - https://www.tutorbird.com/calendar-attendance/ (lesson notes)
  - https://edu.google.com/workspace-for-education/products/classroom/ (rubrics, comment banks, bulk grading)
  - https://www.educationperfect.com/ (activity authoring)
- **K12, admin roles and audit:**
  - https://tutorcruncher.com/llms-full.txt (action history)
  - https://www.compass.education/ (role-based access, audit trails)
  - https://www.tutorbird.com/multi-tutor/ (staff access)
- **K13, business reporting:**
  - https://teachworks.com/features/records
  - https://www.jackrabbitclass.com/features/reporting/
  - Oases (75+ reports, on its progress-report page)
- **K14, import and export:**
  - https://teachworks.com/features/records (Excel import and export)
  - https://edu.google.com/workspace-for-education/products/classroom/ (roster sync, grade export)
- **K15, privacy:**
  - https://seesaw.com/family-communication/ (COPPA, FERPA, GDPR)
  - https://edu.google.com/intl/ALL_us/why-google/privacy-security/
  - https://www.educationperfect.com/ (ISO 27001, ST4S)
  - https://tutorcruncher.com/llms-full.txt (GDPR export and erasure)
  - No tutoring-centre product cites the Australian Privacy Act.
- **K16, engagement:**
  - https://www.mathletics.com/au/features/ (certificates, avatars, live challenges)
  - https://www.educationperfect.com/wp-content/uploads/2024/10/ep-anz-au-brochure_0824_HR.pdf (search summary: points and championships)
- **Outside the K list:**
  - self-booking: https://www.jackrabbitclass.com/features/appointments/
  - payroll: https://oasesonline.com/tutoring-accounting-tools/tutor-time-payment/ and https://www.tutorbird.com/multi-tutor/
  - lead forms: https://oasesonline.com/features/tutor-marketing-and-sales-2/tutor-registration-form/
  - multi-branch: https://teachworks.com/features/multiple-branches
  - calendar and video integrations: https://teachworks.com/features/integrations and https://www.tutorbird.com/integrations/
  - mobile apps: https://www.jackrabbitclass.com/jackrabbit-plus/
  - API: https://www.jackrabbitclass.com/features/api/
  - consent forms and conference booking: https://www.compass.education/features

**Reading of the market:**
- **Table stakes among tutoring-centre products:** parent accounts (K1), timetable with cancellations and make-ups (K4), attendance (K5), billing or a billing integration (K7), reminders and announcements (K8), and basic business reports (K13).
- **Gaps across the market:** no product we read combines centre operations with Australian curriculum and selective-entry alignment (K3), young-learner sign-in (K2) and an explicit Australian privacy stance (K15). The LMS's knowledge-point catalogue and AI-assisted marking put it close to that space.
