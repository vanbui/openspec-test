# Phase 17 progress (single-agent session, 2026-11-27)

Start of execution: `49490c2c` (planning committed). B0: `git log HEAD..main -- apps/backend` and `HEAD..origin/main` empty.

## What was built

**Backend (plans 17-01 to 17-06), exactly the approved records:**

| Item | Operation | Files |
|---|---|---|
| 3 queue | `lms/list-writing-submissions`: views `to-mark`, `ready-to-publish`, `published` beside `awaiting-marking`; `homeworkId`, `studentId` (404 outside the caller's classes); `sort`; `lmsClass` on Tutor rows | `src/lms/writing/reads.ts` |
| 5 homework | Tutor branches `tutor-homeworks` / `tutor-homework` on the two homework reads; Function `function.homework.tutor_read` with two FunctionAPIs; no submission ever nested in a Tutor projection | `src/lms/scope/{operations,filters,predicates}.ts`, `src/lms/writing/reads.ts` |
| 1 gradebook | `GET /api/v1/lms/classes/{classId}/gradebook` (`lms/get-class-gradebook`), Function `function.classes.gradebook` | `src/lms/tutor/gradebook.ts`, `src/api/lms-class/{routes,controllers}/tutor.ts` |
| 2 Student page | `GET /api/v1/lms/tutor/students/{studentId}` (`lms/get-tutored-student`), predicate `tutored-student` | `src/lms/tutor/student.ts` |
| 4 insights | `GET /api/v1/lms/online_tests/{testId}/insights` (`lms/get-test-insights`) under `function.tests.tutor_insights` | `src/lms/tutor/insights.ts` |
| A amend | `POST /api/v1/lms/writing_submissions/{submissionId}/amend` (`lms/amend-writing-mark`) under `function.marking.publish_api`; `markVersion`, `amendedAt`, `amendmentNote` on `lms-writing-submission` and in the JDL; publish sets version 1, Reset clears it; `AMENDED` audit event keeps the previous values | `src/lms/writing/transitions.ts`, content-type schema, `docs/references/idambox-datamodel.jdl`, `src/lms/scope/projection.ts` |

Contract: `docs/references/specification.json`, `src/lms/http/schemas.ts`, `docs/references/served-operations.json` (regenerated through the write switch; it also re-sorts two Phase 16 practice rows that had drifted), both catalogue counts in `src/bootstrap/seed-lms-data.ts` (17 Functions, 52 FunctionAPIs). Checker: new `scripts/lms/phase17-contract.mjs` (items activate only through each record's approval line; `withoutPhase17` inverse for fixtures), wired into `scripts/lms/check-phase4-contract.mjs` (Tutor-only row checks, extra grants, matrix composition for item 5). Generated declarations regenerated for LMS and CSRM (CSRM diff limited to LMS paths and schemas).

**Web (plans 17-07 to 17-11):** queue views, filters, sort, class column and tile links; workspace class context, Back to queue with filters, Publish and next, Earlier marks in this class, wider suggestions at 1440; Students section on the Tutor class page, gradebook and roster pages, Tutor homework page, materials and announcements linked for Tutors; Tutor Student page; named Insights (summary, distribution with table, Students, questions); amend panel and the Student's "Updated by your Tutor" note. New feature module `apps/lms/src/features/tutor/`.

## Decisions taken during execution

P17-24 and P17-25 (`17-CONTEXT.md`); UI17-12, UI17-14 and UI17-15 refinements (`17-UI-SPEC.md`).
