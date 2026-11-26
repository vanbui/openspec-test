---
phase: 08-enrolment-exam-links-and-admin-authoring
plan: "17"
gap_closure: true
status: complete
completed: 2026-11-18
requirements: ["ENR-03"]
---

# 08-17 Summary: exam-link contract amendment 1

Implements `docs/contract-gaps/lms-exam-link-contract-amendment-1.md` (approved by vanbui, 2026-11-18). Closes review A-WR-01 and A-WR-05 as the record words them.

## What changed

- `issueExamLink`: inside the transaction, after the lock, the revoked check and the usable-assignment check, the Student's attempt for the test is looked up (the same lookup `resolveExamToken` uses). `SUBMITTED` refuses with 409 "The student has already submitted this test." before any write, so no token, no bookkeeping and no mail. The supersede query now selects every token of the assignment with `expiresAt > now`, redeemed or not (the `usedAt: { $null: true }` filter is gone), and expires each through the existing `expireExamToken` capability write.
- `examFailure(status, explicitMessage?)`: an optional message; `EXAM_SUBMITTED_MESSAGE` exported. The revoked 409 keeps its message and still answers first.
- Revoke, resolve, redemption, the uniform 404, the release gate and mail-after-commit are unchanged.
- Admin resend confirmation: "The earlier link stops working; the student keeps their saved answers." (verbatim from the record). The page shows the 409 through `requestFailure`'s server message (08-14), unchanged.

## Tests

New two-engine block "exam link amendment 1" in `lms-exam-links.integration` on the exam runtime helper:
- Token A issued, started (usedAt set), one answer saved; resend gives B. A answers the uniform 404 on session, save and submit. B's session shows the same attempt, the saved answer, the same `startedAt`, `elapsedSeconds` not reset. Start with B returns the same IN_PROGRESS attempt, sets `usedAt`, and sets `expiresAt` to `redeemedWindowExpiresAt(original, usedAt, 3600)`. One attempt in total.
- After submit, `issueExamLink` rejects 409 with the message, the mailer is not called, and sentAt, sendCount, lastSentBy and every token row are unchanged. The admin route `POST /lms/test-assignments/:id/exam-link` (an admin session with `admin::lms.exam-link.send`) returns 409 with the same message and writes nothing. After revoke, the revoked 409 answers first.

Deviation: the plan put the admin route case "through the file's admin session helpers", but `lms-exam-links.integration` has none. The case builds an admin session inline, as `lms-assignments-admin.integration` does.

`lms-assignments-admin-state.unit`: the resend title and full body; a first send has no such sentence.

## Validation (targeted)

| Check | Result |
|---|---|
| admin production build | pass |
| SQLite: `lms-exam-links` + `lms-exam-redemption` + `lms-assignments-admin` + `lms-authorization-matrix` integration | 675 passed, 0 failed; 3 skipped were the PostgreSQL halves |
| PostgreSQL (disposable `iam_pg_gate`, throwaway shell credentials, `LMS_PG_GATE_REQUIRED=true`): exam link lifecycle, exam link amendment 1, public exam redemption, plus the two `lms-endpoints-public` PostgreSQL limiter cases | 19/19, 0 skipped |
| `lms-assignments-admin-state.unit` | pass |
| gates: unredeemed-only filter 0; record sentence 1 | hold |
| `pnpm-lock.yaml`, `docs/references/specification.json` | unchanged |

Not run: CSRM (no CSRM route, grant or contract change; the CSRM matrix runs in the 08-20 union), the CSRM performance spec, the full backend suite.
