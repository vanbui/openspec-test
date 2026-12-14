# Milestones

## v3.0 LMS v3.0 (Planned)

Created 2026-12-06 from v2.0's unstarted Phases 21, 22, 24 and 25, renumbered 22 to 25: notifications and messaging, Tutor authoring and homework types, reports and business oversight, and young learners and curriculum (13 requirements). FAM-06, subjects on the family enrolment form, joined on 2026-12-12 (14). To be scoped next (`ROADMAP.md`, "v3.0").

## v2.0 LMS Tutoring Portal (Shipped: 2026-12-13)

**Delivered:** The LMS is now a portal a K–12 tutoring centre can run on. Students have one place for what's due and one for what came back. Tutors work class-first. Parents see only their own children. The centre runs enrolment, people, classes, timetable, imports and exports in the web app, with an audit page.

**Phases completed:** 7 phases (15 to 21), 73 plans, plus Phase 15's part 1
**Timeline:** 2026-11-26 → 2026-12-13 (18 days)
**Change size (committed):** `apps/lms` 464 files, +56,578 / −21,692 lines; LMS backend source and tests 194 files, +30,766 / −2,144. The shared contract, seeds and clients also changed. No new runtime dependency.
**Requirements:** 47/48 satisfied; ENR-07 is partial. Audit `milestones/v2.0-MILESTONE-AUDIT.md`: status tech_debt.

**Key accomplishments:**
- Student clarity: autosaved writing, one To do list, one result page, their own state on every test, readable progress, and practice that counts towards mastery.
- Tutor workspace: class roster and gradebook, a page per Student, a filterable queue, "Publish and next", and versioned amendments to a published mark.
- Role navigation and Home pages for Students and Tutors, and a dated timetable with cancellations, make-ups and attendance.
- A Parent Role limited to linked children, one form for several children, and guardian consent that gates AI-assisted marking.
- An LMS Administrator Role with 49 operations in the web app: the whole enrolment lifecycle, people, classes, timetable, placement, CSV import with preview, and CSV or XLSX export. Five sets of Strapi admin screens were retired.
- An immutable audit page and a per-learner history of who opened the records.

**Closeout:** override_closeout. Phase 21 is human_needed: 13 manual UAT tests were accepted for a deferred run by vanbui on 2026-12-12. At the close the operator confirmed billing as out of scope, and accepted that a Student who transfers mid-term no longer sees results from the old class.

Known verification overrides: 2 newly acknowledged, 5 carried forward from a prior close (see STATE.md Deferred Items).

### Known Gaps

- **ENR-07** (an administrator approves or rejects an enrolment, and the family is told): the software is complete on automated evidence. Email to a real inbox and a real family contact (UAT tests 11 and 12) have not been run.
- **Acceptance criterion 2:** the journeys have not been repeated by hand with the new personas.
- **Acceptance criterion 6:** the capability matrix has not been re-run; K7 (billing) is decided.
- **Not run at the close:** the whole backend suite after the close-out fixes, the performance suite, live Keycloak journeys and GitHub CI. The operator will run the full suites after the close and fix what they find.
- **PostgreSQL gate run 2026-12-13 after the close, on the committed fixes (`566f87890`):** 97 test files, 4,626 of 4,632 passed, 0 skipped. The failures were in four files and came from the host, not the product: local settings with LMS seeding on (`lms-role-migration`, `lms-birthright-postgres`, `served-operations`) and a fixture's raw timestamp write outside UTC (`lms-tutor-workspace`). All four files pass on PostgreSQL with LMS seeding off, or with `TZ=UTC`. The four files' test setup was then fixed (seed flags pinned in both shared boot helpers, a `Date` in the fixture) and they pass under the host's own settings on the merged tree `2105387d7`.
- **Open defect (CSRM P22-E11), reproduced 2026-12-13 on `2105387d7`:** the relation-transaction fix `d8daac80e` makes some relation writes outside LMS wait 60 s for SQLite's only connection and fail. CSRM attachment upload returns 500 (`questionnaire-ai-proposals.integration`, two cases) and one owner update times out (`shared-view-governance.integration`). Both files run on SQLite only, so the PostgreSQL gate did not cover them. **Fixed 2026-12-14 in `2398f5978`:** the wait happens only when something has replaced `db.transaction` with a function bound to the real database, as those tests' doubles do; the real upload route is not affected. The wrapper now calls Strapi's own method. On SQLite the two CSRM files, the Tutor Role file and the attachment files pass (150 passed, 2 PostgreSQL cases skipped).

**Known tech debt:** the code scan `iam-write-discipline.unit` exceeds its 60 s limit (117 s alone, no violation found). Validation and security records are missing or incomplete for Phases 15 to 21. See the audit for the full list.

---

## v1.1 LMS UI Consistency and Usability (Shipped: 2026-11-26)

**Delivered:** Every LMS page uses one set of shared page, form, list and state components, guarded by lint. Every role lands on a page meant for it. Students and Tutors see what to do next from the dashboard. Tutors mark comfortably on a phone. AI stays advisory, and publish stays the only release.

**Phases completed:** 5 phases (10 to 14), 25 plans
**Timeline:** 2026-11-25 → 2026-11-26 (2 days), 79 commits on the branch (`1cc6aaaa`..HEAD)
**Change size:** `apps/lms` 183 files, +16,057 / −8,912 lines; plus the shared semantic-style guard (`packages/eslint-config`), `docs/guides/lms-voice-guide.md` and ADR 0012. No backend, contract or CSRM source change.
**Requirements:** 18/18 (UIX-01 to UIX-18) satisfied; 7/7 milestone acceptance criteria met. Audit `milestones/v1.1-MILESTONE-AUDIT.md`: status tech_debt, no blockers.

**Key accomplishments:**
- Role-correct journeys: every class-page module item opens a page meant for the viewer's role (Tutor materials and announcements are labelled non-links), with branded not-found, global-error and exam-link states on one `PublicFrame`.
- Design-system foundation: `PageHeader`, `DescriptionList`, `Field` over shadcn controls and the StatePanel family on every route, guarded by new `lms-*` lint rules (h1 owner, state owner, weights, sizes, px values) with CSRM's lint result unchanged.
- Marking workspace redesign: a sticky essay column on desktop, Essay/Marking/AI tabs on phones, and one sticky action bar with the publish-blocking reason inline. The release gate passes in fixture mode and against real Strapi.
- Dashboards and lists: Student "Next up", Tutor "To mark" per class, a filtering Awaiting publish tile, one `WorkListItem` pattern with `ScrollableTable`, and an accessible SVG progress chart with a table alternative.
- Navigation and polish: a drawer below 1024px, breadcrumbs on detail routes, a compact PDF toolbar, local times and a voice guide, and a full-inventory axe and overflow gate at 320/375/768/1440 in both themes. ADR 0012 keeps LMS light-only, and the re-run UI review scores 21/24 with no High findings.

**Closeout:** verified_closeout. Every phase VERIFICATION passed (targeted). The audit ran each suite the milestone touched in full once (LMS unit 1547/1547, the whole fixture E2E suite in both themes, development, enrolment and real-backend modes). It found and closed G-1, stale real-Strapi release assertions after the Phase 12 redesign (`cb1d7228`, 5/5 pass).

Known verification overrides: 0 newly acknowledged, 5 carried forward (v1.0 items).

**Known tech debt:** integration items T1 to T6 (test-analysis tables outside `ScrollableTable`; "Not provided" copy; one hand-rolled empty state; the exam intro `<dl>`; no breadcrumb in the test player, by design; `font-medium` headings). RR-01: online-test intro and exam-link expiry still shown in UTC. The 21/24 UI review is a self-review and needs an independent re-run. Intermittent tests: `video-playback:29` (pre-existing), `tutor-marking:563`, `scope-isolation:143` and the real-Strapi `exam-link:205`. The performance spec has not run since Phase 9. Nyquist: no validated VALIDATION.md for Phases 10 to 14, and no SECURITY.md (UI-only milestone, no authorisation change).

---

## v1.0 LMS Migration (Shipped: 2026-11-19)

**Delivered:** IdamBox LMS runs as its own Next.js application (`apps/lms`) on the shared Strapi backend. Students see only their own classes and work, and never see a mark until a Tutor publishes it. Tutors mark with advisory AI help. Admins enrol learners, send exam links and author content. CSRM keeps its speed and behaviour.

**Phases completed:** 9 phases, 141 plans (07-07 is a records-only plan with no summary file by design)
**Timeline:** 2026-10-20 → 2026-11-19 (31 days), about 780 LMS-scoped commits
**Change size:** `apps/lms` 316 files, +54,955 lines; plus LMS backend modules, shared packages, ADRs 0007 to 0010 and the `docs/contract-gaps/lms-*` records
**Requirements:** 68 v1 requirements mapped and implemented; the audit's strict three-source rule rates 6 satisfied, 42 partial and 20 unsatisfied, because phase verification reports are missing, stale or human_needed (audit `milestones/v1.0-MILESTONE-AUDIT.md`, status gaps_found)

**Key accomplishments:**
- Application-scoped authorization: IdamBox Role → Function → FunctionAPI per application, the `me/access?application=` effective-access read, token audience binding, and the operator GO gate (ADR 0007).
- Shared platform packages (web-auth, strapi-client, design tokens with EdBright and BProton themes, math-markdown, online-test grading) and a platform job runner instead of pg-boss (ADRs 0008, 0009).
- The LMS domain model in Strapi with record scoping that strips unreleased marks, and the LMS endpoints in the OpenAPI contract with `api:check` drift detection (ADR 0010).
- Student journeys (homework, writing, online tests with results only after release) and Tutor journeys (marking queue, AI writing feedback that is advisory only, publish as the only release).
- Public enrolment with admin approval, a Keycloak account with password setup, exam links, DOCX and OMR authoring, and admin video upload to Vimeo (quick task 261119-cxl).
- Phase 9 hardening: the milestone journey on real Strapi, an axe sweep of 27 routes in both themes, a performance baseline within CSRM's budgets, and a security review (238 threats, 0 open).

**Closeout:** override_closeout. Integration 11/12 and flows 7/8. Milestone audit finding F1 was fixed before the close (`28fd56c6`, the admin session is checked before the 500 MiB video parse).

Known verification overrides: 5 newly acknowledged, 0 carried forward (see STATE.md Deferred Items).

### Known Gaps

- No current, passed VERIFICATION.md for any phase. Phases 3, 4, 6, 7, 8 and 9 have none (EVIDENCE.md instead), Phase 5's is stale, and Phases 1 and 2 are human_needed.
- TUT-01 to TUT-05: "implemented; phase verification pending". QA-05: UAT and audit pending at the close.
- Operator UAT: `phases/09-hardening-and-uat/09-UAT.md` (18 tests, including the Phase 7 and Phase 8 carry-ins) accepted for a deferred run by vanbui on 2026-11-19. All tests are still pending; decisions D1 to D8 are open.

**Known tech debt:** CSRM E2E 17 failures, put down to `csrm` commits after its last gate (D8). Backend suite re-run only for the two files that failed. The video upload has no contract-gap record and no live tus/Vimeo run (F2). Phase 7 evaluation review 59.76/100. Nyquist records are not compliant in any phase. See the audit for the full list.

---
