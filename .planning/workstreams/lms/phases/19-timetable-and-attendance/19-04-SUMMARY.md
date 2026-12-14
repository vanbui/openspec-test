---
phase: "19"
plan: "04"
status: complete
---
# 19-04 summary: Strapi admin generator, session changes and seeds (option A)

`apps/backend/src/lms/timetable/admin.ts`: actions `admin::lms.sessions.generate` and `admin::lms.sessions.change` (LMS on only, listed in `/lms/features`), admin routes `POST /lms/classes/:classId/sessions/generate` (preview first; centre time; term intersected with the class's dates; existing starts skipped) and `POST /lms/sessions/:sessionId/{cancel|move|make-up}` (note required; one audit event per Student and Tutor of the class). Admin UI: menu link "LMS timetable" (Generate sessions page) and the "Session changes" edit-view panel. UAT2 seed: a term of sessions per class from its usual day; in c2 one cancelled, one moved and one make-up; Student One's past c2 and c3 attendance.

Tests: new `lms-timetable-admin.integration.test.ts`; `lms-admin-extensions`, `lms-endpoints-contract` admin allowlists updated.
