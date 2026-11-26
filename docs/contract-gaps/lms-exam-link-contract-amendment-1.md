# lms-exam-link-contract amendment 1: a resend kills every earlier link

Phase 8 gap closure (ENR-03), workstream `lms`. Amends the approved record `docs/contract-gaps/lms-exam-link-contract.md` (approved by vanbui on 2026-11-15), section "Token lifecycle". Raised by code review finding A-WR-01 (`.planning/workstreams/lms/phases/08-enrolment-exam-links-and-admin-authoring/08-REVIEW.md`). Operator decision 2026-11-18: "resending an exam link kills an already used link". Decisions D-17 and P8-07..P8-12 are otherwise unchanged.

Operator approval: approved — vanbui — 2026-11-18

Affected workstreams: csrm, lms

| Workstream | Effect | Compatibility |
|---|---|---|
| csrm | None. No route, grant, contract or generated type changes. | Unchanged. |
| lms | Issue (send and resend) expires every live token of the assignment, redeemed or not. | Behaviour change on an admin action; no contract shape change. |

## Why

The approved record contradicts itself. "Issue" supersedes only tokens with `usedAt` null, but "Dead token" and P8-08 say a newer link kills the token. The code follows "Issue", so after a resend the already-used link stays valid beside the new one, and two links open the same attempt.

## Proposed change

Replace the supersede clause of **Issue** with:

> set `expiresAt = now` on every token of the assignment with `expiresAt > now`, whether or not it has been redeemed (superseded).

Consequences, stated so the change is reviewed whole:
- A taker holding the old link gets the uniform 404 on the next read, save or submit. Answers already saved stay in the attempt.
- The attempt belongs to the Student and the test, not to a token (`apps/backend/src/lms/exam/admission.ts`), so the new link resumes the same `IN_PROGRESS` attempt with its saved answers. Its server-side clock is not reset or extended.
- The new token's redemption window is computed as today from its own `expiresAt`; redeeming it on an attempt already in progress sets `usedAt` and the window as for a first start.
- **Send after submit (review finding A-WR-05).** Issue refuses with 409 when the Student's attempt for the test is already `SUBMITTED`, instead of reporting success for a link that is dead on arrival. Nothing is written and no mail is sent.
- Revoke, expiry, the uniform 404, the release gate (no result before or after submit) and the mail-after-commit rule are unchanged.

Code: `apps/backend/src/lms/exam/token-service.ts` (`issueExamLink`) only. The admin page's resend confirmation names the effect: "The earlier link stops working; the student keeps their saved answers."

## Tests

- `apps/backend/tests/lms-exam-links.integration.test.ts` (SQLite and PostgreSQL): resend after redemption makes the old token 404 on read, save and submit; the new token resumes the same attempt with its saved answers and unchanged clock; send after submit is 409 with no token, bookkeeping or mail.
- `apps/backend/tests/lms-exam-redemption.integration.test.ts` unchanged and run.
- `lms-authorization-matrix` unchanged and run.

## Rollback

Restore the `usedAt: { $null: true }` condition and remove the submitted check. Tokens already expired by the new rule stay expired; the admin resends if needed.
