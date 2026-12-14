---
phase: "19"
status: passed
verified: "2026-11-28"
---
# Phase 19 verification

| SC | Criterion | Evidence | Result |
|---|---|---|---|
| 1 | A class schedule produces dated sessions for the term with a campus, room or link | Admin generator in centre time across daylight saving, term bounds, skip existing (`lms-timetable-admin`); invariants (`lms-timetable-model`); UAT2 seed generates every class's term | TRUE |
| 2 | A cancelled session shows as cancelled for its Students and Tutor | Admin cancel with note and per-member audit events; week view, Home changes and class page show "Cancelled" with the note (`timetable.spec.ts`, screenshots); link withheld (`lms-timetable-endpoints`) | TRUE |
| 3 | A make-up session appears in the week view | Admin make-up (`lms-timetable-admin`); "Make-up for …" in the week view (`timetable.spec.ts`) | TRUE |
| 4 | A Tutor marks the roll in under a minute for 20 Students on a phone | Mobile project: 20 Students, mark everyone present, three exceptions with reasons, save, under 60 s, targets ≥44 px (`timetable.spec.ts`); one-transaction save, conflict and closed-roll refusals (`lms-timetable-endpoints`) | TRUE |
| 5 | A Student sees their attendance | `/attendance` and the class page summary (`timetable.spec.ts`); own records only, no Tutor note (`lms-timetable-endpoints`, matrix) | TRUE |

Requirement checks: SCH-02's "affected people see the change" is met in the week view, Homes and class page (notifications are Phase 21); SCH-04's absence reasons are a closed list required for Absent and Excused. Parents' views (SCH-03, SCH-05) are verified in Phase 20 (FAM-02).

Isolation: Tutor Analyst and Students are refused Tutor One's roll (matrix, endpoint test, E2E 404). Gaps: PostgreSQL concurrency and a real-Strapi browser journey not run (`19-VALIDATION.md`). Deviations: `19-PROGRESS.md`.
