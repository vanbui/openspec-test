# lms: Phase 17 Tutor workspace (decision 3, Phase 17 part)

**Status:** Proposed 2026-11-27 by the lms workstream (v2.0 Phase 17). **Approved as written by the operator on 2026-11-27** (see "Operator decision").
**Affected workstreams:** `lms` reads every operation below. `csrm` reads none of them, but the change is to the shared contract `docs/references/specification.json`, the shared backend in `apps/backend` (routes, record-scope policy, the LMS catalogue), so `csrm` is named under the shared-backend rules (`.planning/PROJECT.md`, "GSD Workstreams"). `iam` and `demo`: no change.
**Roadmap decision:** §9 decision 3 (REPORT.md §7, decision 7), the shared-contract batch, Phase 17 part. The Phase 15 and Phase 16 approvals (`lms-phase-15-response-shapes.md`, `lms-phase-16-student-clarity.md`) do not extend to this record. Amending published marks (decision 4, TUT-12) is a separate record, `docs/contract-gaps/lms-phase-17-amend-published-mark.md`, so each can be decided alone.
**Context:** `.planning/workstreams/lms/phases/17-tutor-workspace/17-CONTEXT.md`, P17-01 to P17-23. Migration decisions D-01 to D-30 stay fixed.

## Summary

Five items: three new Tutor reads, one additive extension of the marking queue, and one new Tutor branch with a grant on the existing homework reads. **No content-type, field, relation, enum or JDL change.** The JSON below is proposed schema, not an edit to the specification. Served paths include `/api`; specification paths omit it. Existing operation IDs and meanings are unchanged.

| # | Operation | Change | Requirement | Finding |
|---|---|---|---|---|
| 1 | New `GET /api/v1/lms/classes/{classId}/gradebook` (`lms/get-class-gradebook`) | Roster and gradebook: columns for the class's homework and tests, a row per current Student, a state per cell | TUT-08, TUT-09 | LUAT-032, LUAT-033 |
| 2 | New `GET /api/v1/lms/tutor/students/{studentId}` (`lms/get-tutored-student`) | Tutor Student page across the Student's work in the caller's classes | TUT-09, TUT-11 | LUAT-033, LUAT-026 |
| 3 | `GET /api/v1/lms/writing_submissions` (`lms/list-writing-submissions`) | Queue values `to-mark`, `ready-to-publish`, `published`; `homeworkId`, `studentId` filters; `sort`; class on Tutor rows | TUT-10, TUT-11 | LUAT-022 (P13-01) |
| 4 | New `GET /api/v1/lms/online_tests/{testId}/insights` (`lms/get-test-insights`) | Test name, distribution, per-Student results, per-question rates | TUT-13 | LUAT-024 |
| 5 | `GET /api/v1/lms/writing_homeworks` and `GET /api/v1/lms/writing_homeworks/{homeworkId}` | New Tutor branch and grant (`function.homework.tutor_read`) | TUT-14 | LUAT-038 (P10-01, P10-02) |

**Grants.** Items 1 and 2 go under a new Tutor function `function.classes.gradebook` (menu path `Classes:Gradebook`). Item 4 joins the existing `function.tests.tutor_insights`. Item 5 adds `function.homework.tutor_read`. All are Tutor-only, LMS-only; the Student birthright and every CSRM role are unchanged. Item 3 changes no grant.

## Existing reads that already cover the other needs

- **Materials and announcements for Tutors (TUT-14):** already granted to Tutor (`function.classes.materials`, `function.classes.announcements`) and scoped (`tutor-material`, `tutor-module-content`, `tutor-file`, `tutor-announcement(s)` in `apps/backend/src/lms/scope/predicates.ts`). Linking them from the Tutor class page is web-only; it replaces P10-01's labelled non-links.
- **Counts for the tiles:** `GET /api/v1/lms/writing_submissions/counts` already returns `toMark` and `readyToPublish` (Phase 15). No change.
- **"Publish and next" and workspace class context (TUT-11):** web-only, using item 3's ordered queue and the existing class read.
- **Test title on Insights:** the Tutor preview read has it, but a page should not need two reads to name the test, so item 4 carries it.

Evidence: `apps/backend/src/api/lms-writing-submission/routes/tutor-writing.ts`, `student-writing.ts`, `apps/backend/src/api/lms-writing-homework/routes/homework.ts`, `apps/backend/src/api/lms-online-test/routes/attempts.ts`, `apps/backend/src/api/lms-class/routes/academic.ts`, `apps/backend/src/lms/writing/reads.ts`, `feedback-jobs.ts`, `apps/backend/src/lms/scope/operations.ts`, `predicates.ts`, `projection.ts`, `docs/migration/lms/idambox-lms-role-function-api-catalogue.draft.json`, `docs/references/specification.json`.

## Shared admission and release rules (every item)

Authenticate through the existing Keycloak strategy; require `global::idambox-app-enabled` (`lms`), `global::idambox-function-api` with the item's operation, and `global::lms-record-scope` with a **Tutor-only** descriptor (no `student` branch). The caller must be in the class's `tutors` relation; for items 2 and 4 the record is reduced to the caller's tutored classes. Unknown, foreign or malformed identifiers get the uniform 404 with no record data (QA-06). Strict query validation: unknown parameters are refused. A dual Tutor/Student token never reaches Student-only data through these reads, and a Tutor never reads their own record through them (owner-first, as in marking). Responses are private and no-store.

**Release.** No item exposes `ai*` fields, unpublished `tutor*` content or `finalScore` to a Student; these are Tutor reads. Tutors already read their classes' marking. Cells show writing as `PUBLISHED` only when `published` and `releasedAt` are set. Objective-test percentages are the stored, already-released score (P16-21). No item reveals answer keys, a Student's answers or draft text. Drafts are reported as `NOT_SUBMITTED`, never as their own state.

## 1. Class gradebook (roster and gradebook)

**Gap.** The Tutor class projection lists `students` but nothing joins them to work. The only per-Student view is one submission at a time from the queue (LUAT-032, LUAT-033).

**Proposed shape.** Path `classId`; query `page` (1+), `pageSize` (1..100, default 25), optional `columnId` (narrows cells to one column, still returns the full column list). Rows are current class Students ordered by display name, then documentId.

```json
{
  "type": "object", "additionalProperties": false, "required": ["data", "meta"],
  "properties": {
    "data": {
      "type": "object", "additionalProperties": false, "required": ["class", "columns", "rows"],
      "properties": {
        "class": { "type": "object", "additionalProperties": false, "required": ["documentId", "name"],
          "properties": { "documentId": { "type": "string", "pattern": "^[a-z0-9]{24}$" }, "name": { "type": "string" } } },
        "columns": { "type": "array", "items": {
          "type": "object", "additionalProperties": false,
          "required": ["columnId", "kind", "title", "moduleId", "dueAt", "maxPoints"],
          "properties": {
            "columnId": { "type": "string", "pattern": "^[a-z0-9]{24}$" },
            "kind": { "enum": ["WRITING_HOMEWORK", "ONLINE_TEST", "OFFLINE_TEST"] },
            "title": { "type": "string" },
            "moduleId": { "type": "string", "pattern": "^[a-z0-9]{24}$" },
            "dueAt": { "type": ["string", "null"], "format": "date-time" },
            "maxPoints": { "type": ["integer", "null"], "minimum": 0 }
          } } },
        "rows": { "type": "array", "items": {
          "type": "object", "additionalProperties": false, "required": ["student", "cells"],
          "properties": {
            "student": { "$ref": "#/components/schemas/LmsPersonSafe" },
            "cells": { "type": "array", "items": { "$ref": "#/components/schemas/LmsGradebookCell" } }
          } } }
      }
    },
    "meta": { "$ref": "#/components/schemas/LmsPaginationMeta" }
  }
}
```

`LmsGradebookCell` (proposed):

```json
{
  "oneOf": [
    { "type": "object", "additionalProperties": false, "required": ["columnId", "state"],
      "properties": { "columnId": { "type": "string", "pattern": "^[a-z0-9]{24}$" },
        "state": { "enum": ["NOT_SUBMITTED", "NOT_STARTED", "IN_PROGRESS", "MISSED", "OFFLINE"] } } },
    { "type": "object", "additionalProperties": false, "required": ["columnId", "state", "submissionId", "submittedAt"],
      "properties": { "columnId": { "type": "string", "pattern": "^[a-z0-9]{24}$" },
        "state": { "enum": ["TO_MARK", "READY_TO_PUBLISH"] },
        "submissionId": { "type": "string", "pattern": "^[a-z0-9]{24}$" },
        "submittedAt": { "type": ["string", "null"], "format": "date-time" } } },
    { "type": "object", "additionalProperties": false, "required": ["columnId", "state", "submissionId", "finalScore", "releasedAt"],
      "properties": { "columnId": { "type": "string", "pattern": "^[a-z0-9]{24}$" },
        "state": { "const": "PUBLISHED" },
        "submissionId": { "type": "string", "pattern": "^[a-z0-9]{24}$" },
        "finalScore": { "type": ["integer", "null"], "minimum": 0 },
        "releasedAt": { "type": ["string", "null"], "format": "date-time" } } },
    { "type": "object", "additionalProperties": false, "required": ["columnId", "state", "score", "submittedAt"],
      "properties": { "columnId": { "type": "string", "pattern": "^[a-z0-9]{24}$" },
        "state": { "const": "SUBMITTED" },
        "score": { "type": ["number", "null"], "minimum": 0, "maximum": 100 },
        "submittedAt": { "type": ["string", "null"], "format": "date-time" } } }
  ]
}
```

`LmsPersonSafe` and `LmsPaginationMeta` mean the existing person projection the Tutor class read already uses and the existing pagination object; planning names the actual components. Writing states follow the Phase 15 split (`TO_MARK` without saved marking, `READY_TO_PUBLISH` with it, unreleased). Test states follow Phase 16 item 1 exactly; `IN_PROGRESS` carries no attempt identifier, because no Tutor attempt read exists. `OFFLINE` is any test with no online player. Cells are computed per request; nothing is stored.

**Authorisation and record scope.** Tutor-only `tutored-class` on `classId`. Columns come only from that class's modules. Rows are only its current `students`; a Student removed from the class leaves the gradebook (submissions stay in the queue). No other class's work, no practice, no entrance tests.

**Tests.** Every cell state including draft as `NOT_SUBMITTED`, offline, missed boundary, all pages, `columnId` narrowing, foreign class and Tutor Analyst (404), a dual-role token, a Tutor who is also enrolled as a Student in another class, no draft text or answers in any response. **Content-type change:** none.

## 2. Tutor Student page

**Gap.** A Tutor cannot see one Student's work across homework and tests, nor their history while marking (LUAT-033, LUAT-026).

**Proposed shape.** Path `studentId`; optional `classId` (must be a class both share). Response: the Student (`LmsPersonSafe`); `classes` (the intersection of the Student's classes and the caller's tutored classes: `documentId`, `name`, `subjectLevel`); for each class its gradebook columns and this Student's cells (item 1's schemas); and `testResults`, per subject-level, the Student's submitted MODULE test scores in those classes ordered by `submittedAt` (`testId`, `title`, `score`, `submittedAt`). No pagination: one Student's cells in a Tutor's classes are bounded by class size; the server refuses with 422 above a documented cap (proposed 500 cells) rather than truncating.

**Authorisation and record scope.** New Tutor predicate `tutored-student`: true only when the Student shares at least one current class with the caller. The response is reduced to shared classes; everything else about the Student (other classes, practice, mastery, profile fields beyond the person projection, enrolment and family data) is absent. The caller's own `studentId` is refused (owner-first). Uniform 404 otherwise.

**Tests.** Student in two of the caller's classes and one foreign class (the foreign class is absent), no shared class (404), Tutor Analyst against Tutor One's Student, removed enrolment, `classId` outside the intersection (404), cap refusal, no practice or mastery fields. **Content-type change:** none.

## 3. Marking queue sort and filters

**Gap.** `queue=awaiting-marking` is the only filter beside `classId`; the order is the internal stable order; Tutor rows lack the class. LUAT-022 and P13-01. The P13-01 record (`lms-marking-queue-status-filters.md`) was not pursued; this is the new proposal it allows.

**Proposed change.** On `lms/list-writing-submissions`, Tutor branch only:

- `queue` enum: `awaiting-marking` (unchanged: submitted, unpublished), plus `to-mark` (submitted, unpublished, no saved marking), `ready-to-publish` (submitted, unpublished, saved marking: the predicate behind the existing `readyToPublish` count) and `published` (submitted, `published` and `releasedAt` set).
- `homeworkId`, `studentId`: optional, 24-character document IDs. Each must lie in the caller's tutored classes (and in `classId` when both are given), else 404; never a widening filter.
- `sort`: `submitted-asc`, `submitted-desc`, `due-asc`, `due-desc`; ties by documentId. When `sort` is absent the existing order is kept, so current callers see no change. The web passes `submitted-asc` by default (oldest first).
- Tutor rows (`LmsWritingSubmissionTutorSafe`) gain required `lmsClass` (`documentId`, `name`) through a list-specific composed schema, so Student schemas are unchanged.

The Student branch refuses the new parameters (strict validation, 400) instead of ignoring them. Pagination totals and the counts read stay consistent: for one `classId`, `to-mark` total equals `toMark` and `ready-to-publish` total equals `readyToPublish`.

**Backward compatibility.** Additive: one enum widened, optional parameters, one added Tutor response field. Existing values, the default order and the Student branch are unchanged.

**Tests.** Each queue value against counts, every sort and tie, homework and Student filters across pages, filters outside the caller's classes (404), the Student branch refusing them, `lmsClass` present on Tutor rows and absent from Student rows, Tutor Analyst isolation. **Content-type change:** none.

## 4. Test insights

**Gap.** Insights show four unnamed numbers (LUAT-024): no test name, distribution, per-Student or per-question view.

**Proposed shape.** Path `testId`; optional `classId` (a tutored class the test belongs to; required when the test sits in more than one of the caller's classes, else 422). Response `data`:

- `test`: `documentId`, `title`, `class` (`documentId`, `name`), `questionCount`, `maxPoints`.
- `summary`: `submitted` (count), `notSubmitted` (count of current Students without a submitted attempt), `meanScore`, `medianScore` (null when none).
- `distribution`: ten bins of stored percentage, `[0,10)`, …, `[90,100]`, each `{ "from": n, "to": n, "count": n }`.
- `students`: one row per current Student in the class: `LmsPersonSafe`, `state` (Phase 16 test states), `score`, `submittedAt`. Sorted by score ascending, nulls last, so the Students who struggled come first.
- `questions`: per question in test order: `questionId`, `order`, `stem` (plain text, truncated to 200 characters), `knowledgePoints` (`title`, `code`), `correct`, `incorrect`, `unanswered` counts over submitted attempts.

Counts use submitted attempts only. The existing `score_stats` and `kp_cohort` reads stay as they are.

**Authorisation and record scope.** The existing `tutored-module-test` predicate, narrowed to the class above. Only the class's current Students' attempts count. No answer text, no per-Student answers, no answer key: per-question figures are counts. The stem is already readable to the Tutor through the preview read.

**Tests.** Empty test, one attempt, ties in sorting, ten-bin edges (0, 10, 100), unanswered versus incorrect, a test in two classes with and without `classId`, Tutor Analyst (404), no Student identity in `questions`, no answers anywhere. **Content-type change:** none.

## 5. Tutor homework read

**Gap.** `writing_homeworks` list and detail are Student-only (descriptors in `operations.ts` have no `tutor` branch; the catalogue grants `function.homework.homework` to Student only). P10-02 therefore left Tutor homework items as non-links.

**Proposed change.** Add Tutor branches: list `tutor-homeworks` (requires `classId` in the caller's tutored classes; without `classId`, the caller's tutored classes) and detail `tutor-homework` (the homework's module's class is tutored by the caller). Tutor projection: title, prompt, rubric criteria and tiers, maximum, module and class, dates. No submission, Student or draft data. The feed (`/writing_homeworks/feed`) stays Student-only. New catalogue function `function.homework.tutor_read` (Tutor) holding the two FunctionAPIs; the Student function is unchanged. The response is the existing homework schema without Student-only own-state fields (a Tutor-specific composed schema if the Student schema carries any).

**Tests.** Tutor reads their class's homework, foreign class (404), the Student branch unchanged, no submission data in the Tutor projection, CSRM tokens refused, authorization matrix rows for both FunctionAPIs. **Content-type change:** none.

## Compatibility, rollback and approval boundary

- No production file changes until approval. Then the specification, runtime request and response schemas (`apps/backend/src/lms/http/schemas.ts`), scope descriptors, predicates and projections, routes, both catalogue copies and the LMS client change together. LMS regenerates only its own client; `pnpm --dir apps/csrm api:check` must stay clean.
- Items 1, 2 and 4 are new routes; item 3 widens one enum, adds optional parameters and one Tutor response field; item 5 adds branches and a grant. No existing field changes name, type or meaning.
- Rollback removes the routes, branches and grants; no stored data depends on them.
- Approval of this record does not approve decision 4.

## Validation when approved

Per `SingleAgentPrompt.md` "Validation scope", from the final change set: the backend build steps, then the LMS endpoint tests for classes, submissions (queue), homework and online-test insights (new test files for the new reads), `lms-endpoints-contract.integration.test.js`, `served-operations.integration.test.js`, `authorization-matrix.integration.test.js` and `lms-authorization-matrix.integration.test.js`, and the catalogue consistency test. `pnpm --dir apps/csrm api:check` and the LMS API check. The CSRM Phase 8 performance spec only if a measured path changes (none of these items touches a CSRM route; record the exclusion). LMS web: typecheck, lint, related unit tests, Tutor E2E in both themes, axe and no-overflow at 320, 375, 768 and 1440, and the Tutor journeys in `.planning/workstreams/lms/uat/product-gaps/JOURNEYS.md`.

## Operator decision

2026-11-27, operator vanbui: **approved as written**, no amendments, including the three review points: P17-05 (drafts read as Not submitted to Tutors), P17-07 (the Student page covers only shared classes, with no practice or mastery) and item 4's per-question stems (plain text, truncated to 200 characters). Phase 17 builds exactly items 1 to 5.

Operator approval: approved — vanbui — 2026-11-27 — as written
