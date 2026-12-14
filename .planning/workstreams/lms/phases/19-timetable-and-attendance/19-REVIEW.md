# Phase 19 code review (2026-11-28)

Scope: commits `2e1945a8` (19-01), `6118990d` (19-02 to 19-06), `24e3d912` (checker tests). Reviewed for authorization, release, data integrity, concurrency, accessibility and contract drift.

## Security and release

- Every new route carries the app gate, the FunctionAPI gate and record scope; the roll additionally requires an explicit LMS Tutor role holding the operation (never a source service). Checked by the matrix (17 actors per row) and `lms-timetable-endpoints`.
- Online links leave the server only on SCHEDULED sessions of the caller's classes; the attendance note and recorder never reach a Student (asserted in tests).
- Session status, times, kind, class and make-up link change only inside the module-private trusted capability held by the admin change service; a content-manager edit is refused (tested).
- No mark, AI or release field is touched; D-14 unaffected.

## Findings

| ID | Severity | Finding | Disposition |
|---|---|---|---|
| WR-01 | Warning | One-per-start and one-per-Student are service checks with a PostgreSQL parent-row lock, not database indexes (link tables). A raw SQL write would bypass them. | Recorded as deviation 1 in `19-PROGRESS.md`; PostgreSQL concurrency not exercised on this host. |
| WR-02 | Warning | `GET /api/v1/lms/attendance` reads all of the caller's attendance rows to order by session start and count, then pages in memory. Bounded by one Student's history (a few hundred rows a year). | Accepted; revisit if a learner's history grows past a few thousand rows. |
| WR-03 | Info | For a person who is both Student and Tutor, "Take the roll" links need the gradebook capability to know which classes they tutor; without it no link is shown (fails closed; the roll page itself still works). | Accepted. |
| WR-04 | Info | Admin change routes return the domain rule's message as a 400 (for example a clash with another session at the new start). | Accepted; message is plain and contains no record data. |
| WR-05 | Info | Admin pages take class and campus document IDs as text, like the existing LMS admin pages (no admin list route is approved). | Deviation 4; a picker belongs with ADM-03. |

No blocker found.
