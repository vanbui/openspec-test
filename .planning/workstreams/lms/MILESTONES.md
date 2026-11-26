# Milestones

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
