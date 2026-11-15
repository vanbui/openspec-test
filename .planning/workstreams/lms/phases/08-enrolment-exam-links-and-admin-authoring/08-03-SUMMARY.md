# 08-03 Summary: pure authoring and OMR contract modules

**Completed:** 2026-11-15. No approval needed (P8-20): nothing imports these modules yet, no route, registration, dependency or contract change.

## What landed
- `apps/backend/src/lms/authoring/`: `types`, `target`, `normalize-test`, `build-question-data`, `reconcile`, `validate-payload`, ported by intent from `$LMS_SOURCE/apps/backend/src/api/online-test-authoring/`. New support modules: `errors.ts` (a 400 `ValidationError`), `duration.ts` and `question-content.ts`, which wrap the model's own `assertDuration` and `assertOptions` (`src/lms/model/online-test.ts`) so authoring and the Document Service rules cannot drift.
- Entity boundary retargeted to the LMS model: stored `testType` `MODULE`/`ENTRANCE`, `deliveryMode` `ONLINE`/`OFFLINE`, question `answerMode` `SINGLE`/`MULTIPLE`, relation `onlineTest`. The admin input shape keeps the source's lowercase values.
- `apps/backend/src/lms/omr/contract.ts` and `types.ts` from the source OMR contract and service types (Node built-ins only).
- `apps/backend/tests/helpers/expect.ts`: a small `expect` over `node:assert` covering only the matchers the ported tests use, so each source case runs unchanged on `node:test` (D-20).
- Tests: `lms-authoring-{target,normalize,question-data,reconcile,validate-payload}.unit.test.ts`, `lms-omr-contract.unit.test.ts`. Fixtures that described the stored entity were updated to the LMS shape; `it.each` became a loop; two fixtures gained explicit types.

## Validation (targeted)
Change set: the files above only. Reached: backend typecheck (`tsc` source and tests) and the six new unit files. No route, policy, contract or boot path is reached, so no integration, matrix, CSRM or performance test runs.

| Check | Result |
|---|---|
| `npx tsc --pretty false` (apps/backend) | clean |
| `npx tsc -p tests/tsconfig.json --pretty false` | clean |
| `node --test ... lms-authoring-*.unit.test.js lms-omr-contract.unit.test.js` | 178 tests, 178 pass, 0 fail, 0 skipped |

Not run in full: the backend suite.
