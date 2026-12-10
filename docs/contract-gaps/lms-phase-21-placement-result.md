# lms: Phase 21 placement released-result summary (additive field)

**Status:** Approved as written by the operator (vanbui) on 2026-12-10. Proposed 2026-12-10 by the lms workstream (v2.0 Phase 21, plan 21-16 Task 2).
**Affected workstreams:** `lms` owns placement assignments and the Admin placement page. `csrm` shares `docs/references/specification.json`; this record adds no CSRM operation, grant or schema, and the CSRM declaration changes only by the regenerated shared file.
**Amends:** the approved `docs/contract-gaps/lms-phase-21-admin-operations.md` §6, `PlacementAssignment`. That record already says: "submitted result summary may include only existing released score/maxScore, never an answer key or provisional score". The served schema omitted the field. This record adds it as that sentence describes. It adds no operation, FunctionAPI, grant or content-type field.

## Gap

Plan 21-16 Task 2 asks the Admin placement page to show the submitted released score summary before an Administrator completes placement. The served `LmsAdminPlacementAssignment` is closed (`additionalProperties: false`). Its `attempt` is only `NONE`, `IN_PROGRESS` or `SUBMITTED`, and `apps/backend/src/lms/admin/placement/reads.ts` (`placementAssignmentDto`) selects only `attemptStatus`. No other served Admin response carries a row-bound placement result: `LmsAdminEnrolmentDetail.placement` holds only assignmentId and attemptStatus, and the learner result response carries answers. Task 2 stopped before implementation (`21-16-SUMMARY.md`, "Task 2 contract gate").

## Proposed change

Add one required, nullable property to `LmsAdminPlacementAssignment`:

```json
"result": {
  "oneOf": [
    { "type": "null" },
    {
      "type": "object",
      "additionalProperties": false,
      "required": ["score", "maxScore", "submittedAt"],
      "properties": {
        "score": { "type": "integer", "minimum": 0, "maximum": 100 },
        "maxScore": { "type": "integer", "enum": [100] },
        "submittedAt": { "type": "string", "format": "date-time" }
      }
    }
  ]
}
```

Semantics. These are the existing online-test released-result rule, as `src/lms/family/reads.ts` already serves it to families:
- `result` is non-null only when the assignment's attempt (matched by its own `studentTestKey`) is `SUBMITTED` with a finite stored `score` and a `submittedAt`. Online placement tests are auto-graded at submission, which is when the existing rule treats them as released.
- `score` is the stored attempt score rounded to an integer on the existing 0–100 scale. `maxScore` is always 100. Nothing is inferred: a missing or non-finite score gives `result: null`, never 0.
- `NONE`, `IN_PROGRESS`, revoked-before-submission and missing attempts give `null`. A revoked assignment whose attempt was already submitted keeps its result, because submitted history is preserved.
- It never includes answers, `isCorrect`, an answer key, per-question points, elapsed time, provisional or in-progress scores, token data or the attempt id.

The field appears on every response that uses `LmsAdminPlacementAssignment`: the placement assignment list and the assign/send/revoke responses. The existing `lms/admin-list-placement-assignments` read stays under its current FunctionAPI and Admin campus scope.

## Checker composition and compatibility

The specification change is purely additive to one closed object. `pnpm --dir apps/lms api:check` and `pnpm --dir apps/csrm api:check` regenerate both declarations; the CSRM file gains the same component property and nothing else. Served-operation counts are unchanged, as are the 49 Admin rows and the retirement rows. `scripts/lms/check-phase4-contract.mjs` needs only its projection allowlist for this schema, if it pins property names.

## Required tests and approval follow-through

1. Backend: `lms-admin-placement.integration` asserts `result` for NONE, IN_PROGRESS, SUBMITTED with a score, SUBMITTED with a null score, and revoked after submission. A deep scan of every placement response finds no answer, `isCorrect`, attempt id or token material. SQLite and the disposable PostgreSQL gate.
2. Matrices: the LMS authorization matrix projection for the placement rows includes `result`; the CSRM matrix stays unchanged.
3. Web: `apps/lms/src/features/admin/placement/schema.ts` gains the closed shape. Task 2's review shows "Score: n / 100" only when `result` is non-null, and a literal "Not submitted" or "No score" otherwise.
4. Then resume 21-16 Task 2 as planned: completion journey and private exam images.

## Reversibility

Removing the property restores the current closed shape. No stored data, migration or grant changes.

## Operator decision

Approved as written by the operator (vanbui) on 2026-12-10. Implement the property, its semantics and the tests above exactly, then resume 21-16 Task 2.
