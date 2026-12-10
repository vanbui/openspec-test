# lms: Phase 21 admin web portal versus Strapi admin (decision 2)

**Status:** Decided by the operator (vanbui) on 2026-12-06 before the Phase 21 discussion. Option (a) applies, with Strapi admin retirement and the six choices below (see "Operator decision"). This record settles the decision and the Role's shape. The operations, record-scope descriptors, lifecycle states and import and export shapes go in the Phase 21 contract record, which needs its own approval before any change.
**Affected workstreams:** `lms` owns the change: a fourth LMS Role, its Functions and FunctionAPIs, an Admin record-scope branch, and the retirement of LMS-gated Strapi admin pages. `csrm` reads none of it, but the change reaches shared backend code, so it is named under the shared-backend rules (`.planning/PROJECT.md`, "GSD Workstreams"). That code is the LMS catalogue seed and its validation, the `lms-record-scope` branch selection, the shared admin entry `apps/backend/src/admin/app.tsx` and Role usage on the shared IdamBox User. `iam`: the LMS Administrator Role is granted through IAM or by a platform superuser, the same way Tutor is granted today. No IAM type, grant or SCIM change is expected; confirm this at the Phase 21 discussion.
**Roadmap decision:** §9 decision 2 (REPORT.md §7, decision 2), admin web portal versus Strapi admin. It reverses D-26 for the LMS Administrator Role and keeps D-18 for content authoring until v3.0's Phase 23 (ADM-02). Requirements ADM-03, ENR-07, ENR-08, ADM-04 and ADM-05. Findings LUAT-005 and LUAT-049. Capabilities K6, K12 and K14. Decision 2's Phase 19 part (`lms-phase-19-schedule-maintenance.md`, option A) was a temporary arrangement "until ADM-03". This record ends it.

## Gap

The LMS web app has three Roles: Student (birthright), Tutor and Parent. Centre administration happens in Strapi admin, through content-manager records and eleven LMS-gated admin actions:

| Strapi admin action | Kind | After Phase 21 |
|---|---|---|
| `admin::lms.enrolment.approve` | Operations | Moves to the portal; retired in Strapi admin |
| `admin::lms.families.manage` | Operations | Moves; retired |
| `admin::lms.learner-history.read` | Operations | Moves; retired |
| `admin::lms.sessions.generate` | Operations | Moves; retired |
| `admin::lms.sessions.change` | Operations | Moves; retired |
| `admin::lms.exam-link.send` | Operations (placement tests, success criterion 2) | Moves; retired |
| `admin::lms.test-assignment.manage` | Mixed: entrance and placement assignments are operations, module test assignments are authoring | Entrance and placement part moves with exam links. The split is settled at the Phase 21 discussion |
| `admin::lms.online-test.author` | Content authoring | Stays until v3.0 Phase 23 |
| `admin::lms.online-test.import` | Content authoring | Stays until v3.0 Phase 23 |
| `admin::lms.offline-exam.import` | Content authoring (OMR) | Stays until v3.0 Phase 23 |

The front desk depends on Strapi admin. Strapi admin RBAC sits outside the IdamBox Role → Function → FunctionAPI model, so its actions are not in the LMS catalogue, and it has no audit view (ADM-05).

## Options (REPORT.md §7)

| | What |
|---|---|
| **(a)** | An LMS Administrator Role in the web app for operations: enrolments, people, classes, timetable and data. Strapi admin keeps content authoring until ADM-02 |
| (b) | Everything in the web app now, content authoring included |
| (c) | Stay in Strapi admin |

## Decision: option (a), with Strapi admin retirement

1. **Scope: operations now.** In Phase 21 the LMS Administrator does these jobs in the LMS web app: enrolments through their whole lifecycle, people and families, classes, the timetable, placement tests by exam link, CSV import, CSV and XLSX export, and the audit view. Content authoring stays in Strapi admin under D-18 until v3.0's Phase 23. That phase moves it into the portal for Tutors (ADM-02) and Admins, then retires it in Strapi admin the same way.
2. **Strapi admin retirement.** When the portal ships a job, the plan that ships it also removes the matching LMS-gated Strapi admin page and action (the table above), once that job's E2E passes. Each job then has one path, one audit trail and one set of tests. Strapi admin remains for platform superusers and for content authoring. Content-manager edits to fields the portal owns are refused in Strapi admin, as Phase 19 already does for session status and times. This applies to enrolment state, guardian links, Tutor class assignment and Role links on LMS users. Edits there would bypass the audit view. The catalogue design note that says "Strapi-admin authoring is governed by Strapi admin RBAC (D-18)" narrows to content authoring.
3. **One Role.** Its name is `LMS Administrator` (id `role.lms_administrator`), application `lms`, `birthright: false`. D-26 is reversed for this Role. It holds fine-grained Functions, so a later split, such as front desk versus manager, is a grant change only. Proposed Functions, to be named in the contract record:

   | Function (proposed id) | Covers | Requirement |
   |---|---|---|
   | `function.admin.enrolments` | Enrolment queue; approve into a class or waitlist; reject with a reason (the family is told); trial; re-enrolment; transfer; withdrawal | ENR-07, ENR-08 |
   | `function.admin.people` | Learners, guardians and staff; guardian link and revoke; Tutor Role grant and revoke; learner history | ADM-03 |
   | `function.admin.classes` | Classes, Tutor assignment to classes, rosters | ADM-03 |
   | `function.admin.timetable` | Generate sessions; cancel, move and book make-ups (replaces `admin::lms.sessions.*`) | ADM-03, SCH-01, SCH-02 |
   | `function.admin.placement` | Entrance and placement test assignments; exam-link send | ENR-08 |
   | `function.admin.import` | CSV import of Students, families and classes, with a preview | ADM-04 |
   | `function.admin.export` | Roster, gradebook and results export as CSV or XLSX | ADM-04 |
   | `function.admin.audit` | Audit view of administrative actions | ADM-05 |

   The Role also holds the shared `function.dashboard.dashboard` and `function.profile.profile`. Admin Functions are disjoint from Student, Tutor and Parent Functions.
4. **Role grants.** An Admin can grant and revoke the Tutor Role, assign Tutors to classes, and link and revoke guardians in the portal. Each of these writes an audit event. Only IAM or a platform superuser grants the LMS Administrator Role, so an Admin cannot create more Admins or remove another Admin's Role. The Parent Role keeps arriving through family enrolment approval (`lms-phase-20-parent-role.md`, item 5), now approved in the portal.
5. **Record scope: whole centre.** A new Admin branch in `lms-record-scope` is selected by the LMS Administrator Role, the same by-Role rule Phase 20 introduced. It admits every campus's enrolments, classes, people, sessions and audit events. Per-campus scope is a later branch and needs no change to this Role. A person who holds Admin together with Tutor, Parent or the Student birthright gets the union of the navigations. Because the Functions are disjoint, each operation still resolves to exactly one branch.
6. **Results: published only.** An Admin reads released marks and feedback only. This is the Parent projection: no `ai*` fields, no unpublished `tutor*` and no unpublished `finalScore` (D-14). Exports show unreleased work as "Not released". Publishing stays Tutor-only, amendments included (TUT-12). An Admin never submits, attempts or edits a Student's work.
7. **Audit.** Every write the LMS Administrator makes produces an LMS event that the audit view (ADM-05) can show: actor, action, target record, time and reason where one applies. Role grants, guardian links, enrolment transitions, timetable changes, imports and exports are all included. The audit view is itself an Admin read under record scope.
8. **Cross-application rules.** LMS Administrator is an LMS Role. CSRM tokens stay refused on LMS routes and LMS tokens on CSRM routes (D-06). It grants nothing in CSRM. Holding Strapi admin access does not grant the LMS Administrator Role, and the Role does not grant Strapi admin access.

**Reversibility:** one-way for the Role and its grants, because removing them needs a data migration of Role links and audit events. The retirement of Strapi admin pages can be reversed by restoring the removed pages, but that also restores a second, unaudited path.

## Left for the Phase 21 discussion and contract record

- Exact operations (paths, request and response shapes), FunctionAPI ids and record-scope descriptors.
- Enrolment lifecycle states and transitions: trial, placement, waitlist, re-enrolment, transfer and withdrawal. Also how "the family is told" before v3.0's notifications phase.
- The split of `admin::lms.test-assignment.manage` between placement (moves) and module tests (stays until v3.0 Phase 23).
- The import file shapes and preview, the export columns, and the recorded reason for the XLSX dependency.
- Admin personas and UAT fixtures, including QA-07's rejected-enrolment fixture, which waits for this phase.
- Confirmation that no IAM-side change is needed to grant the new Role.

## Operator decision

Operator decision: option (a), with Strapi admin retirement — vanbui — 2026-12-06 — items 1 to 8 approved as written, with these choices: operations now and content authoring in v3.0 Phase 23; retire the matching Strapi admin pages as each job moves; one LMS Administrator Role; Admins grant and revoke Tutor and link guardians, while only IAM or a superuser grants the LMS Administrator Role; whole-centre scope; published results only. D-26 is reversed for the LMS Administrator Role. D-18 stands for content authoring until v3.0 Phase 23.
