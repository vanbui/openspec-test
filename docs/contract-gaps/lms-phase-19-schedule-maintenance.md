# lms: Phase 19 who maintains schedules before ADM-03 (decision 2, Phase 19 part)

**Status:** Proposed 2026-11-28 by the lms workstream (v2.0 Phase 19). **Option A approved by the operator on 2026-11-28** (see "Operator decision").
**Affected workstreams:** `lms`. `csrm` is named because options A and B add LMS-gated Strapi admin pages and actions to the shared admin entry (`apps/backend/src/admin/app.tsx`), which every admin user loads; with LMS disabled nothing appears. `iam` and `demo`: no change.
**Roadmap decision:** §9 decision 2 (REPORT.md §7, decision 2), Admin web portal versus Strapi admin. This record settles only the Phase 19 part, "who maintains schedules before ADM-03". The wider question (an LMS Administrator role in the web app, reversing D-18 and D-26) stays open for Phases 23 and 24.
**Context:** `.planning/workstreams/lms/phases/19-timetable-and-attendance/19-CONTEXT.md`, P19-07 and P19-08. The datamodel and operations are in `docs/contract-gaps/lms-phase-19-timetable-attendance.md` and hold under every option below.

## The question

SCH-01 needs each class's sessions produced for the term; SCH-02 needs a session to be cancelled or moved and a make-up booked. Someone has to do that before ADM-03 brings an LMS administrator into the web app (Phase 23). Today all LMS authoring is in Strapi admin (D-18), and the web app has only two roles, Student and Tutor (D-26).

## Options

| | Who generates sessions | Who cancels, moves, books make-ups | New web-app writes | Reverses |
|---|---|---|---|---|
| **A (recommended)** | Centre staff, Strapi admin "Generate sessions" page | Centre staff, Strapi admin session editor (admin actions write audit events) | Roll only (Tutor) | Nothing |
| **B** | Centre staff, Strapi admin | Tutors, for their own classes, in the web app; staff also in Strapi admin | Roll, plus Tutor cancel, move and make-up | D-18 in part (Tutor authoring of sessions) |
| **C** | Centre staff, Strapi admin | Nobody until ADM-03; SCH-02 and success criteria 2 and 3 deferred to Phase 23 | Roll only | Nothing; narrows the phase |

### Option A

Strapi admin gains, only when LMS is enabled and only for holders of new admin actions (`admin::lms.sessions.generate`, `admin::lms.sessions.change`):

- **Generate sessions** for a class: weekday, start time, duration, campus and room or online link. It creates one `SCHEDULED` session per matching day inside the class's term (the `academicPeriod` dates intersected with the class's own dates), in centre local time (`Australia/Sydney`, so daylight saving never moves a 9 am class), skipping any day where the class already has a session at that start. It shows the dates first and reports what it created.
- **Cancel**, **Move** and **Book make-up** on a session's edit view, each with a change note shown to the class. Each writes `SESSION_CANCELLED`, `SESSION_MOVED` or `SESSION_MAKE_UP` to the LMS event log. Plain content-manager edits of status, times or `makeUpFor` are refused so every change goes through an action and leaves an audit event.

Students and Tutors see the result in the week view, Homes and class pages (P19-09 to P19-11). Tutors take the roll in the web app.

Why recommended: it adds one web-app write (the roll), keeps D-18 as decided, follows the approved Phase 8 admin pattern (`lms-admin-authoring-extensions.md`), and leaves ADM-03 free to move all of it into the web app later without undoing anything.

### Option B

As A, plus three Tutor writes in the web app on sessions of their own classes: `POST /api/v1/lms/sessions/{sessionId}/cancel`, `.../move` and `POST /api/v1/lms/sessions/{sessionId}/make-up`, under a new Tutor function `function.timetable.change`, with the same audit events. Faster for Tutors, but a larger write surface for a Tutor role used by adults teaching minors, and a partial reversal of D-18 before decision 2 as a whole is settled.

### Option C

Generation as in A; no cancel, move or make-up until Phase 23. Success criteria 2 and 3 and part of SCH-02 move to Phase 23. Smallest change, but LUAT-040's cancellations and make-ups stay unbuilt for four more phases.

## Effect on the plans

- A: one admin plan (generator and actions), no Tutor session writes.
- B: the A plan plus a Tutor writes plan and its UI; three more operations in the contract record (they would be added to it as an amendment before execution).
- C: the A plan without the change actions; SCH-02 marked partial in `REQUIREMENTS.md`.

## Operator decision

Operator approval: approved — vanbui — 2026-11-28 — option A
