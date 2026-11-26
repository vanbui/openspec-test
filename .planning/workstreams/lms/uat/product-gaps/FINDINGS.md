# LMS product-gap UAT: findings register

Run 2026-11-26, EdBright theme unless stated. 57 findings, grouped by area, most severe first within each area. Evidence paths are relative to this folder. "Inferred from code" marks anything not observed in the running app. Known issues that still reproduce (RR-01, RR-02, RR-03, the exam-link uniform refusal) are referenced, not logged again; see REPORT.md §4.

| Type | blocker | major | minor | cosmetic | Total |
|---|---:|---:|---:|---:|---:|
| Gap | 0 | 20 | 0 | 0 | 20 |
| Defect | 2 | 2 | 6 | 1 | 11 |
| UX | 0 | 5 | 16 | 0 | 21 |
| Improvement | 0 | 0 | 5 | 0 | 5 |
| **Total** | 2 | 27 | 27 | 1 | **57** |

## Security and privacy

### LUAT-001: No parental consent for AI marking of a child's work, no retention rules, no "who saw what" view

- **Type:** Gap · **Severity:** major · **Area:** security and privacy · **Intent:** K15, P6, R4
- **Actors:** Admin, Parent · **Route:** `/marking/[submissionId], /enrol` · **Theme:** EdBright
- **Steps:** Enrol a learner at /enrol; as Tutor One request AI suggestions on a Student's essay.
- **Expected:** A guardian consents (or not) to AI-assisted marking of a minor's work at enrolment; the centre can see and set retention; an access history per learner exists.
- **Actual:** The enrolment form has no consent or privacy notice; "Request AI suggestions" is always offered; the data model has no consent field (LmsLearnerProfile, LmsEnrolment). LmsEventLog records events but there is no view of it.
- **Evidence:** evidence/enrol-form.jpg; evidence/ai-suggestions.jpg; inferred from code: docs/references/idambox-datamodel.jdl (no consent entity)
- **Recommendation:** Record guardian consent (AI marking, media, communication) per learner; gate AI requests on it; show the centre a per-learner access and event history; publish a retention policy aligned with the Australian Privacy Act and child-safe standards.
- **Impact:** datamodel (contract-gap record naming csrm and lms); API; operator decision: consent model and retention periods
- **Related:** D-14, D4
- **Proposed phase:** 20 Parents, families and consent

### LUAT-002: Refused pages answer HTTP 200 with an "unavailable" panel

- **Type:** Improvement · **Severity:** minor · **Area:** security and privacy · **Intent:** P7
- **Actors:** Student Two, Tutor Analyst, Student One · **Route:** `/submissions/[id], /tests/[id]/insights, /marking` · **Theme:** EdBright
- **Steps:** As Student Two open Student One's submission by URL; as Tutor Analyst open insights for a Tutor One-only class; as Student One open /marking.
- **Expected:** Permission denied or not found, ideally with a 403/404 status so monitoring and crawlers see a refusal.
- **Actual:** Every refusal rendered correctly with no record data in the page or any response (pass), but the document status was 200 in all 13 checks.
- **Evidence:** evidence/isolation-student-two-denied.jpg; evidence/isolation-tutor-analyst-denied.jpg; evidence/isolation-student-marking-denied.jpg; apps/lms/.tmp/audit/uat-product-gaps/a5-isolation.json
- **Recommendation:** Return 404 (or 403) from refused server-rendered routes while keeping the uniform message.
- **Impact:** UI only
- **Related:** UIX-03, UIX-07
- **Proposed phase:** 15 Fix what is there

## Enrolment

### LUAT-003: A second sibling's enrolment is silently discarded when the family uses one email

- **Type:** Defect · **Severity:** blocker · **Area:** enrolment · **Intent:** P1, K1, K6
- **Actors:** Parent (public) · **Route:** `/enrol` · **Theme:** EdBright
- **Steps:** At /enrol submit Oscar Lindqvist, then Freya Lindqvist, both with the parent's email and the North campus.
- **Expected:** Two pending enrolments, one per child.
- **Actual:** Both submissions showed "Thank you, your enrolment has been received", but only Oscar's record exists. createPendingEnrolment returns early when a PENDING enrolment with the same contact email and campus exists, without telling the family.
- **Evidence:** evidence/enrol-second-sibling-thank-you.jpg; database: lms_enrolments has Oscar Lindqvist only; inferred from code: apps/backend/src/lms/enrolment/pending.ts
- **Recommendation:** Treat the learner (name plus date of birth) as the duplicate key, not the contact email; support several learners per family submission; never show success for a discarded lead.
- **Impact:** API; operator decision: duplicate rule for leads
- **Related:** ENR-01, D-23
- **Proposed phase:** 15 Fix what is there

### LUAT-004: Enrolment form fits an adult learner, not a family: one learner per form, learner email required, parent optional, no age or year level

- **Type:** Gap · **Severity:** major · **Area:** enrolment · **Intent:** P1, K1, K2, K6, K15
- **Actors:** Parent (public) · **Route:** `/enrol` · **Theme:** EdBright
- **Steps:** Open /enrol; try to enrol Pip Ngata (Year 1, no email of their own) with only the parent's email.
- **Expected:** A parent enrols one or more children, gives each child's date of birth, year level, school and subjects, gives consent, and is the contact.
- **Actual:** The learner's email is required ("Enter a valid email address"), parent fields are optional, there is no date of birth, year level, school, subject or class choice, and no consent or privacy notice.
- **Evidence:** evidence/enrol-form.jpg; evidence/enrol-young-child-email-required.jpg
- **Recommendation:** Redesign enrolment as a family form: parent first (required), then one or more children with date of birth, year level, school, subjects, preferred class or session, and consents.
- **Impact:** UI; API; datamodel (LmsEnrolment fields, contract-gap record naming csrm and lms)
- **Related:** ENR-01, D-16, D-23
- **Proposed phase:** 20 Parents, families and consent

### LUAT-005: Enrolment lifecycle stops at "approve": no reject, no class placement, no trial, placement test, waitlist, re-enrolment, transfer or withdrawal

- **Type:** Gap · **Severity:** major · **Area:** enrolment · **Intent:** R1, P1, K6
- **Actors:** Admin · **Route:** `Strapi admin, LmsEnrolment` · **Theme:** n/a
- **Steps:** Follow a pending enrolment to the Student's first sign-in (inferred from code; no admin login is documented).
- **Expected:** The front desk approves or declines, places the learner in a class or on a waitlist, books a trial or placement test, and later re-enrols, transfers or withdraws them.
- **Actual:** The admin panel offers only "Approve this enrolment" (no reject action, although REJECTED exists in the enum). Approval provisions the identity with the email as username (a shared family email collides: "needs administrator resolution") and places the learner in no class; the admin must then edit the class's Students in the content manager. No trial, placement, waitlist, re-enrolment, transfer or withdrawal exists.
- **Evidence:** inferred from code: apps/backend/src/admin/lms/approval-panel.tsx, apps/backend/src/admin/lms/decisions.ts, apps/backend/src/lms/enrolment/approve.ts
- **Recommendation:** Model the lifecycle: enquiry, trial or placement test (the ENTRANCE test type and exam links exist), offer, placement in class, waitlist, active, transferred, withdrawn, re-enrolled each term; add reject with a reason and a family notice.
- **Impact:** datamodel (contract-gap record naming csrm and lms); API; UI; operator decision: ADM-03 web portal versus Strapi admin (D-18, D-26)
- **Related:** ENR-02, ADM-03, D-26
- **Proposed phase:** 23 Admin web portal and enrolment lifecycle

## Writing homework

### LUAT-006: Writing drafts do not autosave; unsaved edits are lost without warning when a Student clicks away

- **Type:** Defect · **Severity:** blocker · **Area:** writing homework · **Intent:** P3, N4, N5
- **Actors:** Student One · **Route:** `/submissions/[id], /homework/[id]` · **Theme:** EdBright
- **Steps:** Open the draft "Persuasive letter", type a sentence, click "Homework" in the navigation, return.
- **Expected:** Work is saved as the child types; at worst, leaving with unsaved work asks first.
- **Actual:** The typed sentence was gone and no prompt appeared. The page only says "Save your draft before leaving. Unsaved edits may be lost". Leaving an untouched new-homework editor raised a browser "leave page" prompt instead, so the guard is inconsistent. The online test player does autosave.
- **Evidence:** evidence/draft-editor.jpg; evidence/new-homework-inline-editor.jpg; JOURNEYS.md area 2
- **Recommendation:** Autosave drafts (debounced, with a visible "Saved" state) through the existing update operation, and guard in-app navigation as well as unload when anything is unsaved.
- **Impact:** UI only
- **Related:** STU-02, UIX-15
- **Proposed phase:** 15 Fix what is there

### LUAT-007: Writing is the only homework type: no worksheet photo or PDF upload, short answer or reading log

- **Type:** Gap · **Severity:** major · **Area:** writing homework · **Intent:** K9, P3
- **Actors:** Student, Tutor · **Route:** `/homework` · **Theme:** EdBright
- **Steps:** Look for a way to hand in a photographed worksheet or log reading.
- **Expected:** Tutoring homework includes handwritten worksheets (photo or PDF), short answers and reading logs.
- **Actual:** Homework lists writing homework only; the data model has LmsWritingHomework and online tests, nothing else.
- **Evidence:** evidence/homework-list.jpg; inferred from code: docs/references/idambox-datamodel.jdl
- **Recommendation:** Add a general homework type with attachments (camera upload on phones), short-answer items and reading logs, marked through the same publish gate.
- **Impact:** datamodel (contract-gap record naming csrm and lms); API; UI
- **Related:** ADM-02
- **Proposed phase:** 22 Tutor authoring and homework types

### LUAT-008: Rubric hidden behind a link on the homework page; no total marks; "1 points"

- **Type:** UX · **Severity:** minor · **Area:** writing homework · **Intent:** P3, N1
- **Actors:** Student One · **Route:** `/homework/[id]` · **Theme:** EdBright
- **Steps:** Open "Persuasive letter"; look for how it will be marked.
- **Expected:** Criteria and total marks visible next to the prompt before writing.
- **Actual:** "Writing criteria" is a collapsed link; once opened it lists tiers but no total ("out of 13"); tier text reads "1 points".
- **Evidence:** evidence/homework-detail-criteria-collapsed.jpg; evidence/homework-criteria-open.jpg
- **Recommendation:** Show the criteria open beside the prompt with the total available, in child-friendly wording; fix the plural.
- **Impact:** UI only
- **Related:** STU-01, RR-04
- **Proposed phase:** 16 Student clarity

### LUAT-009: Two different places to write: inline editor for a new homework, separate submission page for a draft

- **Type:** UX · **Severity:** minor · **Area:** writing homework · **Intent:** N4, N3
- **Actors:** Student One · **Route:** `/homework/[id], /submissions/[id]` · **Theme:** EdBright
- **Steps:** Open a not-started homework, then a homework with a draft.
- **Expected:** One writing page whatever the state.
- **Actual:** A new homework shows the editor on the homework page ("Editing — changes not saved" before any typing); a draft needs "View your draft", which opens /submissions/[id] with the prompt repeated.
- **Evidence:** evidence/new-homework-inline-editor.jpg; evidence/draft-editor.jpg
- **Recommendation:** One "Write" view per homework that loads the draft if there is one; status text only after a change.
- **Impact:** UI only
- **Related:** STU-02
- **Proposed phase:** 16 Student clarity

## Online tests

### LUAT-010: Test lists and dashboards say "Open" for a test already submitted or in progress, and never show the score

- **Type:** UX · **Severity:** major · **Area:** online tests · **Intent:** N1, P4
- **Actors:** Student One, Student Two · **Route:** `/tests, /dashboard` · **Theme:** EdBright
- **Steps:** Submit "Week 8 quiz" (score 60); open /tests and the dashboard. As Student Two (a timed test in progress) open the dashboard.
- **Expected:** Each test shows Not started, In progress, Submitted with the score, or Missed, and links to the result.
- **Actual:** "Week 8 quiz" still reads Open; closed tests read Closed with no score; Student Two's in-progress timed test reads Open. The introduction says only "Start / Resume test".
- **Evidence:** evidence/tests-list.jpg; evidence/student-two-dashboard.jpg; evidence/test-intro-utc.jpg
- **Recommendation:** Return the caller's attempt status and score with the test list and show them in lists, dashboards and the introduction.
- **Impact:** API (list operation adds own attempt state; shared contract, so a contract-gap record naming csrm and lms)
- **Related:** P13-04, STU-04, STU-05
- **Proposed phase:** 16 Student clarity

### LUAT-011: Result page: score without "out of", server-voiced copy, no visual right/wrong, Result and Analysis nearly duplicate

- **Type:** UX · **Severity:** minor · **Area:** online tests · **Intent:** P4, N6
- **Actors:** Student One · **Route:** `/tests/[id]/result, /tests/[id]/analysis` · **Theme:** EdBright
- **Steps:** Submit a test and read Result, then Analysis.
- **Expected:** A child sees "3 out of 5", which answers were right, why, and what to practise.
- **Actual:** "Submitted · Score: 60"; "These are the marks supplied by the server. Missing marks are shown as Not provided."; options are a plain numbered list with "Selected:" and "Correct options:" lines; explanations and topics appear only on Analysis, which repeats the rest.
- **Evidence:** evidence/test-result.jpg; evidence/test-analysis.jpg
- **Recommendation:** Merge Result and Analysis into one page: score as "3 of 5 (60%)", ticks and crosses on options, explanation under each question, topics to practise, and a "Practise these" button.
- **Impact:** UI only
- **Related:** STU-05, UX-10
- **Proposed phase:** 16 Student clarity

### LUAT-012: Timed test warns "Five minutes or less remaining" from the start of a 2-minute test and does not say time ran out

- **Type:** UX · **Severity:** minor · **Area:** online tests · **Intent:** P4, N6
- **Actors:** Student One · **Route:** `/tests/[id]` · **Theme:** EdBright
- **Steps:** Start "Timed check – Multiplication facts" (2 minutes), answer one question and wait.
- **Expected:** Warnings that fit the length; after expiry, "Time ran out, your answers were submitted".
- **Actual:** "Five minutes or less remaining." showed at 01:57. Auto-submit worked and the result opened with "Submitted · Score: 0" and no mention of time.
- **Evidence:** evidence/timed-test-running.jpg; evidence/timed-test-expired-result.jpg
- **Recommendation:** Scale warnings to the duration; label auto-submitted attempts.
- **Impact:** UI only
- **Related:** STU-04
- **Proposed phase:** 16 Student clarity

### LUAT-013: Tests list jargon and gaps: "Online test · Module test", "Online test … This test is taken offline", no class, mixed order

- **Type:** UX · **Severity:** minor · **Area:** online tests · **Intent:** N3, N6, N1
- **Actors:** Student One · **Route:** `/tests` · **Theme:** EdBright
- **Steps:** Open /tests.
- **Expected:** Plain labels, the class, and order by what is due.
- **Actual:** Every card says "Online test · Module test"; an offline item says "Online test · Module test / Offline / This test is taken offline"; no class name; open, closed and upcoming are interleaved.
- **Evidence:** evidence/tests-list.jpg
- **Recommendation:** Group by To do, Upcoming and Done; show the class; drop internal type names.
- **Impact:** UI only
- **Related:** UIX-11
- **Proposed phase:** 16 Student clarity

## Practice and progress

### LUAT-014: Progress and Mastery list "Knowledge point 1 … 21" with no topic names

- **Type:** Defect · **Severity:** major · **Area:** practice and progress · **Intent:** P5, N1, N6
- **Actors:** Student One · **Route:** `/progress, /progress/mastery` · **Theme:** EdBright
- **Steps:** Open Progress, then Mastery.
- **Expected:** Named topics ("Fractions", "Decimals") with mastery.
- **Actual:** All 21 rows read "Knowledge point N — x%"; the same topics are named on test Analysis ("G5-M-07 · Decimals"), so the names exist but the progress read does not carry them.
- **Evidence:** evidence/progress-unnamed-knowledge-points.jpg; evidence/test-analysis.jpg
- **Recommendation:** Return knowledge-point titles and codes with the mastery aggregate and show them grouped by subject and strand.
- **Impact:** API (response shape; shared contract, so a contract-gap record naming csrm and lms)
- **Related:** UIX-12, STU-07
- **Proposed phase:** 15 Fix what is there

### LUAT-015: Score trend mixes subjects with no labels while the statistics card covers only the latest subject

- **Type:** UX · **Severity:** major · **Area:** practice and progress · **Intent:** P5, N1
- **Actors:** Student One · **Route:** `/progress` · **Theme:** EdBright
- **Steps:** Open Progress with Maths and English results.
- **Expected:** A trend per subject, with test names, in local time.
- **Actual:** One line joins 8 attempts from Maths Grade 5, English Grade 4 and Class A with no subject or test name; the card says Maths Grade 5, 5 attempts, 44%; axis labels are "17 Oct 2026, 6:00 am UTC".
- **Evidence:** evidence/progress-trend.jpg
- **Recommendation:** Default to one series per subject (or a subject switch), label points with the test name, use local dates, and match the card to the chart.
- **Impact:** UI only
- **Related:** UIX-12, P13-16, RR-01
- **Proposed phase:** 16 Student clarity

### LUAT-016: Practice answers do not count towards Progress or Mastery

- **Type:** Gap · **Severity:** major · **Area:** practice and progress · **Intent:** P5
- **Actors:** Student One · **Route:** `/practice/[subjectId], /progress` · **Theme:** EdBright
- **Steps:** Answer two practice questions, then open Progress and Mastery.
- **Expected:** Practice by subject feeds score trends and topic mastery (product page).
- **Actual:** Progress reads only submitted module-test attempts; the two practice answers appear nowhere.
- **Evidence:** evidence/progress-trend.jpg; inferred from code: apps/backend/src/lms/progress/aggregates.ts (attempts only)
- **Recommendation:** Include practice attempts (LmsQuestionAttempt, already linked to knowledge points) in mastery, and show practice streaks separately from test scores.
- **Impact:** API
- **Related:** STU-06, STU-07
- **Proposed phase:** 16 Student clarity

### LUAT-017: Practice has no question bank by subject: it fills only from "Add questions to practice" after a test

- **Type:** Gap · **Severity:** major · **Area:** practice and progress · **Intent:** P5, N4
- **Actors:** Student One · **Route:** `/practice` · **Theme:** EdBright
- **Steps:** Open Practice before and after pressing "Add questions to practice" on a result.
- **Expected:** Practice by subject and topic at any time, with an explanation of what is due.
- **Actual:** Practice listed only Maths after the button was pressed, with no introduction, no due count and no topic choice; English, where the Student also missed questions, was absent.
- **Evidence:** evidence/practice-subjects.jpg; evidence/test-result.jpg
- **Recommendation:** Offer practice by subject and topic from the knowledge-point catalogue, auto-add missed questions, and explain the spaced-review queue in plain words.
- **Impact:** API; UI
- **Related:** STU-06
- **Proposed phase:** 16 Student clarity

### LUAT-018: Practice says "Explanation not provided." for questions that have an explanation

- **Type:** Defect · **Severity:** minor · **Area:** practice and progress · **Intent:** P5
- **Actors:** Student One · **Route:** `/practice/[subjectId]` · **Theme:** EdBright
- **Steps:** Check an answer in practice for "7 × 8 = ?".
- **Expected:** The explanation shown on test Analysis.
- **Actual:** "Explanation not provided." although Analysis shows "The answer is 56." for the same question.
- **Evidence:** evidence/practice-explanation-missing.jpg; evidence/test-analysis.jpg
- **Recommendation:** Return and show the question explanation after a practice answer.
- **Impact:** API or UI (to confirm in planning)
- **Related:** STU-06
- **Proposed phase:** 15 Fix what is there

### LUAT-019: Progress date filters are "From (UTC)" and "To (UTC)"

- **Type:** Defect · **Severity:** minor · **Area:** practice and progress · **Intent:** N6, N3
- **Actors:** Student One · **Route:** `/progress, /progress/mastery` · **Theme:** EdBright
- **Steps:** Open Progress.
- **Expected:** Local dates, or no date filter for a child.
- **Actual:** "From (UTC)", "To (UTC)" and "From and To each include the whole day, in UTC." A new instance of the RR-01 problem.
- **Evidence:** evidence/progress-trend.jpg
- **Recommendation:** Use the centre's time zone; replace free dates with "This term / Last 4 weeks".
- **Impact:** UI only
- **Related:** RR-01, UIX-15
- **Proposed phase:** 15 Fix what is there

### LUAT-020: Progress gives no next step: no weakest topics, no "practise this"

- **Type:** Improvement · **Severity:** minor · **Area:** practice and progress · **Intent:** P5, N4
- **Actors:** Student One · **Route:** `/progress` · **Theme:** EdBright
- **Steps:** Open Progress after a weak fractions result.
- **Expected:** "Your weakest topics: Fractions. Practise now."
- **Actual:** A long list of bars and two tables; nothing points to what to do next.
- **Evidence:** evidence/progress-unnamed-knowledge-points.jpg
- **Recommendation:** Lead with three strongest and three weakest topics and a practice button.
- **Impact:** UI only
- **Related:** UIX-12
- **Proposed phase:** 16 Student clarity

### LUAT-021: No engagement features for younger Students (streaks, goals, badges, learning path)

- **Type:** Improvement · **Severity:** minor · **Area:** practice and progress · **Intent:** K16
- **Actors:** Student · **Route:** `/dashboard, /practice` · **Theme:** EdBright
- **Steps:** Look for goals, streaks or rewards.
- **Expected:** Differentiator: a light reward loop for Prep to Year 6.
- **Actual:** None; LmsLearnerProfile.points exists but is unused in the web app.
- **Evidence:** evidence/nav-student-1440-dashboard.jpg; inferred from code: LmsLearnerProfile.points
- **Recommendation:** Consider practice streaks and badges built on practice attempts and the existing points field.
- **Impact:** UI; API
- **Related:** none
- **Proposed phase:** 25 Young learners and curriculum

## Marking and AI

### LUAT-022: Marking queue has no useful order, no class column and no homework, student or status filter; tiles repeat one number

- **Type:** UX · **Severity:** major · **Area:** marking and AI · **Intent:** N2, P6, K11
- **Actors:** Tutor One · **Route:** `/marking` · **Theme:** EdBright
- **Steps:** Open /marking with 59 submissions over 3 pages; find Student One's narrative.
- **Expected:** Oldest or most overdue first, grouped or filterable by class and homework, searchable by student, "not marked" separate from "marked, not published".
- **Actual:** Rows mix homework and dates in no evident order; there is no class column; only a class selector; tiles read Submitted 59, Awaiting publish 59, Published 0; every row says "Not marked"; finding one Student took a class filter and paging.
- **Evidence:** evidence/marking-queue.jpg; evidence/marking-queue-375.jpg
- **Recommendation:** Sort by submitted date or due date, add class and homework columns and filters, student search, and separate Not marked and Ready to publish.
- **Impact:** API (queue filters and sort; shared contract, so a contract-gap record naming csrm and lms); UI
- **Related:** P13-01, TUT-01
- **Proposed phase:** 17 Tutor workspace

### LUAT-023: Test Insights show "Knowledge point name unavailable" with raw IDs

- **Type:** Defect · **Severity:** major · **Area:** marking and AI · **Intent:** P4, N2, N3
- **Actors:** Tutor One · **Route:** `/tests/[id]/insights` · **Theme:** EdBright
- **Steps:** Open Insights for "Week 3 quiz – Grammar" (17 attempts).
- **Expected:** Named topics with class mastery.
- **Actual:** All five rows read "Knowledge point name unavailable / Row n / Knowledge point ID: ciokudjhygpt0tuccz0jvihe…".
- **Evidence:** evidence/test-insights-raw-ids.jpg
- **Recommendation:** Return titles and codes with the cohort aggregate and never print raw IDs.
- **Impact:** API (response shape; shared contract, so a contract-gap record naming csrm and lms)
- **Related:** TUT-05, UIX-12
- **Proposed phase:** 15 Fix what is there

### LUAT-024: Test Insights lack the basics a Tutor acts on: no test name, no score distribution, no per-student or per-question view

- **Type:** Gap · **Severity:** major · **Area:** marking and AI · **Intent:** P4, N2, K11
- **Actors:** Tutor One · **Route:** `/tests/[id]/insights` · **Theme:** EdBright
- **Steps:** Open Insights for a class test.
- **Expected:** Test name, distribution, the students who struggled, and the questions most missed.
- **Actual:** Heading "Test insights" with no test name; four numbers (17, 72.94%, 20%, 100%) with technical caveats; no distribution, student list or question breakdown; two Retry buttons and a Refresh.
- **Evidence:** evidence/test-insights-raw-ids.jpg
- **Recommendation:** Add the test name, a histogram, a per-student table linking to each attempt, and per-question correct rates.
- **Impact:** API; UI
- **Related:** TUT-05
- **Proposed phase:** 17 Tutor workspace

### LUAT-025: A published mark can be corrected only by Reset, which clears everything and silently withdraws it from the Student

- **Type:** UX · **Severity:** major · **Area:** marking and AI · **Intent:** P6, N2
- **Actors:** Tutor One, Student One · **Route:** `/marking/[submissionId]` · **Theme:** EdBright
- **Steps:** Publish a mark, then try to fix a typo in the feedback.
- **Expected:** Amend and republish, with the change recorded and the Student told.
- **Actual:** After publish the editors are closed ("This marking is already published or closed."); the only path is Reset, which clears feedback, correction, rubric, score, AI suggestions and publication; the whole mark must be redone and the Student is not told.
- **Evidence:** evidence/reset-dialog.jpg; evidence/bproton-marking-workspace.jpg
- **Recommendation:** Add "Amend published mark" that keeps the current values, republishes as a new version and notes the change to the Student.
- **Impact:** API; UI; operator decision: whether released marks can be amended (D-14)
- **Related:** TUT-04, D-14
- **Proposed phase:** 17 Tutor workspace

### LUAT-026: Marking workspace: no class, no Student history, no "next submission"; the AI column is narrow on desktop

- **Type:** UX · **Severity:** minor · **Area:** marking and AI · **Intent:** N2, N4, K11
- **Actors:** Tutor One · **Route:** `/marking/[submissionId]` · **Theme:** EdBright
- **Steps:** Mark and publish one submission, then go to the next.
- **Expected:** Class and homework context, the Student's past marks, and "Save and next".
- **Actual:** The header shows homework and Student only; after publish there is no next item (back to page 1 of the queue); at 1440 px AI suggestions sit in a column about 240 px wide, so the suggested correction runs very long.
- **Evidence:** evidence/marking-workspace.jpg; evidence/ai-suggestions.jpg
- **Recommendation:** Add class context, a Student history panel, "Publish and next", and give AI suggestions a wider panel or tab at desktop.
- **Impact:** UI only
- **Related:** UIX-09
- **Proposed phase:** 17 Tutor workspace

### LUAT-027: Writing scores show no maximum ("Score: 6", "Final score: 6 points") and Students do not see the tier descriptions

- **Type:** UX · **Severity:** minor · **Area:** marking and AI · **Intent:** P6, N1
- **Actors:** Tutor One, Student One · **Route:** `/marking/[submissionId], /submissions/[id]` · **Theme:** EdBright
- **Steps:** Publish 2 + 4 points; open the Student's feedback.
- **Expected:** "6 out of 8" and the tier text ("Some clear ideas").
- **Actual:** Publish dialog: "Final score: 6 points"; Student: "Score: 6", "UAT2: Ideas 2 points".
- **Evidence:** evidence/publish-dialog.jpg; evidence/published-mark-student.jpg
- **Recommendation:** Show score out of the rubric total and the achieved tier description per criterion.
- **Impact:** UI only
- **Related:** STU-03
- **Proposed phase:** 15 Fix what is there

## Navigation

### LUAT-028: Tutor navigation has no Students, Tests or Insights entry: class-first only, no student-first way in

- **Type:** UX · **Severity:** major · **Area:** navigation · **Intent:** N2, K11, R2
- **Actors:** Tutor One, Tutor Analyst · **Route:** `all Tutor routes` · **Theme:** EdBright
- **Steps:** As Tutor One look for a Student or a test.
- **Expected:** Navigation that matches a Tutor's week: To mark, Classes, Students, Tests and results.
- **Actual:** Dashboard, My Classes, Marking, Profile. Insights and preview are reachable only as cards inside a class page module.
- **Evidence:** evidence/nav-tutor-1440-dashboard.jpg; evidence/nav-tutor-375-drawer.jpg
- **Recommendation:** Adopt the Tutor navigation proposed in REPORT.md §6.
- **Impact:** UI; API for the Students view (see the roster and gradebook findings)
- **Related:** UIX-13, D-26
- **Proposed phase:** 18 Role navigation and dashboards

### LUAT-029: Student navigation has no home for announcements or results; labels mix title and sentence case

- **Type:** UX · **Severity:** minor · **Area:** navigation · **Intent:** N1, N3, N6
- **Actors:** Student One · **Route:** `all Student routes` · **Theme:** EdBright
- **Steps:** As Student One look for all announcements, or for every mark received.
- **Expected:** Few plain items: Home, To do, My classes, My results.
- **Actual:** Seven items (Dashboard, My Classes, Homework, Online tests, Practice, Progress, Profile); announcements only inside classes; marks only inside each homework or test; "My Classes" title case beside "Online tests".
- **Evidence:** evidence/nav-student-1440-dashboard.jpg; evidence/nav-student-375-drawer.jpg
- **Recommendation:** Adopt the Student navigation proposed in REPORT.md §6.
- **Impact:** UI only
- **Related:** UIX-13, UIX-15
- **Proposed phase:** 18 Role navigation and dashboards

## Dashboard

### LUAT-030: Tutor dashboard labels 58 unmarked submissions "awaiting publish"; per-class "to mark" counts include marked work

- **Type:** Defect · **Severity:** minor · **Area:** dashboard · **Intent:** N2, N3
- **Actors:** Tutor One · **Route:** `/dashboard` · **Theme:** EdBright
- **Steps:** Open the Tutor dashboard.
- **Expected:** Separate counts: to mark, ready to publish.
- **Actual:** "Open marking (58 awaiting publish)" while only 2 were marked; class cards say "32 to mark" including marked-but-unpublished work.
- **Evidence:** evidence/nav-tutor-1440-dashboard.jpg
- **Recommendation:** Use two terms consistently: "To mark" (no mark saved) and "Ready to publish" (saved, not published).
- **Impact:** UI; API if counts need splitting
- **Related:** P13-01, UIX-10
- **Proposed phase:** 15 Fix what is there

### LUAT-031: Student dashboard: "Next up" capped at six crowds out announcements; a past-term class is listed unlabelled; no "today" or next class

- **Type:** UX · **Severity:** minor · **Area:** dashboard · **Intent:** N1, K4
- **Actors:** Student One · **Route:** `/dashboard` · **Theme:** EdBright
- **Steps:** Open the Student One dashboard (two current announcements in their classes).
- **Expected:** What is due, what came back, the next class, and news.
- **Actual:** Six work items fill Next up, so no announcement shows; "LMS Development Class A, 2026 Term 1" sits among Term 4 classes; no next-session date anywhere.
- **Evidence:** evidence/nav-student-1440-dashboard.jpg; evidence/student-320-dashboard.jpg
- **Recommendation:** Dashboard sections: Next class, Due this week, Came back, News; hide or label past-term classes.
- **Impact:** UI; datamodel for next session (see timetable finding)
- **Related:** UIX-10, P13-02
- **Proposed phase:** 18 Role navigation and dashboards

## Classes and materials

### LUAT-032: A Tutor's class page has no roster and no per-student status, so a Tutor cannot see who is behind

- **Type:** Gap · **Severity:** major · **Area:** classes and materials · **Intent:** K11, N2, R2
- **Actors:** Tutor One · **Route:** `/classes/[classId]` · **Theme:** EdBright
- **Steps:** As Tutor One open "English Grade 4" (17 Students) and look for who has not submitted the recount.
- **Expected:** A roster with each Student's homework and test status and a way to follow up.
- **Actual:** The page shows modules only; homework items read "Student homework. Review submissions from Marking."; there is no list of Students anywhere in the Tutor web app.
- **Evidence:** evidence/tutor-class-page.jpg
- **Recommendation:** Add a class roster with per-Student status for each homework and test, and links to the Student's work.
- **Impact:** API (Tutor roster read and per-Student status; catalogue grant); UI
- **Related:** TUT-01, P10-01, P10-04
- **Proposed phase:** 17 Tutor workspace

### LUAT-033: No gradebook and no per-student view across a Student's work

- **Type:** Gap · **Severity:** major · **Area:** classes and materials · **Intent:** K11, K10, R2
- **Actors:** Tutor · **Route:** `n/a` · **Theme:** EdBright
- **Steps:** Look for a class gradebook or one Student's marks across homework and tests.
- **Expected:** Gradebook per class; Student page with all results, trend and notes.
- **Actual:** Not built; marks are visible one submission at a time from the queue.
- **Evidence:** evidence/nav-tutor-1440-dashboard.jpg; evidence/tutor-class-page.jpg
- **Recommendation:** Add a class gradebook (homework and tests by Student) and a Student page for Tutors.
- **Impact:** API; UI; catalogue grant
- **Related:** TUT-01, TUT-05
- **Proposed phase:** 17 Tutor workspace

### LUAT-039: Year levels Grade 2–7 only, three subjects, and no curriculum or exam alignment

- **Type:** Gap · **Severity:** major · **Area:** classes and materials · **Intent:** K3, K2
- **Actors:** Admin, Student · **Route:** `reference data` · **Theme:** n/a
- **Steps:** Seed classes for Prep and Year 11 (not possible); check subjects and tags.
- **Expected:** Prep/Kindergarten to Year 12, more subjects, Australian Curriculum strands, NAPLAN, selective-entry and senior exam tags.
- **Actual:** Levels "Grade 2" to "Grade 7" (Maths from Grade 3, GA from 3); subjects Maths, GA, English; strands exist only for those; "Grade" is not the Australian term ("Year").
- **Evidence:** inferred from code: apps/backend/src/bootstrap/lms-reference-data.json; seed could not create a Year 11 or Prep class
- **Recommendation:** Extend reference data to Prep–Year 12 named "Year", add subjects and curriculum/exam tags on knowledge points and tests.
- **Impact:** datamodel for tags (contract-gap record naming csrm and lms); reference data seed
- **Related:** DOM-*
- **Proposed phase:** 25 Young learners and curriculum

### LUAT-034: Class page module items show no due date or status

- **Type:** Defect · **Severity:** minor · **Area:** classes and materials · **Intent:** N1, P2
- **Actors:** Student One · **Route:** `/classes/[classId]` · **Theme:** EdBright
- **Steps:** Open "English Grade 4" as Student One.
- **Expected:** Each item shows its due date and the Student's status (UIX-11 claims this for class modules).
- **Actual:** Items show only a type ("Writing homework", "Online test"); an overdue recount looks the same as a finished narrative.
- **Evidence:** evidence/class-page-student.jpg
- **Recommendation:** Apply the list pattern with status badge and due date to class module items.
- **Impact:** UI only
- **Related:** UIX-11
- **Proposed phase:** 16 Student clarity

### LUAT-035: Modules ignore their authored order and show midnight times ("12 Nov 2026, 12:00 am")

- **Type:** Defect · **Severity:** minor · **Area:** classes and materials · **Intent:** P2, N3
- **Actors:** Student One, Tutor One · **Route:** `/classes/[classId]` · **Theme:** EdBright
- **Steps:** Open a class with modules ordered 10, 20, 30.
- **Expected:** Weeks 1–5, Weeks 6–10, Term assessments; dates without times.
- **Actual:** Weeks 6–10, Term assessments, Weeks 1–5; "Starts 12 Nov 2026, 12:00 am"; "No module description has been provided." (RR-03).
- **Evidence:** evidence/class-page-student.jpg
- **Recommendation:** Order by orderIndex; show date-only values as dates; hide empty descriptions.
- **Impact:** UI only
- **Related:** RR-03
- **Proposed phase:** 15 Fix what is there

### LUAT-036: Announcement page: link not clickable, "Audience" and "Refresh announcement" shown to Students, no list of all announcements

- **Type:** UX · **Severity:** minor · **Area:** classes and materials · **Intent:** P2, N3
- **Actors:** Student One · **Route:** `/announcements/[id]` · **Theme:** EdBright
- **Steps:** Open "Writing competition" and the long "Term reading program" announcement.
- **Expected:** Readable notice with working links; one place to see all news.
- **Actual:** The URL is plain text; "Audience: Students and tutors" and a "Refresh announcement" button appear; breadcrumb reads "My Classes > Class" (RR-02); there is no announcements index.
- **Evidence:** evidence/announcement-long.jpg
- **Recommendation:** Linkify safe URLs, drop internal metadata and refresh buttons, add an announcements list.
- **Impact:** UI only
- **Related:** RR-02, P13-02, STU-09
- **Proposed phase:** 16 Student clarity

### LUAT-037: Recordings read "This video is not available to you." when no video provider is configured

- **Type:** Defect · **Severity:** minor · **Area:** classes and materials · **Intent:** P2, N3
- **Actors:** Student One · **Route:** `/recordings/[id]` · **Theme:** EdBright
- **Steps:** Open the Week 6 lesson recording as a class member.
- **Expected:** "This recording isn't ready yet" (or it plays).
- **Actual:** "Video unavailable. This video is not available to you." with "Retry playback": it reads like a permission refusal to a member.
- **Evidence:** evidence/recording-unavailable.jpg
- **Recommendation:** Distinguish not-ready and provider-unavailable from refusal; captions and transcripts per D5.
- **Impact:** UI only; depends on audit F2 for live playback
- **Related:** F2, D5, STU-08
- **Proposed phase:** 15 Fix what is there

### LUAT-038: Tutors cannot open materials, announcements or homework from their own class page

- **Type:** UX · **Severity:** minor · **Area:** classes and materials · **Intent:** R2, K11
- **Actors:** Tutor One · **Route:** `/classes/[classId]` · **Theme:** EdBright
- **Steps:** As Tutor One open a class and try a material or the homework.
- **Expected:** A Tutor sees what their Students see.
- **Actual:** Materials and homework are non-links ("Students open this from the class page."); announcements are not shown to the Tutor at all.
- **Evidence:** evidence/tutor-class-page.jpg
- **Recommendation:** Enable Tutor views of class content (STATE notes the backend already scopes these for Tutors).
- **Impact:** UI; API grants to confirm
- **Related:** P10-01, UIX-02
- **Proposed phase:** 17 Tutor workspace

## Timetable and attendance

### LUAT-040: No timetable: free-text class times, no sessions, terms calendar, cancellations, make-ups, room or campus on the class page

- **Type:** Gap · **Severity:** major · **Area:** timetable and attendance · **Intent:** K4, P2, N1
- **Actors:** Student, Tutor, Parent · **Route:** `/classes/[classId], /dashboard` · **Theme:** EdBright
- **Steps:** Find "today's class" and where it is.
- **Expected:** A calendar of sessions with dates, room or online link, cancellations and make-ups.
- **Actual:** LmsClass.classDayTime is free text ("Wednesday 4:30–5:30 pm"); an in-person class says "Meeting link not available"; the campus and room are never shown; no session entity exists.
- **Evidence:** evidence/class-page-student.jpg; inferred from code: LmsClass in docs/references/idambox-datamodel.jdl
- **Recommendation:** Add sessions (date, time, room or link, status) generated from a class schedule within the term, with cancellations and make-ups, shown as a week view.
- **Impact:** datamodel (contract-gap record naming csrm and lms); API; UI
- **Related:** D-26
- **Proposed phase:** 19 Timetable and attendance

### LUAT-041: No attendance

- **Type:** Gap · **Severity:** major · **Area:** timetable and attendance · **Intent:** K5
- **Actors:** Tutor, Parent, Admin · **Route:** `n/a` · **Theme:** EdBright
- **Steps:** Look for a roll for today's session.
- **Expected:** Tutor marks the roll per session with absence reasons; parents see it.
- **Actual:** Not built; no attendance entity.
- **Evidence:** evidence/tutor-class-page.jpg; inferred from code: data model
- **Recommendation:** Attendance per session with reasons, visible to families and in reports.
- **Impact:** datamodel (contract-gap record naming csrm and lms); API; UI
- **Related:** none
- **Proposed phase:** 19 Timetable and attendance

## Parents and families

### LUAT-042: No parent or guardian account: families cannot see classes, due work, marks or progress

- **Type:** Gap · **Severity:** major · **Area:** parents and families · **Intent:** K1, R4
- **Actors:** Parent · **Route:** `n/a` · **Theme:** EdBright
- **Steps:** Look for any parent access.
- **Expected:** A parent linked to one or more children sees their classes, due work, published marks, attendance and progress, and nothing of other families.
- **Actual:** Two roles only (Student, Tutor); guardian name, email and phone are strings on the learner profile and enrolment; no guardian identity or link.
- **Evidence:** evidence/profile-student.jpg; inferred from code: catalogue (2 roles), LmsLearnerProfile
- **Recommendation:** Add a Parent role linked to Students (many-to-many) with read-only family views and record scope by link.
- **Impact:** datamodel (contract-gap record naming csrm and lms); API and catalogue grants; operator decision: reverses D-26 (exactly two roles)
- **Related:** D-26, D-16
- **Proposed phase:** 20 Parents, families and consent

### LUAT-043: Every learner needs an email address; there is no sign-in a young child can manage

- **Type:** Gap · **Severity:** major · **Area:** parents and families · **Intent:** K2, N6
- **Actors:** Student (Prep–Year 3), Parent · **Route:** `/enrol, /sign-in` · **Theme:** EdBright
- **Steps:** Enrol a Year 1 child without an email.
- **Expected:** Child accounts without email (managed by the parent or centre), with a simple sign-in (picture, QR or class code).
- **Actual:** The enrol form refuses an empty learner email; IdamBox User requires email; sign-in is Keycloak username and password.
- **Evidence:** evidence/enrol-young-child-email-required.jpg; inferred from code: IdamBox User schema (email required)
- **Recommendation:** Support managed child accounts and a child-friendly sign-in through Keycloak; decide the identity model with the operator.
- **Impact:** datamodel (shared IdamBox User; contract-gap record naming csrm and lms); new dependency possible; operator decision: child identity
- **Related:** D-17, ADR 0003
- **Proposed phase:** 25 Young learners and curriculum

## Communication

### LUAT-044: No notifications: nothing tells a Student or family that work is due, a mark is published or a class changed

- **Type:** Gap · **Severity:** major · **Area:** communication · **Intent:** K8, N1
- **Actors:** Student, Parent, Tutor · **Route:** `n/a` · **Theme:** EdBright
- **Steps:** Publish a mark; wait for any notice.
- **Expected:** Email and in-app notifications (with quiet hours for minors).
- **Actual:** None; the Student sees "Feedback ready" only on the next visit; the page offers "Refresh feedback". Mail is used only for exam links and approval.
- **Evidence:** evidence/writing-submitted.jpg; evidence/student-320-dashboard.jpg
- **Recommendation:** A notification service (in-app plus email) for due soon, overdue, published and class changes, with preferences and quiet hours; uses the platform job runner.
- **Impact:** datamodel (contract-gap record naming csrm and lms); API; UI
- **Related:** D-13, P13-02
- **Proposed phase:** 21 Notifications and messaging

### LUAT-045: No messaging between Tutor and family, and Tutors cannot post announcements in the web app

- **Type:** Gap · **Severity:** major · **Area:** communication · **Intent:** K8, R2
- **Actors:** Tutor, Parent · **Route:** `n/a` · **Theme:** EdBright
- **Steps:** As Tutor One try to message a family or announce to a class.
- **Expected:** Class announcements by the Tutor; supervised Tutor–family messages.
- **Actual:** Announcements are authored in Strapi admin only; no messaging; announcements have no read state (P13-02).
- **Evidence:** evidence/nav-tutor-1440-dashboard.jpg; inferred from code: specification.json has no announcement write operation
- **Recommendation:** Tutor announcements per class with read state; Tutor–parent messaging (not Student–Tutor private chat) with audit.
- **Impact:** datamodel (contract-gap record naming csrm and lms); API; UI; operator decision: messaging scope for minors
- **Related:** P13-02, ADM-02
- **Proposed phase:** 21 Notifications and messaging

## Reporting

### LUAT-046: No reports to families: no term or progress report, no PDF

- **Type:** Gap · **Severity:** major · **Area:** reporting · **Intent:** K10, R4
- **Actors:** Tutor, Parent, Admin · **Route:** `n/a` · **Theme:** EdBright
- **Steps:** Look for a term report.
- **Expected:** Per-Student term report from marks, attendance and Tutor comments, readable and downloadable by parents.
- **Actual:** Not built.
- **Evidence:** evidence/nav-tutor-1440-dashboard.jpg
- **Recommendation:** Term reports with Tutor comments, generated from published marks, test results and attendance, released through the same publish gate.
- **Impact:** datamodel (contract-gap record naming csrm and lms); API; UI; new dependency (PDF rendering)
- **Related:** none
- **Proposed phase:** 24 Reports and business oversight

### LUAT-047: No business oversight: enrolments, retention, attendance rates, outstanding marking, outcomes by class, subject and campus

- **Type:** Gap · **Severity:** major · **Area:** reporting · **Intent:** K13, R1
- **Actors:** Admin, owner · **Route:** `n/a` · **Theme:** n/a
- **Steps:** Look for an owner dashboard.
- **Expected:** Numbers the owner runs the business on.
- **Actual:** Not built; LmsCampus and LmsEventLog exist and could feed it.
- **Evidence:** inferred from code: data model (LmsCampus, LmsEventLog); no route
- **Recommendation:** An owner dashboard (see REPORT.md §5) on aggregated, non-identifying data.
- **Impact:** API; UI; operator decision: ADM-03
- **Related:** ADM-03
- **Proposed phase:** 24 Reports and business oversight

## Administration

### LUAT-048: No billing: fees, packages, invoices, payments, discounts or statements

- **Type:** Gap · **Severity:** major · **Area:** administration · **Intent:** K7, R4
- **Actors:** Admin, Parent · **Route:** `n/a` · **Theme:** n/a
- **Steps:** Look for fees or invoices.
- **Expected:** Competitor table stakes; often a separate system.
- **Actual:** Not built.
- **Evidence:** CAPABILITY-MATRIX.md K7
- **Recommendation:** Decide integrate versus build; recommended: integrate with an accounting or payments system after v2.0 and keep the portal the source of enrolments and attendance.
- **Impact:** operator decision: billing in or out of the portal
- **Related:** none
- **Proposed phase:** Out of scope (see V2.0-MILESTONE-INPUT.md)

## Data import and export

### LUAT-049: No CSV import or export of students, families, classes, rosters or results

- **Type:** Gap · **Severity:** major · **Area:** data import and export · **Intent:** K14, R1
- **Actors:** Admin, Tutor · **Route:** `n/a` · **Theme:** n/a
- **Steps:** Look for import or export.
- **Expected:** Bulk import at onboarding; exports of rosters, gradebooks and results.
- **Actual:** Not built (OMR import of offline exam answers exists in Strapi admin).
- **Evidence:** inferred from code: specification.json; apps/backend/src/admin/lms/offline-exams
- **Recommendation:** CSV import with preview and validation; CSV/XLSX export of rosters, gradebooks and results.
- **Impact:** API; UI; new dependency possible (XLSX)
- **Related:** ADM-03, MIG-01
- **Proposed phase:** 23 Admin web portal and enrolment lifecycle

## Content and copy

### LUAT-050: System-voiced copy in the writing editor and test player

- **Type:** UX · **Severity:** minor · **Area:** content and copy · **Intent:** N6, N3
- **Actors:** Student One · **Route:** `/submissions/[id], /tests/[id]` · **Theme:** EdBright
- **Steps:** Write a draft; take and submit a test.
- **Expected:** Plain words a Year 3 child understands.
- **Actual:** "79 of 100,000 characters"; "Another tab can replace saved answers; only the last accepted snapshot is stored."; "Questions without a passage"; "Submission ends editing. Your latest answers must be saved and acknowledged first."; "Question answering is not available on this introduction."
- **Evidence:** evidence/draft-editor.jpg; evidence/test-player.jpg; evidence/test-submit-confirm.jpg; evidence/test-intro-utc.jpg
- **Recommendation:** Rewrite with the voice guide at a Year 3 reading level; hide limits until near them.
- **Impact:** UI only
- **Related:** UX-10, RR-03, UIX-15
- **Proposed phase:** 15 Fix what is there

### LUAT-051: Mark release has four names: "releases", "Released", "Published", "Feedback ready"

- **Type:** UX · **Severity:** minor · **Area:** content and copy · **Intent:** N3
- **Actors:** Student, Tutor · **Route:** `/submissions/[id], /marking/[id], /dashboard` · **Theme:** EdBright
- **Steps:** Submit writing, then read it after publish.
- **Expected:** One term.
- **Actual:** "Return here after your tutor releases it", "Released 26 Nov", Tutor "Published", dashboard "Feedback ready".
- **Evidence:** evidence/writing-submitted.jpg; evidence/published-mark-student.jpg; evidence/student-320-dashboard.jpg
- **Recommendation:** Use "published" for Tutors and "Feedback ready" or "Marked" for Students, consistently.
- **Impact:** UI only
- **Related:** UIX-15
- **Proposed phase:** 15 Fix what is there

### LUAT-057: favicon.ico returns 404

- **Type:** Defect · **Severity:** cosmetic · **Area:** content and copy · **Intent:** N3
- **Actors:** all · **Route:** `/favicon.ico` · **Theme:** EdBright
- **Steps:** Open any page and read the console.
- **Expected:** A product icon.
- **Actual:** Console: "Failed to load resource: 404 /favicon.ico".
- **Evidence:** Browser console on every page
- **Recommendation:** Ship theme icons.
- **Impact:** UI only
- **Related:** none
- **Proposed phase:** 15 Fix what is there

## Accessibility and responsiveness

### LUAT-052: Very long pages on phones: Progress 5,119 px, marking queue 6,314 px, class page 2,994 px at 375 px

- **Type:** UX · **Severity:** minor · **Area:** accessibility and responsiveness · **Intent:** N5
- **Actors:** Student One, Tutor One · **Route:** `/progress, /marking, /classes/[classId]` · **Theme:** EdBright
- **Steps:** Open the pages at 375 px.
- **Expected:** Summaries first, detail on demand.
- **Actual:** No horizontal overflow at 320–1440 (pass), but long scrolls; on the phone queue three tall tiles push the first submission below the fold.
- **Evidence:** evidence/marking-queue-375.jpg; apps/lms/.tmp/audit/uat-product-gaps/a9-sweep.json
- **Recommendation:** Collapse secondary sections, compact tiles on phones, and paginate or group long lists.
- **Impact:** UI only
- **Related:** UIX-16
- **Proposed phase:** 16 Student clarity

### LUAT-053: Not sized or worded for the youngest Students: 24 px links on the dashboard, adult reading level

- **Type:** UX · **Severity:** minor · **Area:** accessibility and responsiveness · **Intent:** N6, K2
- **Actors:** Student (Year 2) · **Route:** `/dashboard and Student routes` · **Theme:** EdBright
- **Steps:** Measure targets at 375 px; read the copy as a Year 2 child.
- **Expected:** Large targets (44 px or more) and short sentences for young learners.
- **Actual:** "View profile" and "View all classes" are 24 px high (meets WCAG 2.2 AA minimum); copy such as "Knowledge point evidence" and "Scored attempts" is above a Year 2 reading level.
- **Evidence:** evidence/student-320-dashboard.jpg; evidence/progress-trend.jpg
- **Recommendation:** A young-learner presentation (bigger targets, icons, fewer words) chosen by year level.
- **Impact:** UI only
- **Related:** UIX-16
- **Proposed phase:** 25 Young learners and curriculum

### LUAT-054: Marking queue rows have two links with the same accessible name ("Mark" and "Open")

- **Type:** UX · **Severity:** minor · **Area:** accessibility and responsiveness · **Intent:** N3
- **Actors:** Tutor One · **Route:** `/marking` · **Theme:** EdBright
- **Steps:** List links in a queue row.
- **Expected:** One link per row or distinct names.
- **Actual:** Both "Mark" and "Open" are named "Open marking for Student One: …" and go to the same place.
- **Evidence:** Accessibility tree of a queue row lists both links with the same name (JOURNEYS.md area 3); axe reported no violation
- **Recommendation:** Keep one link per row.
- **Impact:** UI only
- **Related:** UIX-16
- **Proposed phase:** 15 Fix what is there

## Seed data

### LUAT-055: Only four sign-in personas: no second Tutor per class, older Student, parent or brand-new Student

- **Type:** Improvement · **Severity:** minor · **Area:** seed data · **Intent:** observation
- **Actors:** QA · **Route:** `/sign-in` · **Theme:** EdBright
- **Steps:** Seed a richer world and sign in as anyone else.
- **Expected:** Personas that exercise every journey, including a parent and an empty account.
- **Actual:** The development identity chooser signs in Student One, Student Two, Tutor One and Tutor Analyst only; background learners cannot sign in; empty states for a new Student could not be checked.
- **Evidence:** inferred from code: apps/backend/src/keycloak/development-fixture-subjects.ts; docs/contract-gaps/lms-domain-seeds-people.md
- **Recommendation:** Add personas (Year 2 Student, Year 11 Student, a second Tutor, a parent with two children, a new Student with nothing).
- **Impact:** datamodel/identity bridge (contract-gap record naming csrm and lms); operator decision
- **Related:** D-27
- **Proposed phase:** 20 Parents, families and consent

### LUAT-056: Server-owned states cannot be seeded: published marks, AI drafts, resets, approved or rejected enrolments, exam tokens, practice history over weeks

- **Type:** Improvement · **Severity:** minor · **Area:** seed data · **Intent:** observation
- **Actors:** QA · **Route:** `apps/backend/src/bootstrap` · **Theme:** n/a
- **Steps:** Seed each state through the Document Service.
- **Expected:** A repeatable UAT world in every state.
- **Actual:** The domain rules refuse these writes outside their services (correctly); they had to be created by hand in the product, and practice attemptedAt is always now.
- **Evidence:** inferred from code: apps/backend/src/lms/model/writing.ts, people.ts, practice.ts, attempt.ts; JOURNEYS.md "What the seed cannot express"
- **Recommendation:** A UAT fixture runner that drives the real services (publish, approve, reject, issue token) as named system actors, opt-in and development-only.
- **Impact:** API (development-only); operator decision
- **Related:** D-14
- **Proposed phase:** 15 Fix what is there

