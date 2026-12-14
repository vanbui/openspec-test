# Phase 19: Timetable and attendance - Discussion Log

**Date:** 2026-11-28
**Mode:** Unattended (`--auto`). Each area took the option that fails closed and stays nearest the approved contracts. Human reference only; downstream agents read `19-CONTEXT.md`.

| Area | Options considered | Selected | Notes |
|---|---|---|---|
| Gates | Plan ahead of approval; stop at the gates | Stop at the gates (P19-01) | Decision 2 is open and two new content types need an approved record |
| Schedule model | Stored recurrence rule plus sessions; dated sessions only, made by a generator | Dated sessions only (P19-04) | The roadmap names two types; no reconciliation logic |
| Moves and cancellations | Edit in place; history from the audit log; stored facts on the session | Stored `status`, `originalStartsAt`, `changeNote`, `makeUpFor` (P19-05) | "Moved from" must be a fact, not an inference |
| Absence reasons | Free text; closed list plus private note | Closed list plus Tutor-only note (P19-06) | Countable for reports; note fails closed |
| Who maintains schedules (decision 2) | A Strapi admin; B Tutors in the web app; C defer to ADM-03 | A recommended, operator to decide (P19-07) | Recorded in `lms-phase-19-schedule-maintenance.md` |
| Week view | Time grid; list grouped by day | List grouped by day (P19-10) | Reads at 375 px and with a screen reader |
| "Affected people see the change" | Notifications now; in-product changes list | In-product (P19-11) | Notifications are Phase 21 |
| Roll | Per-Student requests; one batch save | One batch save with `expectedUpdatedAt` (P19-13) | Twenty Students in under a minute |
| Roll window | Open always; bounded | 30 minutes before to 14 days after (P19-15) | Fails closed against back-dated rolls |
| Unrecorded sessions | Show as absent; "Not recorded" | "Not recorded" (P19-16) | Never accuse a Student by default |
| Parents | Build a placeholder; shape reads for a later branch | Shape reads only (P19-02, P19-09) | Parent role is Phase 20 |

## Deferred

Calendar feed (SCH-06); notifications (Phase 21); parent views (Phase 20); Tutor web-app session changes (decision 2 option B) and web-app schedule maintenance (ADM-03); removing `classDayTime` and `zoomLink`; room booking and clash detection.
