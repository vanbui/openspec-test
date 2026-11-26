---
phase: 09-hardening-and-uat
plan: "05"
status: complete
completed: 2026-11-18
commits: [51c6bdcd]
requirements: [QA-04, QA-05]
---

# 09-05 Summary: admin and exam-page fixes for the deferred Phase 8 warnings

| Warning | Fix | Evidence |
|---|---|---|
| B-WR-03 | The authoring page has a Delivery select (online / offline paper), disabled once the test has questions, matching the model rule. `withContiguousOrder` renumbers offline drafts 1..N in page order on every add or remove of a question or passage. Online drafts keep their orders | `lms-authoring-admin-state.unit.test.ts` |
| B-WR-06 | `localCalendarDate` in `offline-exams/state.ts` gives the default exam date from local date parts | `lms-omr-admin-state.unit.test.ts` |
| B-WR-07 | MathInput marks prop-sync transactions with an `external` annotation and `Transaction.addToHistory.of(false)`. The update listener skips `onChange` for them | Admin build passes. There is no unit harness for CodeMirror in the admin; a live check in the admin is scheduled for the 09-07 browser pass and is recorded there |
| C-WR-06 | The admin send refuses a test whose questions, passages or options carry images, with 409 `EXAM_HAS_MEDIA_MESSAGE`, before any token or mail. The exam page no longer renders one `role="alert"` per image; the player's single alert remains | `lms-exam-links.integration.test.ts` ("C-WR-06 …"): 13 pass |

Also fixed: the authoring page turned every 409 into "The test has attempts…". It now shows the server's reason when one is given, so a delete blocked by assignments (B-WR-04) says why. Test: `lms-authoring-admin-state.unit.test.ts` ("B-WR-04: a 409 with a server reason …").

## Deferred to v2 (recorded per P9-08 and P9-12)

- **C-WR-06, taker half.** `GET /api/v1/lms/exam/session` returns only test metadata, so the intro cannot warn about images before Start without a new field in `specification.json`. The send refusal stops new links for such tests. One edge remains: images added to a test after its link was sent. Showing images through exam links (a token-scoped file operation) also needs a contract change. Both go to the v2 backlog, and are listed for the operator in `09-UAT.md`.

`git diff --quiet -- docs/references/specification.json` holds: no contract change.

## Validation (targeted)

| Check | Result |
|---|---|
| Backend `tsc` and `tsc -p tests`; admin build (`pnpm --dir apps/backend build`) | pass |
| Backend selection (shared with 09-04) | 607 pass, 0 fail, 2 PostgreSQL skips |
| `pnpm --dir apps/lms typecheck`, `lint` (semantic-style guard: 0 violations) | pass |
| `exam-link.spec.ts` | runs in the 09-02 sweep (exam mode, both themes); result recorded in `09-EVIDENCE.md` § QA-02 |
