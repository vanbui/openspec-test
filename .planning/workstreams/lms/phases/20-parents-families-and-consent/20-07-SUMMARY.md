# 20-07 Summary: web

- Navigation: Family group with My children; Timetable and My classes need Student navigation or the Tutor role, so a Parent-only person sees Home and My children.
- Home: "Your children" cards with next session, work due this week and latest result.
- `/children` and `/children/[studentId]` with Overview, Timetable, To do, Results, Attendance, Progress and Consents; sibling switcher; every page re-checks the child against the Parent's linked children and answers 404 otherwise.
- Consent form with per-kind revisions, 409 reload, leave guard.
- `/enrol` is the family form (one to six children, consents, required privacy notice, error summary); `/enrol/privacy` states the retention periods.
- Marking workspace: with `aiConsent: NOT_GIVEN`, or a request refused `AI_CONSENT_REQUIRED`, the AI panel shows "AI suggestions are off for this learner: no guardian consent." in place of the request.
- Sign-in returns allow the Parent pages.

Deviation: no subjects on the family form (no public subject read).
