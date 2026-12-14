# Phase 21: Admin web portal and enrolment lifecycle - Context

**Gathered:** 2026-12-06
**Status:** Discussion complete; stopped at the contract gate. Pending operator approval of `docs/contract-gaps/lms-phase-21-admin-operations.md`.
**Mode:** Unattended (yolo), explicitly authorized to settle every remaining gray area and record its reason. Decision 2 is carried forward, not reopened.

<domain>
## Phase boundary

The centre runs enrolments, people, families, classes, timetable, placement and data in the LMS web app, with an audit view. Scope: Phase 21 of `.planning/workstreams/lms/ROADMAP.md`, ADM-03, ENR-07, ENR-08, ADM-04 and ADM-05. This is the former Phase 23 and the last v2.0 phase. The original migration PHASES.md supplies the standing gate, not this phase’s scope.

No content authoring, general notifications, managed child sign-ins, impersonation, production ETL or CSRM feature work. This discussion changes no code, specification, JDL, content type, seed or grant.
</domain>

<decisions>
## Decisions and reasons

### Gate and authority

- **P21-01:** Stop at the new operations contract gate. Decision 2 items 1–8 and its six choices are fixed; only D-26’s already approved reversal applies. Reason: a Role-shape approval is not approval of new operations or datamodel changes.

### Scope and numbering

- **P21-02:** ADM-03, ENR-07, ENR-08, ADM-04 and ADM-05 define the boundary; QA-07’s rejected-enrolment fixture is a carry-in. Notifications are now v3.0 Phase 22 and content authoring v3.0 Phase 23. Reason: the current roadmap supersedes phase numbers in the Phase 19 and 20 contexts; PHASES.md is v1.0 plus the continuing standing gate.

### Role and navigation

- **P21-03:** Use role.lms_administrator, LMS Administrator, application lms, birthright false, the eight function.admin.* Functions fixed in decision 2, plus dashboard and profile. Keep union navigation, empty Student scope without class membership and disjoint Admin operations. Reason: one operational Role with future splits by grants.

### Authorization

- **P21-04:** Add a Role-bound Admin branch, never infer it from any explicit Role, Strapi admin access or a caller-supplied flag. Every operation has a descriptor and field allowlist. Whole-centre means every LMS campus, not every IdamBox identity or another application. Reason: fail closed and retain D-06.
- **P21-31 (orchestrator review, 2026-12-06):** No self-administration. No portal write may target the actor's own person: no self Tutor grant or revoke, no adding oneself as a class Tutor (by edit or by import), no guardian link, consent or profile write where the actor is a party, no lifecycle action on the actor's own enrolment, no own roll entry. Each is refused with 409 `SELF_ADMINISTRATION_REFUSED` in the service transaction (contract record §13). Reason: otherwise an Administrator could give themselves marking and publish rights, which gets round "published results only" and the rule that only IAM or a superuser changes an Administrator's own access.

### IAM confirmation

- **P21-05:** Record the evidence-based conclusion that the existing generic LMS Role grant path can grant the new explicit Role without IAM types, grants or SCIM changes; require operator confirmation at the gate. Portal Role writes are limited to Tutor and preserve all other Roles. Reason: LMS administration cannot become identity administration.

### API surface

- **P21-06:** Use dedicated /api/v1/lms/admin operations, with exact operation ids, FunctionAPI ids, descriptors and shapes in the contract record. Keep existing Student, Tutor and Parent responses and grants. Reason: an Admin must never inherit a Tutor projector or publish permission.

### Enrolment model

- **P21-07:** Keep enrolmentStatus PENDING, APPROVED, REJECTED as the application decision; add a separate lifecycleStatus for APPLICANT, WAITLIST, TRIAL, PLACEMENT, ENROLLED, WITHDRAWN, TRANSFERRED and REJECTED. Keep a per-class, per-term enrolment row and predecessor links. Reason: existing approval and identity semantics survive while history is explicit. Reversal needs a data migration.

### Approval and identity

- **P21-08:** Approval must select a class in its term or a campus/subject-level waitlist. Provision only through the existing guarded enrolment boundary, attributed to the IdamBox actor instead of a fabricated Strapi admin id. Never match a learner to an existing identity by email alone. Preserve the own-email refusal until Phase 25. Reason: prevent identity takeover and premature class access.

### Rejection

- **P21-09:** Only a PENDING application can be rejected; require a family-safe reason, append the decision event and create a contact task. No user, guardian Role or class membership is created. Reason: rejected leads can lack an IdamBox User, which the current event writer requires.

### Trials

- **P21-10:** Book one SCHEDULED trial session from an approved WAITLIST row, with a supervised trial outcome ATTENDED, NO_SHOW or CANCELLED; no normal class membership or work access. Completing a trial returns to WAITLIST; enrolment is an explicit placement action. Reason: a trial must not silently grant a term of access.

### Placement tests

- **P21-11:** An approved waitlisted learner can enter PLACEMENT with an ENTRANCE online test assignment and the existing expiring exam link, then return to WAITLIST for a human class decision. No automatic approval or placement by score. Reason: preserve exam capability and release boundaries.

### Waitlist

- **P21-12:** Approval into WAITLIST provisions the learner and family safeguards but grants no class membership. Track campus, subject-level and term; order by waitlistedAt then documentId. No automatic capacity promotion. Reason: deterministic, auditable placement without inventing capacity management.

### Withdrawal

- **P21-13:** An approved lifecycle row can be withdrawn with a reason; remove membership only when no other ENROLLED row requires that learner/class relation. Revoke outstanding placement capabilities for the row; preserve work, attendance and results. Reason: access ends without deleting history.

### Re-enrolment and transfer

- **P21-14:** Term re-enrolment creates a PENDING successor for the same verified learner, requiring explicit approval; transfer atomically closes the old row as TRANSFERRED and opens an ENROLLED successor in the same term. Lock learner and affected classes in stable order and reject duplicate active membership. Reason: preserve class/term history and avoid duplicate provisioning.

### Family contact

- **P21-15:** Before v3.0 notifications, the portal shows an outstanding family-contact task per decision and a family-safe summary including rejection reason. Staff tell the family by phone or in person and record channel, contactedAt and a short outcome; EMAIL is accepted only with a successful real send reference, never a stub result. No decision is labelled communicated before that acknowledgement. Reason: meet ENR-07 without pretending an automated notification system exists.

### People and families

- **P21-16:** Manage learner profile fields, existing guardian links, paper consents and Tutor Role grants/revokes; read learner history in the portal. Identity names, email, activation, protected users and Administrator grants remain with their identity owner. Reason: retain Phase 20 capabilities while retiring their Strapi operational path.

### Classes and timetable

- **P21-17:** Create and edit operational class fields, assign active Tutors and read rosters; membership changes only through enrolment lifecycle actions. Reuse Phase 19 generation, cancellation, move and make-up rules and centre time. Include reasoned centre roll corrections after the Tutor window. Reason: front desk needs the whole operational job without bypassing attendance guards.

### Assignment split

- **P21-18:** Move only ENTRANCE assignments and their send/revoke operations into the portal. PLACEMENT is a lifecycle purpose of ENTRANCE, not a competing testType. Strapi assignment pages and routes must filter and refuse ENTRANCE; retain MODULE assignments and module exam-link actions under content-authoring permissions until v3.0 Phase 23. Reason: both reads and writes must enforce the split.

### Import shapes

- **P21-19:** Three UTF-8 CSV templates: Students, families and classes. Students import creates PENDING applications, not active accounts; families group rows by file-local familyKey and childKey; classes resolve existing reference ids and Tutor assignments. Maximum 500 rows/2 MiB, including the mandatory 50-Student case. Reason: no hidden identity or grant migration.

### Import preview and commit

- **P21-20:** Preview validates the complete file and shows every row/error without domain writes. Use an actor-bound, expiring server preview with a digest; commit requires a clean preview and revalidates all references and duplicates transactionally. No partial commits, silent updates or password/Role columns. Reason: reviewable imports and safe replay.

### Export projections

- **P21-21:** Roster, gradebook and results each support CSV and XLSX with fixed columns in the contract. Every unreleased result is Not released, with blank score and feedback; no draft fields or answer keys. Use a POST download so an audited action is explicit. Reason: preserve published-only access and prevent accidental exports on prefetch.

### XLSX dependency

- **P21-22:** Choose write-excel-file using its Node entry, one new direct runtime dependency in apps/backend for genuine typed XLSX output. Its maintained changelog records releases on 2026-12-05. CSV cannot meet the XLSX success criterion, and custom ZIP/XML is avoidable maintenance. Pin and verify the supported release during implementation; add no spreadsheet reader. Reason: bounded, export-only dependency.

### Audit model

- **P21-23:** Extend the existing append-only lms-event-log rather than create a second audit store. Permit a null subject only for trusted centre operations, with an authenticated actor and target required. Events include action, target, time, reason, safe before/after and correlation id; learner events retain their subject. Reason: rejection, classes and imports do not always have a learner user.

### Audit reads

- **P21-24:** Provide a paginated, filterable Admin audit view and a learner history read. Audit every write, export and import preview; log record opens under Phase 20 hourly deduplication. Do not recursively audit the audit-list read. No arbitrary event payload dump. Reason: ADM-05 with bounded writes and no secret leakage.

### Retire operational admin paths

- **P21-25:** The job’s passing portal E2E is a prerequisite to removing the matching Strapi page, action and route in that same plan. Guard content-manager and low-level writes for portal-owned lifecycle, membership, family and LMS Role links, including inverse relation edits. Platform superusers retain platform access; restoration of an operational path needs a deliberate amendment. Reason: one path and audit trail.

### Personas and fixtures

- **P21-26:** Add Administrator One (centre operations) and Administrator Two (also Tutor and Parent), retaining all existing personas. Include grant/revoke fixtures, a second campus, trial, waitlist, placement token, withdrawn, transferred and next-term rows, a 50-Student CSV and QA-07 rejection through the real service. Reason: prove scope, isolation and every lifecycle branch.

### Portal presentation

- **P21-27:** Use capability-gated Admin Home, Enrolments, People, Classes, Timetable, Placement, Data and Audit navigation with URL filters, centre dates and Phase 18 union behavior. Reuse StatePanel and ScrollableTable, semantic tokens, accessible confirmations and both themes at mobile/desktop. Reason: carry the existing shell and avoid mixing operational actions into Student pages.

### Verification

- **P21-28:** Each future plan includes the PHASES.md standing gate: reached backend tests and authorization-matrix for route/policy/grant changes, CSRM typecheck and reached tests, performance checks when a measured path changes, and approved records for contract/type changes. Include served-operations, both catalogue copies, API checks, negative grants, lifecycle races, audit atomicity, preview staleness and E2E in both themes. Reason: shared backend safety is part of every plan.

### Reversibility

- **P21-29:** Do not delete legacy enrolment fields or class relations. Backfill approved rows only from unambiguous evidence; flag ambiguous historical placement for review without inventing history or changing access. Schema and audit changes are one-way once used; retirement can be restored only with guarded audited paths. Reason: rollback must preserve evidence and authorization.

### Stop and handoff

- **P21-30:** This run changes documentation only, makes no commit and does not start UI or planning. Implementation discretion is component structure and internal service factoring only; any contract deviation needs an amendment. Reason: operator approval of the concrete record remains outstanding.

</decisions>

<canonical_refs>
## Canonical References

**Downstream readers must read these before planning or implementing.**

- `AGENTS.md` — engineering and shared-backend rules.
- `.planning/PROJECT.md` — GSD Workstreams and shared-backend approval.
- `.planning/workstreams/lms/PROJECT.md` and `.planning/workstreams/lms/REQUIREMENTS.md` — project boundary and requirement sentences.
- `.planning/workstreams/lms/ROADMAP.md` — current Phase 21 and v3.0 numbering.
- `docs/migration/lms/MIGRATION-BRIEF.md` — D-01 to D-30; existing approved reversals only.
- `docs/migration/lms/PHASES.md` — standing gate in every plan’s verification.
- `docs/migration/lms/SOURCE-INVENTORY.md` and `docs/migration/lms/CONTENT-TYPE-MAP.md` — source dispositions and target terminology.
- `docs/contract-gaps/lms-phase-21-admin-portal.md` — fixed decision 2, items 1–8 and six choices, read in full.
- `docs/contract-gaps/lms-phase-21-admin-operations.md` — proposed operations and model; approval required.
- `docs/contract-gaps/lms-phase-19-timetable-attendance.md` and `docs/contract-gaps/lms-phase-19-schedule-maintenance.md` — schedule behavior and the temporary admin path now replaced.
- `docs/contract-gaps/lms-phase-20-families-consent.md` and `docs/contract-gaps/lms-phase-20-parent-role.md` — family approval, links, consents and published-only projection.
- `.planning/workstreams/lms/phases/19-timetable-and-attendance/19-CONTEXT.md` and `.planning/workstreams/lms/phases/20-parents-families-and-consent/20-CONTEXT.md` — inherited decisions, with phase numbers interpreted through the current roadmap.
- `docs/references/specification.json` and `docs/references/idambox-datamodel.jdl` — existing contract and domain names; this run does not edit them.
- `apps/backend/src/bootstrap/idambox-lms-role-function-api-catalogue.json` and `docs/migration/lms/idambox-lms-role-function-api-catalogue.draft.json` — keep catalogue copies aligned after approval.
- `docs/design/csrm-design-direction.md` and `docs/adr/0009-swappable-design-tokens.md` — semantic UI values and LMS themes.
- `SingleAgentPrompt.md` — targeted validation scope; session instructions override its commit behavior.
</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets

- `apps/backend/src/lms/enrolment/approve.ts`: locked-lead provisioning and guarded transition; currently requires a Strapi admin user and refuses email collisions. Adapt its trusted actor boundary, never fake an admin identity.
- `apps/backend/src/lms/family/`: guardian linking, consents, family admission, access history and retention. Preserve own-email and active-guardian safeguards.
- `apps/backend/src/lms/timetable/`: centre-time generator, change services, attendance and trusted-write guards.
- `apps/backend/src/lms/admin/assignments/` and `apps/backend/src/lms/admin/exam-links.ts`: assignment eligibility, token delivery and revocation; currently mixes MODULE and ENTRANCE and assumes APPROVED enrolment.
- `apps/backend/src/lms/audit/event-log.ts`: append-only, deduplicated writer currently requires an existing subject user. The rejection and centre-operation gap is explicit in P21-23.

### Established Patterns

- `apps/backend/src/policies/lms-record-scope.ts` and `apps/backend/src/lms/scope/`: Role-specific branches and per-operation descriptors; add Admin explicitly, retaining all other branches.
- `apps/backend/src/platform/`: app-scoped grants, cache invalidation, job runner and mailer. Role writes use Document Service invalidation and existing ownership invariants.
- `apps/lms/src/features/shell/`, `apps/lms/src/features/enrolment/` and `packages/strapi-client/`: capability navigation, server pages/actions and typed transport.

### Integration Points

- `apps/backend/src/api/lms-enrolment/`, `apps/backend/src/api/lms-class/`, `apps/backend/src/api/lms-event-log/` and `apps/backend/src/api/lms-online-test-assignment/`: additive model changes described in the proposed record.
- `apps/backend/src/admin/app.tsx`, `apps/backend/src/lms/family/admin.ts` and the LMS admin registrations: operational page retirement plus server-side route removal and content-manager guards.
- Source enrolment controller and test-assignment pages were inspected read-only; their identity conventions are not carried into the target.
</code_context>

<specifics>
## Specific Ideas

The enrolment queue must show decision state, lifecycle state and outstanding family contact separately. A preview of 50 Students is a reviewable table before any applications are created. The audit view shows a named actor, action, target and reason, not raw event JSON.
</specifics>

<deferred>
## Deferred Ideas

- General notification preferences, automated delivery and messaging: v3.0 Phase 22.
- MODULE assignment and content authoring retirement: v3.0 Phase 23.
- Reports and managed child sign-ins: v3.0 Phases 24 and 25.
- Per-campus Admin scope, capacity automation, production ETL and identity editing.
</deferred>

---

*Phase: 21-admin-web-portal-and-enrolment-lifecycle*
