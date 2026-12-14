---
phase: "19"
plan: "05"
status: complete
---
# 19-05 summary: web week view, roll, attendance, class page and Homes

`apps/lms/src/features/timetable/` (schemas, pure model, server-only service, roll server action, `RollForm`, session and attendance lists, class sections, roll targets); pages `/timetable`, `/timetable/sessions/[sessionId]/roll`, `/attendance`; navigation "Timetable" and "Attendance"; the class page "Sessions" and "Your attendance"; Tutor Home "Today" and Student Home "Next class" read dated sessions with the usual-day fallback, and both Homes show "Changes to your timetable". Sign-in returns and the session proxy now cover the three pages.

Tests: `timetable-model.test.ts`, `roll-form.test.tsx`, auth return tests; LMS typecheck and lint clean.
