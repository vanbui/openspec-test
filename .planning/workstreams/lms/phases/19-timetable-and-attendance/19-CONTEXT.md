# Phase 19: Timetable and attendance - Context

**Gathered:** 2026-11-28
**Status:** Discussion complete. Both operator gates decided 2026-11-28 by vanbui: decision 2, Phase 19 part, option A (`docs/contract-gaps/lms-phase-19-schedule-maintenance.md`); the datamodel and contract record approved as written (`docs/contract-gaps/lms-phase-19-timetable-attendance.md`). Ready for the UI contract and planning.
**Mode:** Unattended (`--auto`). Gray areas were settled by choosing the option that fails closed and stays nearest the approved v1.0 to v2.0 contracts.

<domain>
## Phase boundary

SCH-01 to SCH-05 only (`.planning/workstreams/lms/REQUIREMENTS.md`; Phase 19 of `.planning/workstreams/lms/ROADMAP.md`). Every class gets dated sessions inside its term, each with a campus and room or an online link. A session can be cancelled or moved and a make-up booked, and the Students and Tutors of the class see the change. Students and Tutors see a week view of their sessions. A Tutor takes the roll per session, with absence reasons, on a phone. A Student sees their own attendance history.

Parents are named in SCH-03 and SCH-05, but the Parent role arrives in Phase 20 (decision 1, open). This phase builds the Student and Tutor branches and shapes the reads so a parent branch can be added in Phase 20 without changing their responses (ROADMAP "Requirement checks"; FAM-02).

The calendar feed is out (SCH-06, deferred). Notifications and email about changes are Phase 21 (COM): "affected people see the change" is met in this phase in the product's own views, not by messages.

This discussion writes records only. It changes no production code, specification, JDL, content type or grant.
</domain>

<decisions>
## Decisions and reasons

### Gates and scope

- **P19-01:** Stop after this context and the two records, awaiting the operator. Reason: ROADMAP "Decisions first" names decision 2 for this phase, and the phase adds content types, which need an approved `lms-` contract-gap record (hard constraint 5 of the LMS brief). Earlier approvals (Phases 15 to 17) do not extend to them. Decision 2 has its own record because the datamodel holds under either answer; only the write surface and the plans change.
- **P19-02:** Keep everything landed in Phases 10 to 18: centre time (`Australia/Sydney`, `en-AU`) for every date and time shown and for session generation, the uniform 404 and refusal copy (QA-06), the StatePanel family, WorkList and ScrollableTable, and Phase 18's role navigation and Homes. Phase 18's `class-schedule.ts` weekday reading of `classDayTime` is replaced by dated sessions wherever a class has sessions, and stays as the fallback for a class that has none (P18-12).
- **P19-03:** `LmsClass` keeps `classDayTime` and `zoomLink` unchanged (ROADMAP "Contract and datamodel"). No existing field is removed or retyped; migrating them is a later clean-up once every class has sessions.

### Datamodel (SCH-01, SCH-02, SCH-04)

- **P19-04:** Two new content types, exactly as the roadmap names: `lms-session` and `lms-attendance`. No stored recurrence rule: a class's schedule is its set of dated sessions, produced by a generator from a weekly pattern (P19-07). Reason: a stored rule is a third type plus the logic to reconcile it with edited sessions; the roadmap names two types, and dated rows are what every reader needs. — **Reversibility:** one-way — new tables and JDL entities; removing them later needs a data migration.
- **P19-05:** A session: its class (required), `startsAt` and `endsAt` (instants, end after start), a campus (relation to `lms-campus`) with an optional `room` (free text, 100 at most), and/or an `onlineLink` (private field, `https` only); at least one of campus or online link is required. `status` is `SCHEDULED` or `CANCELLED`; `kind` is `REGULAR` or `MAKE_UP`, with `makeUpFor` pointing at the session it replaces. A moved session keeps its row and records `originalStartsAt`; `changeNote` (200 at most) explains a cancellation or move to the class. Reason: SCH-02 needs "moved from" and "cancelled" to be visible facts, not inferred from history. Session-level changes write `SESSION_CANCELLED`, `SESSION_MOVED` and `SESSION_MAKE_UP` audit events through the existing event log.
- **P19-06:** An attendance record: its session and Student (unique together), `status` of `PRESENT`, `LATE`, `ABSENT` or `EXCUSED`, an `absenceReason` (`SICK`, `FAMILY`, `APPOINTMENT`, `TRAVEL`, `OTHER`) required when `ABSENT` or `EXCUSED` and refused otherwise, a Tutor-only `note` (200 at most, private), `recordedBy` and `recordedAt`. Reason: SCH-04's absence reasons as a closed list keep reports countable; the free note is the Tutor's working note, and a Student's record is no place for a Tutor's aside, so it fails closed.

### Who maintains schedules (decision 2, Phase 19 part)

- **P19-07:** Recommended: option A. Centre staff maintain schedules in Strapi admin until ADM-03 (Phase 23): an LMS admin page "Generate sessions" for a class (weekday, start time, duration, campus and room or link) that creates one `SCHEDULED` session per matching day inside the class's term (`academicPeriod` dates, intersected with the class's own dates), skips days already holding a session for that class at that start, and reports what it made. Cancelling, moving and booking a make-up are done in the Strapi admin session editor, through admin actions that write the audit events. Tutors in the web app read sessions and take the roll; they don't change sessions. Reason: D-18 keeps LMS authoring in Strapi admin until decision 2 reverses it, and option A adds only one new web-app write (the roll). Options B (Tutors cancel, move and book make-ups for their own classes in the web app) and C (defer all session changes to ADM-03) are set out in the record. — **Reversibility:** reversible — option B can be added later as Tutor writes on the same types.
- **P19-08:** The generator and the admin actions register only when LMS is enabled, behind new admin actions (`admin::lms.sessions.generate`, `admin::lms.sessions.change`), on the Phase 8 pattern (`docs/contract-gaps/lms-admin-authoring-extensions.md`). With LMS disabled, no LMS admin page, link or route appears. Generation runs in centre local time so a daylight-saving change never shifts a 9 am class.

### Week view (SCH-03, SCH-02)

- **P19-09:** One read, `GET /api/v1/lms/sessions` (`lms/list-sessions`), with `from` and `to` calendar days in centre time (at most 42 days apart) and an optional `classId`. Student branch: sessions of the Student's current classes. Tutor branch: sessions of the caller's tutored classes. Rows carry the class (documentId, name, subject-level name), times, status, kind, `makeUpFor` start, `originalStartsAt`, `changeNote`, campus name and room, and `onlineLink` only on `SCHEDULED` sessions. Reason: one read serves the week view, both Homes' "Today" and the class page; a future parent branch returns the same row shape (P19-02, FAM-02).
- **P19-10:** The week view is a list grouped by day (Monday first), not a time grid: it reads at 375 px and with a screen reader, and a centre runs a handful of sessions per person per week. Cancelled sessions stay in place, struck through with the word "Cancelled" and the change note (never colour alone); moved sessions show "Moved from Saturday 9:00 am"; make-ups show "Make-up for Saturday 6 December". Previous and next week, and "This week", navigate by URL search parameters.
- **P19-11:** "Affected people see the change": a cancelled, moved or make-up session in the next 14 days shows on the Student and Tutor Home as a "Changes to your timetable" item and on the class page. Reason: SCH-02 is met in-product; messages come with Phase 21's notifications, which will read the same audit events.
- **P19-12:** Phase 18's Tutor Home "Today's sessions" (NAV-04) and the Student Home next-class line read dated sessions from P19-09, with `classDayTime` only for classes without sessions (P19-02).

### Roll and attendance (SCH-04, SCH-05)

- **P19-13:** The roll is one Tutor read and one Tutor write on a session: `GET` and `PUT /api/v1/lms/sessions/{sessionId}/roll` (`lms/get-session-roll`, `lms/record-session-roll`). The read lists the class's current Students with any recorded attendance; the write saves the whole roll in one request (each entry status, reason, note) with `expectedUpdatedAt` for a second Tutor editing at once (409 on conflict). Reason: success criterion 4, twenty Students in under a minute on a phone, is one screen and one save, not twenty requests.
- **P19-14:** The roll screen offers "Mark everyone present", then one tap per exception; choosing Absent or Excused opens the reason choice inline. Nothing is saved until "Save roll"; leaving with unsaved changes asks first (the Phase 15 STU-10 guard). Saved state is shown plainly ("Roll saved 9:42 am").
- **P19-15:** The roll opens from 30 minutes before a session starts until 14 days after it ends, for `SCHEDULED` sessions only; outside that window, or on a cancelled session, the read still answers and the write is refused with the uniform message. Later corrections are a centre task in Strapi admin. Reason: a bounded window fails closed against back-dated rolls; the bounds are recorded in the record for the operator.
- **P19-16:** A Student reads their own attendance history, `GET /api/v1/lms/attendance` (`lms/list-own-attendance`), paginated, newest first, optional `classId`: session date and time, class, status and reason, never the Tutor note or who recorded it. The class page shows the same for that class with a count ("Attended 9 of 10"). A session with no recorded roll is "Not recorded", never "Absent".

### Grants, isolation and release

- **P19-17:** New functions in the LMS catalogue: `function.timetable.sessions` (Student birthright and Tutor; menu path `Timetable:My Week`) for P19-09; `function.attendance.roll` (Tutor) for P19-13; `function.attendance.own` (Student birthright) for P19-16. LMS-only; every CSRM role and grant is unchanged, and the cross-application refusals (D-06) hold.
- **P19-18:** Every new route carries `global::idambox-app-enabled` (`lms`), `global::idambox-function-api` with its operation and `global::lms-record-scope`. A Student reaches only sessions of their current classes and only their own attendance; a Tutor only their tutored classes' sessions and rolls. A dual Tutor/Student token takes the Tutor branch only on Tutor operations, and a Tutor never records their own attendance. Foreign, unknown or malformed identifiers get the uniform 404. Responses are private and no-store. Strict query validation.
- **P19-19:** Online links are private on the type and leave the server only to members of the class through P19-09 (the class read keeps returning `zoomLink` as today). No attendance data reaches another Student. Attendance carries no marks, so the D-14 release rules are untouched.

### Verification and validation

- **P19-20:** The phase changes `apps/backend` (content types, routes, policies, catalogue, admin, seeds) and the shared contract, so before execution the plan check runs `git log HEAD..main -- apps/backend` and merges `main` in if it has backend changes. Targeted validation: the backend tests of the new modules and routes, the authorization-matrix test, the served-operations test, `pnpm --dir apps/csrm api:check`, and LMS typecheck, lint, related unit tests and the E2E specs of the changed screens. CSRM E2E runs nothing unless research finds a CSRM path the change reaches; if the registration or bootstrap change touches a path the CSRM Phase 8 performance spec measures, that spec runs.
- **P19-21:** Seeds: with `IDAMBOX_SEED_LMS` set, the UAT2 term seed gains a term of sessions for its classes (one cancelled, one moved, one make-up) and some recorded attendance for Student One, so the week view, roll and history have real data in development and E2E.
- **P19-22:** Success criterion 4 is checked by an E2E timing on the 375 px project: twenty seeded Students, "Mark everyone present", three exceptions with reasons, save, in under a minute of scripted interaction, plus a manual browser check at 375 px.

### Implementation discretion

Component structure, the week view's exact layout within P19-10, how the generator's preview is shown in Strapi admin, and the audit event payloads beyond the three event types.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Gates and records
- `docs/contract-gaps/lms-phase-19-timetable-attendance.md` — the proposed content types, operations and grants; must be approved before execution
- `docs/contract-gaps/lms-phase-19-schedule-maintenance.md` — decision 2, Phase 19 part; the chosen option shapes the admin and Tutor write plans
- `.planning/workstreams/lms/ROADMAP.md` — Phase 19 entry and "Operator decisions to settle first"
- `.planning/workstreams/lms/uat/product-gaps/REPORT.md` §7 — decision 2 options and recommendation
- `.planning/workstreams/lms/uat/product-gaps/FINDINGS.md` — LUAT-040, LUAT-041
- `.planning/workstreams/lms/uat/product-gaps/CAPABILITY-MATRIX.md` — K4, K5

### Rules
- `ClaudeCodexPrompt.LMS.md` — LMS brief: hard constraints, Keycloak rules, landmines, styling
- `SingleAgentPrompt.md` — validation scope, autonomy, git rules
- `docs/migration/lms/MIGRATION-BRIEF.md` — D-01 to D-30 (D-06, D-14, D-18, D-25, D-26)
- `.planning/PROJECT.md` "GSD Workstreams" — shared-backend rules
- `docs/contract-gaps/lms-admin-authoring-extensions.md` — the Strapi admin extension pattern P19-08 follows

### Datamodel and contract
- `docs/references/idambox-datamodel.jdl` — LmsClass, LmsCampus, LmsAcademicPeriod
- `docs/references/specification.json` — the shared contract the new operations join
- `docs/migration/lms/idambox-lms-role-function-api-catalogue.draft.json` — LMS functions and grants

### Prior phases
- `.planning/workstreams/lms/phases/18-role-navigation-and-dashboards/` — NAV-04 Today's sessions, P18-12, P18-13
- `.planning/workstreams/lms/phases/17-tutor-workspace/17-CONTEXT.md` — Tutor-only read pattern (P17-21)
</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `apps/lms/src/features/classes/class-schedule.ts`: centre-day helpers (`centreDate`, `addDays`, `weekdayOf`, `occurrenceText`) the week view reuses; `parseWeekday` stays only for the fallback.
- `apps/backend/src/lms/scope/` (`operations.ts`, `predicates.ts`, `projection.ts`, `membership.ts`): record-scope descriptors with Student and Tutor branches; new `student-sessions`, `tutor-sessions`, `tutor-session-roll` and `student-attendance` descriptors follow the class predicates.
- `apps/backend/src/admin/app.tsx` and `apps/backend/src/lms/admin/`: LMS-gated admin pages, actions and routes for the generator (option A).
- `apps/backend/src/lms/audit/` and `lms-event-log`: append-only events for session changes.
- `apps/backend/src/bootstrap/seed-lms-uat2-term.ts`: the term seed that gains sessions and attendance.

### Established Patterns
- Routes under `/api/v1/lms/*` with the three global policies and strict schemas in `apps/backend/src/lms/http/schemas.ts`.
- The web app reads only through `packages/strapi-client` and the generated LMS client; LMS regenerates only its own client.
- Optimistic concurrency with `expectedUpdatedAt` and a 409 (Phase 12 marking).

### Integration Points
- `apps/backend/src/api/lms-class/routes/academic.ts`, `tutor.ts`: neighbours for the new session routes.
- Phase 18 Homes and class pages in `apps/lms/src/app/` and `apps/lms/src/features/`: "Today", next class, changes list.
- Role navigation (Phase 18): a "Timetable" entry for both roles under `function.timetable.sessions`.
</code_context>

<specifics>
## Specific Ideas

- The roll is the screen where feel matters most in this phase: large tap targets at 375 px, one save, no lost entries.
- Cancelled must read as cancelled without colour: the word, a strike-through and the note.
</specifics>

<deferred>
## Deferred Ideas

- Calendar feed (SCH-06).
- Notifications and email about session changes (Phase 21, COM).
- Parent week view and attendance (Phase 20, FAM-02).
- Tutor web-app cancel, move and make-up (decision 2 option B), and all schedule maintenance in the web app (ADM-03, Phase 23).
- Removing `classDayTime` and `zoomLink` from LmsClass once every class has sessions.
- Room booking and clash detection across classes.
</deferred>

---

*Phase: 19-timetable-and-attendance*
