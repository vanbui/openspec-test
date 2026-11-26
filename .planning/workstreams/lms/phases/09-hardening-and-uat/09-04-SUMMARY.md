---
phase: 09-hardening-and-uat
plan: "04"
status: complete
completed: 2026-11-18
commits: [facdfed3, 149d7e65]
requirements: [QA-04]
---

# 09-04 Summary: backend fixes for the deferred Phase 8 warnings

Before execution, `git log HEAD..main -- apps/backend` was empty, so no merge was needed (P9-11).

| Warning | Fix | Test (name contains the ID) |
|---|---|---|
| A-WR-02 | `examOperation(method, path)` in `src/policies/lms-exam-token.ts` lowercases and drops trailing slashes. Both `lms-exam-token` and `idambox-app-enabled` use it, so with LMS off every exam path answers the uniform 404 | `lms-application-flags.unit.test.ts` |
| A-WR-03 | `assignmentDeliveryDatabaseWrite` treats a `createMany` array row by row and refuses any server-owned delivery field (capability writes are never bulk) | `lms-exam-links.integration.test.ts` ("ordinary … bulk … writes remain refused") |
| A-WR-04 | Issue no longer waits for the test window (redemption still checks it). On the admin route, a test that is not online, has ended, or opens after the link would expire gets a 409 with a reason: `EXAM_NOT_ONLINE_MESSAGE`, `EXAM_ENDED_MESSAGE`, `EXAM_OPENS_AFTER_EXPIRY_MESSAGE`. Token routes keep the uniform 404. This follows the review's recommendation; the plan's first idea (refuse every not-yet-open window) would have stopped legitimate early sends | `lms-exam-links.integration.test.ts` |
| B-WR-04 | `changeDraft(…, "delete")` refuses with 409 `TEST_HAS_ASSIGNMENTS_MESSAGE` while assignments reference the test | `lms-assignments-admin.integration.test.ts` |
| B-WR-08 | The candidate lookup rethrows anything but the expected 404/409 refusal | `lms-assignments-admin.integration.test.ts` (an injected database failure answers 500 with no internal detail) |
| B-WR-02 | `cleanQuestion` (now exported) keeps an option's own `imageRef` unless that image was dropped | `lms-docx-clean.unit.test.ts` |
| B-WR-10 | The unreachable second `targetFingerprint` check is deleted | `lms-omr-contract.unit.test.ts` (unchanged, passes) |
| B-WR-09 | Already closed in the code: `importDocx` sends only `{ order, body }` to `docxSuggestions`, so no answer key leaves the system | — |

No content type, JDL or `specification.json` changed.

## Validation (targeted)

Change set: `apps/backend/src/policies/{idambox-app-enabled,lms-exam-token}.ts`, `src/lms/{model/attempt,exam/token-service,authoring/service,admin/assignments/service,docx/index,omr/contract}.ts`, and their tests.

| Selection | Result |
|---|---|
| `lms-application-flags.unit`, `lms-exam-links.integration` | 22 pass, 0 fail, 2 skipped (the PostgreSQL variant of the lifecycle) |
| `authorization-matrix.integration`, `lms-authorization-matrix.integration` (policies changed) | 876 pass, 0 fail, 0 skipped, at `facdfed3` |
| `lms-docx-clean`, `lms-docx-import`, `lms-omr-contract`, `lms-omr-admin-state`, `lms-authoring-admin-state` units; `lms-exam-links`, `lms-assignments-admin`, `lms-omr-routes` integrations | 607 pass, 0 fail, 2 skipped (PostgreSQL), after 09-05's edits too |

The PostgreSQL cases run in the 09-08 milestone gate against the compose PostgreSQL. No suite ran in full.
