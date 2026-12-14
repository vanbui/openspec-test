---
phase: "19"
plan: "03"
status: complete
---
# 19-03 summary: session, roll and attendance endpoints

`apps/backend/src/api/lms-session/routes/timetable.ts` and its controller; services in `apps/backend/src/lms/timetable/` (`centre-time.ts`, `sessions.ts`, `roll.ts`, `attendance.ts`). List sessions bounds the range to 42 centre days and withholds the online link on cancelled sessions; the roll is Tutor-only through an explicit Tutor role, saves the whole roll in one transaction with `expectedUpdatedAt`, refuses closed rolls and stale saves with 409 and foreign Students with 422, and writes `ROLL_RECORDED`; own attendance never returns the note or recorder and counts not-recorded sessions.

Tests: new `lms-timetable-endpoints.integration.test.ts` (10 passed), four matrix rows with all 17 actors (matrix file passed).
