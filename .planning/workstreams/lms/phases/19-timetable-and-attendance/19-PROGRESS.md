# Phase 19 progress (2026-11-28)

Gates: decision 2, Phase 19 part, option A, and the timetable and attendance record approved as written by the operator (vanbui) on 2026-11-28. `main` had no backend changes this branch lacked (`git log HEAD..main -- apps/backend` empty), so no merge.

## What landed, by plan

| Plan | Change |
|---|---|
| 19-01 | `lms-session` and `lms-attendance` types as in the record; `sessions` inverse on `lms-class`; rules in `src/lms/model/timetable.ts` (field invariants, protected fields behind the trusted change capability, delete guards on session, class and campus); PostgreSQL parent-row locks; JDL in both files; UIDs. |
| 19-02 | `scripts/lms/phase19-contract.mjs` wired into the checker; four operations, six schemas and four inputs in `schemas.ts` and the specification; three functions and four FunctionAPIs in the catalogue; scope descriptors, filters, the `tutor-session` rule; served-operations inventory regenerated; LMS and CSRM declarations regenerated (CSRM diff: LMS paths and schemas only). |
| 19-03 | Route file and controller `lms-session`; services in `src/lms/timetable/` (centre time, sessions, roll, own attendance); matrix rows for the four operations. |
| 19-04 | Admin actions `admin::lms.sessions.generate` and `admin::lms.sessions.change`, admin routes (generate with preview, cancel, move, make-up) with one audit event per class member; admin page "Generate sessions" and the "Session changes" edit-view panel; UAT2 seed sessions, changes and attendance. |
| 19-05 | Web: timetable feature module, `/timetable`, `/timetable/sessions/[sessionId]/roll`, `/attendance`, navigation entries, class page sections, Home Today, Next class and Changes. |
| 19-06 | `e2e/timetable.spec.ts`, route inventory rows, accessibility contract entries. |

## Deviations from the record and plans (recorded, not reopened)

1. **Unique indexes.** The record names `lms_sessions_class_starts_at` and `lms_attendances_session_student`. Both relations live in Strapi link tables, so no single database index can hold either pair without a key column the record does not include. Implemented as service checks serialized by a `FOR NO KEY UPDATE` lock on the parent row (class or session) on PostgreSQL, the pattern the learner-profile rule already uses. Same guarantee for the Document Service path; a raw SQL insert would not be caught.
2. **Roll body envelope.** The record writes the PUT body as `{ expectedUpdatedAt, entries }`. Every LMS write, and the record-scope policy, use the `{ data: … }` envelope, so the request is `{ data: { expectedUpdatedAt, entries } }`. Meaning unchanged.
3. **Refusal status.** The record says unknown or foreign identifiers get the uniform 404. As for every existing LMS operation, the record-scope policy refuses them with 403 at the API, and the web app turns that into the uniform 404 page (QA-06).
4. **Admin class choice.** UI19-10 asked for a class combobox. No admin class-list route is approved, so the page takes the class document ID, as the existing LMS admin pages do.
5. **Draft catalogue copy.** `docs/migration/lms/idambox-lms-role-function-api-catalogue.draft.json` has not tracked additions since Phase 15 (Phase 17 left it too); left unchanged.
6. **Audit for admin changes.** The event log needs an IdamBox User subject; admin changes write one event per Student and Tutor of the class (none when the class has no members).
