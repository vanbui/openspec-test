---
phase: "19"
plan: "01"
status: complete
---
# 19-01 summary: session and attendance content types

`lms-session` and `lms-attendance` as approved (record items 1 and 2), the `sessions` inverse on `lms-class`, the JDL block in both JDL files, and the rules in `apps/backend/src/lms/model/timetable.ts`: field invariants, protected fields (status, times, kind, class, make-up link, original start) changed only inside the trusted change capability, delete guards on session, class and campus, and PostgreSQL parent-row locks for the one-per-start and one-per-Student checks (deviation 1 in `19-PROGRESS.md`).

Tests: new `lms-timetable-model.integration.test.ts` (SQLite, LMS on and off); `lms-domain-model.unit` composes the Phase 19 JDL block and UIDs from the approved record. PostgreSQL cases skipped (no gate on this host): not run.
