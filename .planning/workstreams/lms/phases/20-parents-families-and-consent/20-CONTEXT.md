# Phase 20: Parents, families and consent - Context

**Gathered:** 2026-11-28
**Status:** Discussion complete. All four operator gates decided 2026-11-28 by vanbui (`20-GATE.md`): decisions 1, 5 and 8 option A (existing learners "not given"), and the datamodel and contract record approved as written. Ready for the UI contract and planning.
**Mode:** Unattended (`--auto`). Gray areas were settled by choosing the option that fails closed and stays nearest the approved v1.0 to v2.0 contracts.

<domain>
## Phase boundary

FAM-01 to FAM-05 and QA-08 only (`.planning/workstreams/lms/REQUIREMENTS.md`; Phase 20 of `.planning/workstreams/lms/ROADMAP.md`). A parent is linked to their children and sees only them: each child's sessions, due work, published marks, attendance and progress. A family enrols several children in one form with each child's date of birth, year level, school, subjects and consents. Guardian consent governs AI-assisted marking. The centre sees who opened a learner's records, and the retention period is documented and applied. The development chooser gains five personas.

Phase 19 has landed (2026-11-28), so the parent session and attendance views (FAM-02, and SCH-03/SCH-05's parent half) are built here on its reads.

Out: Tutor–parent messaging (COM-03, deferred); notifications to parents (Phase 21, which will read the `COMMUNICATION` consent recorded here); children without email (decision 6, CUR-03, Phase 25); the LMS Administrator Role and web-app family administration (decision 2, ADM-03, Phase 23); enrolment rejection with a reason (ENR-07, Phase 23); term reports (Phase 24).

This discussion writes records only. It changes no production code, specification, JDL, content type or grant.
</domain>

<decisions>
## Decisions and reasons

### Gates and scope

- **P20-01:** Stop after this context and the four records, awaiting the operator. Reason: ROADMAP "Decisions first" names decisions 1, 5 and 8 for this phase, all open; the phase adds content types, a Role and operations, which need an approved `lms-` contract-gap record (hard constraint 5 of the LMS brief). Each decision has its own record because the operator may answer them separately; the datamodel record implements option A of all three and lists what changes if one goes the other way.
- **P20-02:** Keep everything landed in Phases 10 to 19: centre time, the uniform 404 and refusal copy (QA-06), the StatePanel family, WorkList and ScrollableTable, Phase 18's role navigation and its union rule, Phase 19's sessions and attendance reads and their row shapes.

### Parent Role and linking (decision 1, recommended option A)

- **P20-03:** A third LMS Role, `Parent`, explicit and LMS-only. Reverses D-26 for this Role; the LMS Administrator stays with decision 2. — **Reversibility:** one-way (a Role and a type in the datamodel).
- **P20-04:** A guardian is their own IdamBox User, linked many-to-many to Students by a new `lms-guardian-link` (ACTIVE or REVOKED, relationship, source). Reason: option B (the child's login) breaks attribution, consent and siblings.
- **P20-05:** Parents also hold the Student birthright (every active LMS user does). With no class membership their Student scope is empty and the Phase 18 navigation hides Student entries; no birthright change is needed. Fails closed.
- **P20-06:** `lms-record-scope` binds branches to Roles: Student from the birthright, Tutor only from the `Tutor` Role, Parent only from the `Parent` Role. Today any explicit LMS Role holding an operation takes the Tutor branch, which would put a Parent there. Parent Functions are disjoint from Student and Tutor Functions.
- **P20-07:** Family reads are new operations under `/api/v1/lms/children/{studentId}/…` plus `/me/children`, not parent branches on the existing Student reads. Reason: additive, no change to any existing operation's parameters, and the child is always explicit and checked against an ACTIVE link per request. Same row shapes and release projection as the Student reads.
- **P20-08:** What parents don't get: `onlineLink` (stays with class members), submission text, answers, `isCorrect`, `ai*`, unpublished `tutor*` and `finalScore` (D-14), the Tutor attendance note. Parents never act as the child: no submission, attempt, practice or profile writes.
- **P20-09:** Links are made by approving a family enrolment (which provisions or reuses the guardian by email and assigns Parent) or by centre staff in Strapi admin (LMS-gated, decision 2 option A's pattern) until ADM-03. Parents can't link themselves.

### Consent (decision 5, recommended option A)

- **P20-10:** `lms-learner-consent`, one current row per learner and kind (`AI_MARKING`, `MEDIA`, `COMMUNICATION`), every change appended as `CONSENT_RECORDED` with old and new values.
- **P20-11:** Default for existing learners: not given, so AI suggestions are refused for them until a guardian or the centre records consent. Fails closed; seeds record consent for the seeded Students so existing AI journeys keep working there. The "given until withdrawn" alternative is in the record for the operator.
- **P20-12:** Enforced in Strapi: the AI request refuses with 409 `AI_CONSENT_REQUIRED` inside the enqueue transaction, and the job re-checks before calling the provider. Drafts already produced stay as advisory text.
- **P20-13:** The Tutor submission read gains `aiConsent`; the workspace replaces "Request AI suggestions" with a plain explanation when it is `NOT_GIVEN` (success criterion 4). Hand marking is unchanged.
- **P20-14:** Only `AI_MARKING` is enforced in this phase; `MEDIA` and `COMMUNICATION` are recorded and shown, and the phases that use them enforce them (Phase 21 for communication).
- **P20-14a:** Carry-in D4: correctness flags never leave the system (DOCX enrichment keeps sending only `{ order, body }`); recorded in the consent record, item 8, for the operator to confirm. Carry-in 7.7 (quality with a configured provider) stays an operator UAT item; this phase builds and tests on the deterministic provider.

### Family enrolment (FAM-03)

- **P20-15:** A new public `POST /api/v1/lms/family_enrolments` with a guardian block, campus, accepted privacy-notice version and one to six children (name, optional email, date of birth, year level, school, subjects, three consents). Each child is its own PENDING `lms-enrolment` grouped by a new `lms-family-enrolment`; the uniform `{ accepted: true }` response stays. `lms/create-enrolment` stays served but the web form moves to the family operation.
- **P20-16:** The duplicate rule on the family path becomes name plus date of birth per campus among PENDING leads, as decision 9's record said Phase 20 would.
- **P20-17:** A child without an email is stored (guardian email as contact, `childHasOwnEmail: false`), and its approval is refused until decision 6 lands (Phase 25), so no child is provisioned onto a parent's email (LUAT-003, LUAT-005).

### Personas (decision 8, recommended option A)

- **P20-18:** Five personas with fixed subjects, behind `IDAMBOX_SEED_LMS` and the development identity: Year 2 Student, Year 11 Student (in the Grade 7 class until decision 10 adds Year 11 subjects), Tutor Two (second Tutor for c1 and c3), Parent One (Student One and the Year 2 Student, in different classes), New Student (nothing). The realm import gains matching users and the midPoint digest pin is refreshed.
- **P20-19:** Seeds add the guardian links, the consents the AI journeys need, and one pending two-child family enrolment for the approval journey.

### Access history and retention (FAM-05)

- **P20-20:** `LEARNER_RECORD_OPENED` events on every parent child read, the Tutor Student page, the Tutor's opening of a submission and Strapi admin opening of a learner profile or enrolment, deduplicated per actor, learner and resource per hour. The centre reads them, with consent and link history, in an LMS-gated Strapi admin "Learner history" page until ADM-03.
- **P20-21:** Retention, proposed for the operator: record-opened events 24 months, deleted by a daily job (the first deletion from the event log, limited to that type); everything else kept while the learner exists. Written in `docs/privacy/lms-retention.md` and linked from the privacy notice on `/enrol`.

### Web app

- **P20-22:** Parent navigation (Phase 18 pattern): Home (each child's next session, due work and latest published result), Timetable, To do, Results, Attendance, Progress, Consents, with a child switcher held in the URL (`?child=`), never in a cookie. A Parent who is also enrolled or a Tutor gets the union. Every page keeps its own server check and answers 404 for a child who is not linked (D-25, QA-06).

### Verification and validation

- **P20-23:** The phase changes `apps/backend` (types, routes, policy branch selection, catalogue, admin, seeds, a job) and the shared contract, so before execution `git log HEAD..main -- apps/backend` is checked and `main` merged in if it has backend changes. Targeted validation: backend tests of the new modules and routes; the authorization-matrix, record-scope and served-operations tests (the branch-selection change reaches every LMS operation, so the whole record-scope test file runs); the writing feedback tests (item 10); the enrolment and public tests; `pnpm --dir apps/csrm api:check`; LMS typecheck, lint, related unit tests and the E2E specs of the changed screens (family form, Parent journeys, marking workspace consent state), axe at 320, 375, 768 and 1440 in both themes. The CSRM performance spec runs only if research finds the branch-selection or grant-loading change on a path it measures.
- **P20-24:** Success criterion 6 (isolation with a parent persona) is an E2E and integration check: Parent One against another family's child by direct URL and by API, revoked link, sibling switch, and no unpublished mark or `ai*` field in any response or page.

### Implementation discretion

Component structure, the child switcher's exact form within P20-22, the admin page layouts, and event payloads beyond the named fields.
</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Gates and records
- `docs/contract-gaps/lms-phase-20-parent-role.md` — decision 1
- `docs/contract-gaps/lms-phase-20-ai-consent.md` — decision 5
- `docs/contract-gaps/lms-phase-20-personas.md` — decision 8
- `docs/contract-gaps/lms-phase-20-families-consent.md` — datamodel, operations, grants, admin, retention; must be approved before execution
- `docs/contract-gaps/lms-phase-15-enrolment-duplicate-rule.md` — the duplicate rule this phase revisits
- `.planning/workstreams/lms/ROADMAP.md` — Phase 20 entry and "Operator decisions to settle first"
- `.planning/workstreams/lms/uat/product-gaps/REPORT.md` §7 — decisions 1, 5 and 8
- `.planning/workstreams/lms/uat/product-gaps/FINDINGS.md` — LUAT-001, LUAT-004, LUAT-042, LUAT-055

### Rules
- `ClaudeCodexPrompt.LMS.md` and `SingleAgentPrompt.md`
- `docs/migration/lms/MIGRATION-BRIEF.md` — D-06, D-14, D-25, D-26, D-27
- `docs/contract-gaps/lms-role-birthright.md` — the birthright every Parent also holds
- `docs/contract-gaps/lms-domain-seeds-people.md` — the D-27 people decision 8 amends

### Code
- `apps/backend/src/policies/lms-record-scope.ts`, `apps/backend/src/lms/scope/` — branch selection and descriptors
- `apps/backend/src/bootstrap/seed-lms-data.ts` — catalogue count validation
- `apps/backend/src/lms/enrolment/` — pending and approval provisioning
- `apps/backend/src/lms/writing/feedback-*.ts` — the AI request and job
- `apps/backend/src/lms/audit/event-log.ts` — append-only events
- `apps/backend/src/keycloak/development-fixture-subjects.ts`, `docker/keycloak/import/idambox-realm.json`, `docker/midpoint/e2e/journey-seed.test.mjs`
- `apps/lms/src/features/enrolment/`, `apps/lms/src/features/marking/`, `apps/lms/src/features/shell/`, `apps/lms/src/lib/auth/development-adapter.ts`
</canonical_refs>

<deferred>
## Deferred Ideas

- Tutor–parent messages (COM-03, decision 7).
- Notifications to parents (Phase 21).
- Children without email: managed child accounts (decision 6, Phase 25).
- Web-app family administration and the LMS Administrator Role (ADM-03, Phase 23).
- Adult learners recording their own consent.
- A web-app access-history view for parents.
- Migrating the guardian strings on learner profiles and enrolments into guardian links.
</deferred>

---

*Phase: 20-parents-families-and-consent*
