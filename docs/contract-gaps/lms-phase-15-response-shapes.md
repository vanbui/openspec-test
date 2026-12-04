# lms: Phase 15 response shapes (decision 3, Phase 15 part)

**Status:** Proposed 2026-11-26 by the lms workstream (v2.0 Phase 15). **Approved as written by the operator on 2026-11-26** (see "Operator decision").
**Affected workstreams:** `lms` (reads every operation below). `csrm` reads none of them, but the change is to the shared contract `docs/references/specification.json` and the shared backend in `apps/backend`, so `csrm` is named under the shared-backend rules (`.planning/PROJECT.md`, "GSD Workstreams"). `iam` and `demo`: no change.
**Roadmap decision:** §9 decision 3 (REPORT.md §7, decision 7), "Shared-contract batch for Phases 15 to 17". This record is the Phase 15 part. Phases 16 and 17 write their own records (own attempt state, practice by topic, queue sort and filters, Tutor reads); approving this record does not approve them.

## Summary

Three additive response changes. No content-type, field or relation change. No new operation, route, grant, FunctionAPI or role-function catalogue entry. No request change. Every existing response field keeps its name, type and meaning, so existing callers and generated clients keep working.

| # | Operation | Change | Requirement | Finding |
|---|---|---|---|---|
| 1 | `GET /api/v1/lms/progress/mastery` (`lms/get-mastery`) | Each item gains `knowledgePoint: { title, code, subject }` | STU-11 | LUAT-014 |
| 2 | `GET /api/v1/lms/online_tests/{testId}/kp_cohort` (`lms/get-test-kp-cohort`) | Each item gains the same `knowledgePoint` object | TUT-06 | LUAT-023 |
| 3 | `POST /api/v1/lms/practice/{subjectId}/attempts` (`lms/create-practice-attempt`) | `data` gains `explanation: string \| null` | STU-12 | LUAT-018 |
| 4 | `GET /api/v1/lms/writing_submissions/counts` (`lms/get-writing-submission-counts`) | `data` gains `toMark` and `readyToPublish` | TUT-07 | LUAT-030 |

## 1 and 2: knowledge-point names in mastery and test insights

**Gap.** Both responses carry only `knowledgePointId` (a 24-character documentId) with `correct`, `total` and `mastery`. The web app has no scoped read that resolves a knowledge point's name, so Progress, Mastery and Insights show raw identifiers (LUAT-014, LUAT-023).

**Proposed shape.** Each item gains one required property:

```json
"knowledgePoint": {
  "type": "object", "additionalProperties": false,
  "required": ["title", "code", "subject"],
  "properties": {
    "title": { "type": "string" },
    "code": { "type": ["string", "null"] },
    "subject": {
      "type": ["object", "null"], "additionalProperties": false,
      "required": ["documentId", "name"],
      "properties": { "documentId": { "type": "string", "pattern": "^[a-z0-9]{24}$" }, "name": { "type": "string" } }
    }
  }
}
```

`subject` comes from `knowledgePoint.subjectLevel.subject` and is `null` when that chain is incomplete, so STU-11 can group by subject without a second read. `knowledgePointId` stays.

**Scope and privacy.** The items are the ones the operation already returns, after its existing admission and record scope (own records for `get-mastery`; the Tutor's own classes for `get-test-kp-cohort`). The added fields are reference data (`lms-knowledge-point.title`, `.code`, and the subject's name), never a Student's answer, attempt or mark. `description` is not exposed. Resolving the names never widens which items are returned or changes `correct`, `total` or `mastery`.

**Code.** `apps/backend/src/lms/progress/aggregates.ts`, `apps/backend/src/lms/http/schemas.ts`, and the response projection in `apps/backend/src/lms/scope/operations.ts`.

## 3: explanation after a practice answer

**Gap.** `lms-online-test-question.explanation` is a private field. The practice attempt response returns `isCorrect` and the selected options but not the explanation, so the Student learns only right or wrong (LUAT-018).

**Proposed shape.** `data.explanation`: `{ "type": ["string", "null"] }`, the answered question's explanation (math-markdown source, as authored), or `null` when it has none.

**Scope and privacy.** Returned only in the response to the Student's own answer, for the one question just answered, after the attempt is stored. The `GET /api/v1/lms/practice/{subjectId}` read keeps withholding it (no correctness or explanation for an unanswered item, as recorded in `lms-practice-progress-api.md`). Online-test and exam operations are unchanged: explanations there stay withheld until the existing release rules allow them.

**Code.** `apps/backend/src/lms/practice/operations.ts`, `apps/backend/src/lms/http/schemas.ts`.

## 4: split marking counts

**Gap.** `counts` returns `submitted`, `unreleased` (`submitted - released`) and `released`. `unreleased` mixes work nobody has marked with work whose marks are saved and waiting to be published, so the Tutor dashboard's "To mark" disagrees with the queue (LUAT-030).

**Proposed shape.** `data` gains two required integers (minimum 0), under the same Tutor-only admission, class intersection and complete-parent filter as the existing three:

- `toMark`: `SUBMITTED`, not released (`published` not true or `releasedAt` null), `markedAt` null.
- `readyToPublish`: `SUBMITTED`, not released, `markedAt` set.

`toMark + readyToPublish = unreleased` always holds, and the backend test asserts it. `submitted`, `unreleased` and `released` keep their meaning.

**Code.** `apps/backend/src/api/lms-writing-submission/controllers/tutor-writing.ts` (or its service), `apps/backend/src/lms/http/schemas.ts`.

## Compatibility and rollback

- Additive only. The schemas use `additionalProperties: false`, so the contract (`docs/references/specification.json`) and each response schema in `apps/backend/src/lms/http/schemas.ts` change together, and `apps/lms` regenerates its client (`apps/lms/src/lib/api/generated/schema.d.ts`). CSRM regenerates nothing; `pnpm --dir apps/csrm api:check` stays clean.
- Rollback: revert the backend, contract and generated-client commit together. No data is written or migrated.

## Validation (when approved)

Per `SingleAgentPrompt.md`, "Validation scope":

- Backend build steps of the `test` script, then `lms-endpoints-progress.integration.test.js`, `lms-endpoints-practice.integration.test.js`, `lms-endpoints-writing-tutor.integration.test.js`, `lms-endpoints-contract.integration.test.js`, and the served-operations test. The authorization-matrix test is not reached (no route, policy or grant change) and is not run.
- `pnpm --dir apps/csrm api:check` and the LMS API check.
- No CSRM E2E: CSRM calls none of these operations. CSRM Phase 8 performance spec: not on a measured path.

## Operator decision

2026-11-26, operator vanbui: **approved as written**, no amendments. Phase 15 builds exactly the four changes above.

Operator approval: approved — vanbui — 2026-11-26 — as written

(`scripts/lms/check-phase4-contract.mjs` reads the line above: with it, the four composed schemas are the approved contract; without it, they fail the check.)
