# LMS Product Gap UAT Brief (input to v2.0)

You are running a hands-on user acceptance test (UAT) of IdamBox LMS (`apps/lms` on the shared Strapi at `apps/backend`) in the operator's local repository. Read this brief in full before you start, and re-read it whenever you resume after a break in your working context.

## Mission

You have three jobs, in this order:

1. **Test the LMS as Students and Tutors actually use it.** Judge it against the **intended product** below, not only against the v1.0 and v1.1 requirements it was built to. The operator's goal is an LMS that is user-friendly, clean and intuitive, with navigation that makes it obvious to a Student or a Tutor where to go and what to do next. Document every gap, every defect, and every UI, UX and navigation problem you meet.
2. **Seed the UAT data the testing needs.** Today's seed is too thin to show a real tutoring business: two classes, four people, one writing homework, two tests. Add realistic, fictional, re-runnable UAT data (see "Seeding the UAT data").
3. **Write the v2.0 milestone input.** Turn what you find into one Markdown file that the operator passes to `/gsd-new-milestone --ws lms` to start **v2.0** of the LMS. It must include every essential capability that a K–12 web portal for a tutoring business should support and the LMS doesn't yet have, and it must already be organised into proposed phases.

Apart from the seed in job 2, this is a test-and-document run. You don't fix product code, change configuration, or edit the workstream's roadmap, requirements or state. Work autonomously: decide, record your reasoning, and keep going. Ask the operator only if you're genuinely blocked, for example if the servers won't start or Strapi refuses the LMS flags.

## Permissions for this run

- **Operate everything.** You may click every control as every actor in the LMS web app: Submit, Save draft, Start test, Finish, Request AI suggestions, Adopt, Save mark, Publish, Reset, enrolment submit, and the rest. For this run only, this overrides any standing note that says never to click those controls in the dev app.
- **Use and create data.** Use the local Strapi development data. Create whatever submissions, attempts, practice sessions and enrolments the journeys need, through the product.
- **Write and commit the UAT seed**, within the limits under "Seeding the UAT data".
- **Commit your deliverables**, as set out under Git.

## Limits

- Change nothing in the repository outside the deliverable folder, the working folders, the UAT seed files and the database backup: no product code, tests other than the seed's own, config, schemas, the OpenAPI contract, the catalogue or planning docs.
- Don't edit this brief (`BRIEF.md`). If something in it turns out to be wrong, say so in the report.
- If starting `next dev` in `apps/lms` writes untracked `apps/lms/AGENTS.md` or `apps/lms/CLAUDE.md`, don't commit them; delete them at the end and mention it in the report.
- Don't read, print or change any `.env*` file (a guard refuses it anyway), and don't change any `LMS_AI_*` or `CSRM_AI_*` setting.
- Don't run the full automated gates (the LMS Playwright suite, the backend suite, the CSRM suites). Run only the seed's own focused test (see "Seeding the UAT data").
- Stay in the LMS web app for the Student and Tutor journeys. The Admin journeys (enrolment approval, exam links, content authoring) live in the Strapi admin today. Drive them only if the operator has left a Strapi admin session signed in, or the local development admin login is documented in the repository's own fixture docs; never type a real password. Otherwise answer those questions from the code, the data model and the catalogue, mark them "inferred from code", and list them as operator checks.
- Use fictional data only: fictional families, students, tutors and schools. Never use real children's names or details. Anything typed into a writing submission may reach an AI provider if one is configured.

## Git

- **Branch:** work on the branch that is checked out when you start. Never switch branches, merge, rebase, reset, stash, rewrite history or push. Pushing is the operator's decision.
- **What you commit:** files under `.planning/workstreams/lms/uat/product-gaps/` and the UAT seed files, staged by explicit path, never with `git add -A` or `git add .`. Never stage `.env*` files, working files, the database, or the untracked `AGENTS.md`/`CLAUDE.md` that `next dev` writes.
- **When:** commit the seed on its own first, then after each completed area, then once at the end. Use small conventional commits in the history's style, for example `feat(lms): add the v2 UAT seed` and `docs(lms): record the Student navigation findings`.
- **Zero AI attribution:**
  - No trailers of any kind: no co-author lines, no session links, and no line crediting a tool with the work.
  - No mention of the tools, assistants or models used to run the test, in commit messages or in files.
  - Before each commit, check the staged diff and the message for such mentions and remove them.
  - The product's own AI-assisted marking, and "the configured AI provider", are product facts and fine to name.
- **Identity:** commit as the repository's configured user. Check `git log -1 --format='%an <%ae>'` after your first commit.

## AI use

- By default every `LMS_AI_*` setting is unset, so the LMS uses its **deterministic writing provider** and nothing leaves the machine. Test the AI-assisted marking flow (request, adopt, undo, save, publish) with it. That proves the workflow, not the quality of the feedback; say so in the report.
- If the operator has configured a live provider, it shows in Strapi's startup log. Then you may run at most **5** live AI-suggestion requests in total, never from a loop or a script, and log each one in `JOURNEYS.md`: time, submission, duration, outcome and a one-line quality verdict. Call it "the configured AI provider", and don't copy model identifiers into the deliverables.
- Don't restart Strapi while a job is running; the platform job runner leases jobs in process.

## The intended product

This is the operator's target, restated with IDs for you to cite. It comes from three sources, in order of authority: the operator's words (Appendix A), the BProton product page for the LMS module (https://www.bproton.com/#lms, summarised in Appendix B), and what a K–12 tutoring business needs (the K list below).

**Roles**

- **R1 Admin:** runs the tutoring business: approves enrolments, manages classes, timetables, tutors and content, and sends exam links.
- **R2 Tutor:** teaches classes, sets and marks work with AI assistance, publishes marks, and follows each student's progress.
- **R3 Student:** follows their classes, does homework, tests and practice, and sees their own published marks and progress.
- **R4 Parent or guardian:** not on the product page, but essential for K–12 (see K1). Pays, books, and follows their children's progress.

**Product capabilities (from the product page)**

- **P1 Enrolment and access:** online enrolment with approval, and separate Student and Tutor access.
- **P2 Classes and materials:** class schedules, PDF materials, recordings and announcements.
- **P3 Writing homework:** prompts, due dates and rubrics; Students draft and submit online.
- **P4 Online tests:** timed, with autosave, results, analysis and exam links.
- **P5 Practice and progress:** practice by subject, with score trends and topic mastery.
- **P6 AI-assisted marking:** AI drafts feedback and corrections; the Tutor edits, scores and publishes every mark.
- **P7 Privacy:** Students see only their own classes, work and published marks.
- **P8 Workflow:** enrolment and approval → classes and materials → homework, tests and practice → AI-assisted marking → the Tutor publishes → progress and insights.

**Product qualities (from the operator)**

- **N1** Navigation a Student can follow without help: where my classes are, what is due, what I got back.
- **N2** Navigation a Tutor can work from: what needs marking, which class, which student, what to publish.
- **N3** Clean and consistent: one visual language, little clutter, plain words.
- **N4** Intuitive flow: every screen says what to do next, and nobody reaches a dead end.
- **N5** Works on a phone and a laptop: many Students do homework on a tablet or phone, and Tutors mark between lessons.
- **N6** Suits the age range: a Year 2 student and a Year 12 student both cope with it.

**K–12 tutoring business capabilities**

Treat this as the starting checklist for job 3, not the final list. Research what comparable tutoring and K–12 platforms offer (use public product pages only, and enter nothing into them), and add anything essential that is missing here. For each item, record whether the LMS has it, partly has it or lacks it, and classify it as **essential** (a tutoring business can't run on the portal without it), **expected** (most competitors have it) or **differentiator**.

- **K1 Parents and guardians:** a parent account linked to one or more children; a parent view of classes, due work, published marks and progress; consent; contact details; no access to other families.
- **K2 Young learners:** students without their own email address (Prep to Year 3); sign-in a young child can manage; age-appropriate reading level and large targets.
- **K3 Year-level coverage:** levels from Prep/Kindergarten to Year 12 (today's reference data has Grade 2 to Grade 7), and subjects beyond Maths, English and General Ability, with curriculum or exam alignment (for example Australian Curriculum strands, NAPLAN, selective-entry and senior exams).
- **K4 Timetable and sessions:** terms, weekly sessions, a calendar for Students, Tutors and parents, room or online-link details, cancellations and make-up sessions.
- **K5 Attendance:** taken by the Tutor per session, visible to parents, with absence reasons.
- **K6 Enrolment lifecycle:** trial lessons, placement or entrance tests, waitlists, term re-enrolment, class transfers, withdrawals.
- **K7 Billing:** fees, packages and term invoices, payments, discounts and sibling discounts, statements. Usually a separate system; decide whether the portal integrates with one or provides it.
- **K8 Communication:** announcements, messages between Tutor and family, email and in-app notifications of due work, published marks and changes; quiet hours for minors.
- **K9 Homework types:** besides writing and online tests: worksheet upload (a photo or PDF of handwritten work), short-answer homework, and reading logs.
- **K10 Reports to families:** a term report or progress report per student, generated from marks, attendance and Tutor comments, that a parent can read or download as PDF.
- **K11 Tutor workspace:** a class roster, a gradebook per class, a per-student view across all their work, workload and due-date planning, and authoring of homework and tests in the web app (ADM-02 today).
- **K12 Admin web portal:** an LMS administrator role in the web app instead of the Strapi admin (ADM-03): people, classes, timetable, content, enrolments, exam links, with an audit trail.
- **K13 Business oversight:** enrolment numbers, retention, attendance rates, outstanding marking, and outcomes by class, subject and campus (`LmsCampus` exists in the data model).
- **K14 Data in and out:** CSV import of students, families and classes; CSV or XLSX export of rosters, gradebooks and results.
- **K15 Child safety and privacy:** obligations for minors' data (for example the Australian Privacy Act and the child-safe standards), retention, parental consent for AI use on a child's work, and an audit trail of who saw what.
- **K16 Engagement:** streaks, goals, badges or a learning-path view for younger students. A differentiator, not essential.

### How to judge

1. The intended product decides what the LMS should do.
2. The v1.0 and v1.1 work sets the quality bar it already claims: `.planning/workstreams/lms/PROJECT.md`, `REQUIREMENTS.md` and `MILESTONES.md`, and the UI review in `.planning/workstreams/lms/audits/2026-11-25-ui-review/`.
3. The non-negotiables in `AGENTS.md` and the workstream's `PROJECT.md` ("Constraints") bind every recommendation:
   - Strapi stays the only API; no BFF facade and no raw `fetch` in page components.
   - Keycloak authenticates; Strapi enforces Role → Function → FunctionAPI plus record-level scope. Navigation visibility is not authorization.
   - A Student never reads another Student's submissions, answers, attempts or marks, and never receives `ai*` or `tutor*` fields before a Tutor publishes.
   - AI output is advisory; publish is the only release, and it is Tutor-only.
   - JDL terminology, semantic tokens, shadcn/ui first, and WCAG 2.2 AA from 320 to 1440px, in both themes (EdBright default, BProton).
   - The shared backend is shared with CSRM. Any content-type or shared-contract change needs a `docs/contract-gaps/` record naming `csrm` and `lms`, and the operator's approval. Say so in the finding; don't propose a way around it.
4. Where the intended product contradicts a locked decision, log the finding against the intended product and name the decision it would reverse as an operator decision. Examples: exactly two roles, Student and Tutor (D-26); administration and test authoring stay in the Strapi admin (D-18, D-26); no impersonation (D-17); light-only (ADR 0012).
5. Where nothing decides, judge as the real users would: a ten-year-old Student, a busy Tutor marking between lessons, and a parent who wants to know how their child is going.

## Current baseline: verify, don't assume

From the workstream documents and the code on 2026-11-26. Confirm each point in the running app before you rely on it. Code reading isn't evidence of behaviour.

- **State:** v1.0 (LMS Migration) shipped 2026-11-19 as an override closeout. v1.1 (UI Consistency and Usability, Phases 10 to 14) is complete, and its milestone audit hasn't run yet. v2.0 follows v1.1.
- **Roles:** two LMS roles: Student (birthright) and Tutor (assigned). Administration happens in the Strapi admin's LMS extensions. There is no parent role and no LMS administrator role in the web app.
- **Functions:** Dashboard, Profile, My Classes, Announcements, Materials, Homework, Writing Submission, Submission Details, Online Tests, Practice, Progress, Marking, Marking Workspace, Publish Mark API, Test Insights (`docs/migration/lms/idambox-lms-role-function-api-catalogue.draft.json`).
- **Routes** (`apps/lms/src/app`): `/dashboard`, `/classes`, `/classes/[classId]`, `/announcements/[id]`, `/materials/[id]`, `/recordings/[id]`, `/homework`, `/homework/[id]`, `/homework-videos/[id]`, `/submissions/[id]`, `/tests`, `/tests/[id]` with `preview`, `result`, `analysis` and `insights`, `/practice`, `/practice/[subjectId]`, `/progress`, `/progress/mastery`, `/marking`, `/marking/[submissionId]`, `/profile`, the public `/enrol`, `/exam/[token]` and `/sign-in`.
- **Navigation:** v1.1 added a drawer below 1024px, breadcrumbs, actionable dashboards ("Next up"), shared page headers and state panels. The re-run UI review scored 21/24, but the implementing session ran it; this UAT is the independent check.
- **Reference data:** levels Grade 2 to Grade 7; subjects Maths, GA and English (`apps/backend/src/bootstrap/lms-reference-data.json`).
- **Seed:** `IDAMBOX_SEED_LMS=true` loads the catalogue, the reference data, the four development people (Student One, Student Two, Tutor One, Tutor Analyst) and two classes (Class A: English, Student One, Tutor One; Class B: Maths, Student Two, Tutor Analyst). `IDAMBOX_SEED_LMS_UAT=true` adds the Phase 7 scenario: a narrative writing homework with two criteria, a submitted essay by Student One, a module test and an entrance test (`seed-lms-uat-writing.ts`, `seed-lms-uat-class-content.ts`).
- **Known deferrals, not new findings:** the deferred v1.0 UAT (`phases/09-hardening-and-uat/09-UAT.md`, 18 tests) and its operator decisions D1 to D8; audit F2 (the video-upload contract gap and a live tus/Vimeo run); captions and transcripts (D5); exam links and images (D6); the data migration (MIG-01, MIG-02); impersonation (ADM-01); Tutor authoring (ADM-02); the LMS administrator role (ADM-03); deployment (DEP-01); dark mode (ADR 0012). Don't log these as new findings, but do say where the intended product depends on them, and record any of the 18 deferred tests you happen to pass or fail.
- **Known issues:** before logging an issue, check the 2026-11-25 UI review (`UI-REVIEW.md`, `CODE-AUDIT.md`, `LMS-UI-IMPROVEMENT-BACKLOG.md`), the Phase 14 `14-UI-REVIEW.md` and `14-REVIEW.md`, and the open items in `STATE.md` (for example RR-01, the UTC labels on test introductions and exam-link expiry). If it's already listed and still reproduces, reference it rather than logging a duplicate, and say whether v1.1 fixed it.

## Environment

- **Host:** macOS. Work from the repository root; use repository-relative paths in every deliverable.
- **Servers:** Strapi on port 1337 and the LMS web app on 3001. The operator may already have them running; reuse them.
  - **Check a port** with `lsof -nP -iTCP:<port> -sTCP:LISTEN`, and confirm with `ps -o command= -p <pid>` that the process belongs to this repository. Never stop another project's process.
  - **Start them** with the `strapi` and `lms` configurations in `.claude/launch.json`. Strapi is ready when `http://localhost:1337/_health` answers; the LMS is ready when `http://localhost:3001/sign-in` loads.
  - Strapi must run with `IDAMBOX_APP_LMS_ENABLED=true`, `IDAMBOX_SEED_LMS=true` and `IDAMBOX_SEED_LMS_UAT=true`, and the development identity bridge on. You can't read or edit `.env` files, so if Strapi starts without LMS routes or without the seed, stop and ask the operator to set the flags. That counts as blocked.
  - **Stop a server** by its PID from `lsof`, after checking its command line. `pkill -f "strapi develop"` can leave the child holding port 1337.
  - **Dev-mode timing:** the first visit to each route includes compilation. Judge speed on a second visit and treat timings as indicative. The dev overlay badge isn't a finding.
- **Themes:** the theme is compiled in at start (`IDAMBOX_LMS_THEME`, default `edbright`). Run the journeys in EdBright, which the 2026-11-25 review didn't render. If the operator can restart the LMS with `IDAMBOX_LMS_THEME=bproton`, spot-check the dashboards, a list, the marking workspace and the test player there; otherwise list it as an operator check.
- **Back up the database first.** The dev data is the SQLite file `apps/backend/.tmp/data.db`. Before you seed or create anything, stop Strapi, copy the file to `apps/backend/.tmp/data.pre-lms-uat.db`, and start Strapi again. Record the backup in the report.
- **Mail:** enrolment approval and exam links send mail. Use the stub mail provider, or Mailpit if the operator runs it; never a real mailbox.
- **Browser:**
  - Drive the app with the headless Playwright browser tools configured in `.mcp.json`. Any code file you hand them must sit under `.playwright-mcp/`.
  - Alternatively, run node scripts in `apps/lms/.tmp/audit/uat-product-gaps/` that use the LMS app's `@playwright/test`; run them with node from `apps/lms`.
  - Don't take screenshots in the built-in browser pane.
  - Open and look at every screenshot you cite.
- **Sign-in:** at `http://localhost:3001/sign-in`, the development identity chooser offers Student One, Student Two, Tutor One and Tutor Analyst. Use a separate browser context per actor. The isolated fixtures (`no-enrolment`, `tutor-student`) appear only in the test runtime; list them as operator checks if you can't reach them.
- **Accessibility:** use `@axe-core/playwright` in scripts. The v1.1 inventory gate already swept every route, so focus on states it couldn't reach: mid-test, a long essay, AI suggestions adopted, an expired exam link, a long roster, and empty states for a brand-new Student.
- **Working files:** keep raw screenshots, scripts and CSV files under `apps/lms/.tmp/audit/uat-product-gaps/`. Both that folder and `.playwright-mcp/` are gitignored.
- **Helpers:** you may hand read-only work, such as digesting documents, checking what the code supports, or researching competitor capabilities on public pages, to helpers. Drive the browser yourself, and never let a helper change data, write the seed or commit.

## Seeding the UAT data

The seed exists so that every screen has something realistic to show, and so the operator can rebuild the same world later.

**How**

- Extend the existing opt-in UAT seed pattern: new modules beside `apps/backend/src/bootstrap/seed-lms-uat-writing.ts` and `seed-lms-uat-class-content.ts`, gated by the same `IDAMBOX_SEED_LMS_UAT=true` flag and registered the way those are. Don't add a new flag.
- **Idempotent:** a second boot changes nothing. Find records by a stable key, and prefix every title with `UAT2:` so the operator can find and remove them.
- **No schema, contract or catalogue change.** Use only the existing `lms-*` content types and fields through the Document Service, as the existing seeds do. If the data you need can't be expressed without a schema change, that is a finding; don't work around it.
- **People:** the development identity chooser only signs in the four fixed people, and adding sign-in people needs a change to the identity bridge and a contract-gap record (`docs/contract-gaps/lms-domain-seeds-people.md`). So keep the four as the people you sign in as, and add fictional **background learners** who can't sign in but fill rosters, marking queues, insights and paging. Record "more sign-in personas (a second Tutor per class, a Year 11 student, a parent)" as a finding and an operator decision.
- **Test:** add one focused unit test beside the existing seed tests (`apps/backend/tests/lms-uat-scenario.unit.test.ts`) that proves the seed is idempotent and stays off without the flag. Run only that test and the backend typecheck. Nothing else.
- **Commit** the seed on its own before the testing areas, and record in `JOURNEYS.md` how to rebuild it: restore the backup, set the flags, boot Strapi.

**What**

Aim for one believable tutoring term, the current term of the current year. Check what the reference data allows first.

- **Classes:** about six, across Maths, English and GA and at least four year levels, including a Grade 2 class and a Grade 7 class. Tutor One teaches three classes, Tutor Analyst two, and one class has both. Student One is in two classes and Student Two in two, with one class shared, so isolation has something to test. Each class has 8 to 25 background learners.
- **Announcements:** past, current and expired ones, one long, one with a link.
- **Materials and recordings:** several PDFs (use the repository's existing PDF and playback test fixtures, never Vimeo), one large PDF, and one recording per class.
- **Writing homework:** every state across the classes: not started, draft saved, submitted, overdue, AI suggestions requested, marked but awaiting publish, published, and reset. Include one long essay and one with a rubric of four criteria. Background learners' submissions should fill a marking queue of more than one page.
- **Online tests:** upcoming, open, in progress, completed with results and analysis, and a timed test. Enough attempts by background learners for Test Insights to show a distribution. One test suitable for an exam link.
- **Practice and progress:** practice history for Student One and Student Two over several weeks, so the score trend and topic mastery show real shape, including one weak topic.
- **Enrolment:** pending, approved and rejected enrolment requests from fictional families, if the data model holds them.

## How to run the UAT

Work through the areas in order. Write to the deliverables as you go, not at the end, and commit after each area. Keep a progress checklist at the top of `JOURNEYS.md`, so an interruption loses nothing.

### 0. Orientation

Read `AGENTS.md`, `CONTEXT.md`, the workstream's `PROJECT.md`, `REQUIREMENTS.md`, `MILESTONES.md` and `STATE.md`, and skim `ROADMAP.md`. Have a read-only helper digest the rest and return conclusions:

- the locked decisions in `docs/migration/lms/MIGRATION-BRIEF.md` (D-01 to D-30) and the v1.1 phase CONTEXT files that stand between today's product and the intended one;
- the catalogue as a who-can-do-what table;
- the LMS entities in `docs/references/idambox-datamodel.jdl` (the `Lms*` entities), their fields and lifecycles, which you need for the seed, the dashboard metrics and the K checklist;
- the LMS operations in `docs/references/specification.json`, as the list of what the API can do today;
- the known issues listed above, with what v1.1 says it fixed.

Then check the servers, back up the database, write and commit the seed, boot Strapi with it, and sign in once as each actor.

### 1. First impressions (each actor, at 1440 and 375)

Land on the dashboard and use the navigation as a newcomer would. For each actor, record:

- the whole navigation tree: sections, labels, order, icons, counts and breadcrumbs;
- what each item actually opens;
- anything ambiguous, duplicated or meant for another role;
- whether the dashboard says what is due, what came back, and what to do next.

Capture now; propose in areas 7 and 8.

### 2. The Student journey (Student One, at 1440 then 375)

Walk P8 as a Student, through every Student route. At every step record: the intended step (cite the ID), what actually happens, how the Student knew what to do next, the clicks and waits, the words on screen, and anything a ten-year-old wouldn't understand.

- Find today's class, its schedule, the newest announcement and a material; open a PDF and a recording (P2).
- Find what is due this week, start a writing homework, save a draft, leave, come back, finish and submit (P3). Look for the rubric before submitting.
- Take an open online test: start, answer, leave mid-test, come back, finish; then read the result and the analysis (P4). Try the timed test, and let it run out.
- Do a practice session and see it in progress and mastery (P5).
- See a published mark and its feedback; confirm that an unpublished mark shows nothing, and check the network responses for `ai*` or `tutor*` fields (P6, P7).
- Use an exam link (P4) if one can be sent; otherwise mark it an operator check.
- Repeat the key steps at 375 and 768, as a Student on a phone or a tablet would.

### 3. The Tutor journey (Tutor One, at 1440 then 375)

Walk the Tutor's week, through every Tutor route.

- From the dashboard, find what needs marking, across three classes (N2).
- Open a class: roster, homework, tests and who hasn't submitted. Record how a Tutor would follow up a student who is behind (K11).
- Mark a writing submission: request AI suggestions, adopt some, undo one, edit, score each criterion, save, publish, then reset and publish again (P6). Do one mark on a 375 phone.
- Open Test Insights and the test preview, and say what a Tutor would do with them.
- Look for everything a Tutor needs and can't do in the web app today: create homework, set a due date, write an announcement, take attendance, message a family, write a report comment (K4, K5, K8, K10, K11).

### 4. The Admin and enrolment journey

- Submit public enrolments at `/enrol` as fictional families, including a parent enrolling two siblings and a student under 8 without an email address (P1, K1, K2, K6).
- Follow each enrolment to approval and the student's first sign-in, in the Strapi admin if you can reach it (see Limits), otherwise from the code. Record every step that needs a person, and how long it would take a front-desk administrator.
- Record what an administrator would expect to manage in a web portal and can't (K12, K13, K14).

### 5. Isolation and role checks

Run these as a light security check. Any failure is a blocker.

- As Student Two, open Student One's submission, test result, analysis, and a class Student Two isn't in, by direct URL.
- As Tutor Analyst, open a marking workspace and the insights for a class only Tutor One teaches.
- As a Student, open `/marking`, `/marking/[id]` and `/tests/[id]/insights` by direct URL.
- Reuse a used or expired exam link, and try another student's.
- Expect a permission-denied state or "Page not found", with none of the record's details in the page or the network responses.

### 6. K–12 capability sweep (job 3)

Go through the K list and the competitor research. For each capability, record the status in the LMS (built, partly built, not built), the evidence, the classification (essential, expected, differentiator), and what it would need: UI only, new Strapi operations and grants, or new content types (a contract-gap record). Put the result in `CAPABILITY-MATRIX.md`.

### 7. Dashboards and progress

Inventory every widget on the Student and Tutor dashboards, Progress and Mastery, and Test Insights:

- the question it answers;
- whether its numbers match the seed;
- whether it links to the list behind it;
- whether it helps someone act.

Then propose metrics for each audience: Student, Tutor, parent and business owner. Ground them in the data model, and for each one say whether today's data supports it or what's missing.

### 8. Navigation and information architecture

From area 1 and everything since, propose the navigation for each actor (Student, Tutor, and the future Parent and Admin), with section headings, labels and a one-line description of each item. Say what moves, merges or goes. Weigh it against how often each item was actually needed in the journeys. Pay attention to young Students, who need few items with plain names, and to Tutors, who need class-first and student-first ways in.

### 9. Cross-cutting checks

Along the way, and in a final sweep:

- the five screen states (loading, empty, populated, error, permission denied) wherever you meet them, including a brand-new Student with nothing yet;
- copy and terminology: plain language for children, consistent JDL terms, Australian spelling as the product uses ("enrol", "practise"), and local times rather than UTC;
- the core screens at 320, 375, 768, 1024 and 1440px;
- keyboard only, through the test player, a writing submission and the marking workspace;
- touch targets and reading level for the youngest year level;
- perceived performance: dashboard, a long roster, a large PDF and the marking queue.

## Recording findings

Give each finding in `FINDINGS.md`:

- **ID:** LUAT-001, LUAT-002, and so on.
- **Title:** one line.
- **Type:** Gap (the intended product needs it and it isn't built), Defect (built but wrong), UX (it works, but is confusing, slow or awkward), or Improvement (beyond the stated intent, but recommended).
- **Area:** navigation, dashboard, classes and materials, writing homework, online tests, exam links, practice and progress, marking and AI, enrolment, parents and families, timetable and attendance, communication, reporting, administration, data import and export, accessibility and responsiveness, performance, security and privacy, content and copy, or seed data.
- **Intent:** what it traces to: R1–R4, P1–P8, N1–N6, K1–K16, or "observation".
- **Severity, against the intended product:**
  - **blocker:** the intended flow can't be completed, or there is a security, isolation, mark-release or data-loss failure;
  - **major:** a core intended capability is missing or broken, or needs a workaround;
  - **minor:** it works but is wrong, inconsistent or awkward;
  - **cosmetic:** visual polish only.
- **Actors**, **route** and **theme**.
- **Steps**, **expected** (from the intended product) and **actual** (what you observed).
- **Evidence:** a screenshot path, an HTTP status, or other proof. Mark anything you inferred from code rather than observed as "inferred from code".
- **Recommendation:** the direction, not the implementation.
- **Impact:** one or more of:
  - UI only;
  - API: a new or changed Strapi operation and catalogue grant;
  - datamodel: shared backend, so it needs a `docs/contract-gaps/` record naming `csrm` and `lms` and the operator's approval;
  - a new dependency;
  - an operator decision: name it, and any locked decision it would reverse.
- **Related:** existing IDs (UX-xx, UIX-xx, ADM-0x, MIG-0x, D-xx, D1–D8, RR-01), phases or known issues.
- **Proposed phase:** the v2.0 phase it belongs to.

## Deliverables

Everything goes under `.planning/workstreams/lms/uat/product-gaps/`, next to this brief:

- **`REPORT.md`:** what the operator reads first; its contents are below.
- **`FINDINGS.md`:** the whole register, grouped by area, most severe first.
- **`FINDINGS.csv`:** the same register, one row per finding, in UTF-8 with a byte-order mark so it opens cleanly in Excel.
- **`JOURNEYS.md`:** the progress checklist, then the step-by-step log of each journey (intended step, what happened, actor, evidence). It also holds the seed description and how to rebuild it, the AI log, and the records you created.
- **`CAPABILITY-MATRIX.md`:** the K–12 capability sweep from area 6, with the competitor sources you used (public URLs only).
- **`V2.0-MILESTONE-INPUT.md`:** the input for `/gsd-new-milestone --ws lms` (see below).
- **`evidence/`:** JPEG screenshots for the findings. They are committed, so keep them lean: quality 70, cropped to what matters, about 300 KB each at most, and 60 images in total.

`REPORT.md` covers, in order:

1. **Summary:** a paragraph on how far today's LMS is from the intended product, with counts by type and severity.
2. **Top 15 gaps**, ranked by value to Students, Tutors and the business.
3. **The intended product** (P1–P8, N1–N6, K1–K16) as a table: built, partly built or not built, with finding IDs.
4. **What v1.1 fixed and what still reproduces** from the 2026-11-25 review.
5. **Dashboard and progress metrics proposal** (area 7).
6. **Proposed navigation** for each actor (area 8).
7. **Operator decisions:** every question only the operator can answer, each with options and your recommendation. For example: a Parent role and how it links to Students; the Admin web portal versus the Strapi admin (D-18, D-26); billing in or out of the portal; sign-in for children without email; new sign-in personas for UAT; AI on minors' work and parental consent; whether v2.0 waits for the v1.1 audit and the deferred v1.0 UAT.
8. **Operator checks:** anything you couldn't verify, with the steps to check it.
9. **Run facts:** the date, the starting commit and your commit range; the servers and whether you started them; the theme; the database backup path; the seed and how to rebuild it; AI requests used; the records you created; anything left running.

### `V2.0-MILESTONE-INPUT.md`

Write it for `/gsd-new-milestone --ws lms` and the planners after it, in the shape of the v1.1 brief (`audits/2026-11-25-ui-review/LMS-UI-IMPROVEMENT-BACKLOG.md`). It must stand on its own: a planner who never reads the report can start from it, and every claim points to a finding ID or a capability-matrix row.

1. **Milestone:** `v2.0`, a name, and the goal in two or three sentences.
2. **Why now:** what the UAT found, in five bullets at most.
3. **Target features**, grouped by theme, each with its priority (P0 to P3).
4. **Candidate requirements** with IDs in REQUIREMENTS.md's style. Reuse existing IDs (ADM-02, ADM-03, MIG-01 and the rest) where they fit; add new prefixes only where none do, for example `FAM-` for parents and families, `SCH-` for timetable and attendance, `COM-` for communication, `RPT-` for reports, `NAV-` for navigation. Each requirement is one observable sentence.
5. **Suggested phases**, numbered from 15, as vertical slices a user could see working, in waves with the reasoning. Put fixes to what already exists first, as a gap-closure phase. For each phase give:
   - a name, and the goal as a user story ("As a …, I want …, so that …");
   - the requirements it covers and the findings it closes;
   - three to eight observable success criteria;
   - its dependencies, and whether it's a UI phase;
   - its contract and datamodel impact, with the contract-gap records it needs;
   - the operator decisions to settle before planning;
   - a relative size: S, M or L.
6. **Constraints** that carry into every phase (from "How to judge", point 3).
7. **Out of scope for v2.0**, with the reason and where each item goes instead.
8. **Carry-ins:** the v1.1 audit, the deferred v1.0 UAT and D1 to D8, and audit F2: say which v2.0 phases depend on them.
9. **Operator decisions to settle first**, in order of how much they block.
10. **Milestone acceptance criteria:** how the operator will know v2.0 is done, including a repeat of this UAT's journeys.
11. **Evidence index:** where the report, findings, capability matrix and screenshots are.

## Rules for the deliverables

- **Zero AI attribution.** These files are committed. Never mention the tools, assistants or models used to run the test; write as a QA team would. The product's AI-assisted marking and "the configured AI provider" are product facts and fine to name.
- **Evidence over assertion.** Every finding needs evidence you have looked at, or is marked "inferred from code". Competitor capabilities cite a public URL.
- **No invention.** Where the data model or API can't support something, say what's missing. Don't design around the shared backend's contract.
- **Be specific and brief.** The operator writes v2.0 from this, so every sentence should help.

## Finishing

Stop when every area is covered and the deliverables are complete. Check that `FINDINGS.csv` matches `FINDINGS.md`, that the report's counts match the register, and that every Gap and Defect appears in a v2.0 phase or in the input file's out-of-scope list with a reason. Make the final commit, then confirm that `git status` shows none of your deliverables or seed files left uncommitted. Leave the servers running so the operator can look at the records, and say whether you started them. Keep the UAT records, and don't restore the backup.

Finish with a short summary in chat:

- counts by type and severity;
- the top ten gaps;
- the essential K–12 capabilities that are missing;
- the proposed v2.0 phases, in order;
- the seed, and how to rebuild it;
- AI requests used;
- the operator decisions needed;
- your commit range.

## Appendix A: the operator's words, verbatim

```text
Perform the hands-on user acceptance test (UAT) of IdamBox LMS application. We want to make the LMS application more user-friendly, clean, intuitive. Make the navigation clear for Students and Tutors to follow and do their tasks. Refer to https://www.bproton.com/#lms for the general product idea.
Create more UAT seeding data as required for doing the testing work.
Based on your UAT/UI/UX testing results, Create a .md file that I can use as an input file for the "/gsd-new-milestone --ws lms" command to create a new version 2.0 of LMS. Ensure that we include any missing essential capability that a k1-k12 LMS (for a tutoring business) web portal should support.
```

## Appendix B: the product page, summarised

The LMS section of https://www.bproton.com/ (read 2026-11-26) presents IdamBox LMS as an Education module: classes, homework, online tests and practice in one portal, with AI-assisted marking that Tutors publish. It names three people (Admin for enrolment and approval, Student and Tutor) and AI as a drafting assistant. It lists six capabilities, restated above as P1 to P6. It promises that AI proposes and a Tutor reviews, edits and publishes every mark, and that Students see only their own classes, work and published marks, on IdamBox's identity and security foundation. It doesn't mention K–12, parents, timetables beyond class schedules, attendance, billing, messaging or reports to families; those come from the operator's request and are the K list. Re-read the page when you start, in case it has changed.
