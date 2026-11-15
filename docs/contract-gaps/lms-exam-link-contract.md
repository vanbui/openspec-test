# lms-exam-link-contract: exam-link issue, send, revoke and redemption

Phase 8 (ENR-03), workstream `lms`. Decisions: D-17, D-19, D-20; Phase 8 context P8-07..P8-12 (`.planning/workstreams/lms/phases/08-enrolment-exam-links-and-admin-authoring/08-CONTEXT.md`).

Operator approval: approved — vanbui — 2026-11-15

## Summary

A holder of an exam link sits exactly one online test through `apps/lms` `exam/[token]`, without a login session. Strapi issues the link, stores only a hash, and resolves the token to one assignment, one test and one Student. This record adds four public exam operations to `docs/references/specification.json`, a token policy, capability-only writers for the token and the assignment delivery fields, and two admin routes (send and revoke). No content-type schema changes.

Affected workstreams: csrm, lms, iam

| Workstream | Effect | Compatibility |
|---|---|---|
| csrm | The specification gains four LMS-only operations and their schemas under `/v1/lms/exam/`. CSRM routes, grants, projections and its authorization-matrix rows are unchanged. CSRM's generated client is regenerated only if its drift check requires it, and then additively. | Additive. `pnpm --dir apps/csrm api:check` stays clean. |
| lms | New public exam operations, the `lms-exam-token` policy, the token service, send and revoke. The Student attempt routes keep their behaviour; the attempt handlers gain one exam-admission seam. | New. |
| iam | The platform mailer (`src/platform/mailer/`) sends the link with application context `lms`. No identity, Role, SCIM or Keycloak change. | Reuse only. |

## Exact paths

| Path | Change |
|---|---|
| `apps/backend/src/lms/exam/token-service.ts` (new) | `issueExamLink`, `revokeAssignment`, `resolveExamToken`, redeemed-window computation |
| `apps/backend/src/lms/exam/capability.ts` (new) | Single-use write capability bound to host, transaction and assignment (the 07-12 `request-link`/`advisory-complete` pattern) |
| `apps/backend/src/lms/exam/config.ts` (new) | `LMS_EXAM_LINK_TTL_HOURS`, `LMS_PUBLIC_URL` |
| `apps/backend/src/lms/exam/controller.ts`, `apps/backend/src/api/lms-online-test-attempt/routes/exam.ts` (new) | The four public exam operations |
| `apps/backend/src/policies/lms-exam-token.ts` (new) | Token admission |
| `apps/backend/src/lms/model/attempt.ts` | `refuseExamTokenWrite` and the assignment server-owned field rule admit only an active capability; every other write path still refuses |
| `apps/backend/src/lms/attempts/start-save.ts`, `submit-result.ts` | Exam admission seam (below) |
| `apps/backend/src/lms/http/schemas.ts`, the backend schema snapshot and projection metadata | Strict schemas for the exam operations |
| `apps/backend/src/lms/admin/exam-links.ts` (new), `apps/backend/src/index.ts` | Admin send and revoke routes and their actions, registered only when LMS is enabled |
| `apps/backend/.env.example` | `LMS_EXAM_LINK_TTL_HOURS=48`, `LMS_PUBLIC_URL=http://localhost:<lms port>` placeholders |
| `docs/references/specification.json` | Operations and schemas below |
| `apps/lms/src/lib/api/generated/**`; `apps/csrm/src/lib/api/generated/**` only if its drift check requires | Regenerated |
| `apps/lms/src/app/exam/[token]/**`, `apps/lms/src/features/exam/**`, `apps/lms/src/proxy.ts` | The web page (no shared contract; listed for review) |

## Before

- `lms-exam-attempt-token` exists (`tokenHash` 64 hex unique private, `expiresAt`, `usedAt`, `assignment`) and every Document Service and database write is refused.
- `lms-online-test-assignment.sentAt`, `sendCount`, `lastSentBy`, `revokedAt`, `revokedBy` are refused on Document Service input; nothing writes them.
- No issue, send, revoke or redemption exists. `lms-exam-attempt-token` is in `LMS_DENIED_RESOURCES`; no human operation reaches it.

## After

### Token lifecycle

- **Issue** (admin send): `randomBytes(32)` encoded base64url (43 characters). Stored: SHA-256 hex of the token only. In one transaction: lock the assignment; refuse when `revokedAt` is set (409); set `expiresAt = now` on every token of the assignment with `usedAt` null and `expiresAt > now` (superseded); insert the new token with `expiresAt = now + LMS_EXAM_LINK_TTL_HOURS`; set `sentAt = now`, `sendCount = sendCount + 1`, `lastSentBy = <admin user id>`. After commit, send the email. A mail failure leaves the new token valid and returns 503 to the admin with `sentAt` unchanged from the transaction (the admin may resend; resending supersedes).
- **Email**: through `createMailer` with context `{ application: "lms" }`; subject "Your IdamBox LMS test link"; text and HTML bodies with `${LMS_PUBLIC_URL}/exam/<token>` and the expiry time. Development and tests use the stub transport. The token appears in no log line, error message or audit event; audit events carry the assignment id and the token's database id only.
- **Settings**: `LMS_EXAM_LINK_TTL_HOURS` integer, default 48, allowed 1..168; any other value stops the boot with a message naming the setting (no value echoed). `LMS_PUBLIC_URL` must be an absolute http(s) origin with no path, query or fragment; required when LMS is enabled and a send is attempted (503 otherwise).
- **Redemption window**: the first successful start sets `usedAt = now` and, in the same transaction, `expiresAt = min(original expiresAt + window, now + window)` where `window` is the test's `durationSeconds` plus 10 minutes, or 3 hours for an untimed test. Later reads and saves of the bound attempt are allowed until `expiresAt`, submit, revoke or supersede.
- **Dead token**: after submit (the submit transaction sets `expiresAt = now`), revoke, supersede or expiry.
- **Revoke** (admin): sets `revokedAt = now`, `revokedBy = <admin user id>` and `expiresAt = now` on every token of the assignment. Idempotent; a second revoke changes nothing and returns 200.

### Public exam operations

All four: `type: "content-api"`, `auth: false`, policies `[{ name: "global::idambox-app-enabled", config: { application: "lms" } }, "global::lms-exam-token"]`, the public limiter (`src/lms/public/limiter.ts`) with bucket keys `exam-token:<sha256>` and `exam-address:<client address>`, strict bodies. The token travels only in the request header `x-lms-exam-token`; a URL never carries it to Strapi. The test is the one bound to the token; no operation takes a test or attempt id.

| Method and path | operationId | Request | 200 response |
|---|---|---|---|
| `GET /v1/lms/exam/session` | `lms/get-exam-session` | none | `LmsExamSessionResponse`: `{ data: { test: LmsOnlineTestSafe, attempt: null \| { documentId, attemptStatus: "IN_PROGRESS", startedAt, elapsedSeconds, answers: LmsOnlineTestAnswerSafe[] }, expiresAt } }` |
| `POST /v1/lms/exam/attempt` | `lms/start-exam-attempt` | `{ data: {} }` | `LmsStartOnlineTestAttemptResponse` (existing schema): start, or return the bound in-progress attempt |
| `PUT /v1/lms/exam/attempt` | `lms/save-exam-attempt` | `LmsSaveOnlineTestAttemptRequest` (existing schema, complete replacement) | `LmsSaveOnlineTestAttemptResponse` (existing schema) |
| `POST /v1/lms/exam/attempt/submit` | `lms/submit-exam-attempt` | `{ data: {} }` | `LmsExamSubmitResponse`: `{ data: { attemptStatus: "SUBMITTED", submittedAt } }` |

- **Release gate (P8-10)**: no exam response carries `isCorrect`, a score, a percentage, an explanation or any other result field, before or after submit. `LmsOnlineTestSafe` and `LmsOnlineTestAnswerSafe` are the existing Student-safe projections.
- **Errors** (`LmsError` envelope): 400 malformed body or header shape; 404 for every unusable token (missing, unknown, malformed, expired, used by a submitted attempt, revoked, superseded, assignment or test no longer valid, LMS disabled) with one identical body; 409 an expired attempt clock on save (existing behaviour); 429 limiter; 503 temporarily unavailable. No response tells unusable-token cases apart.
- **Isolation**: `global::idambox-function-api` reads only `Authorization` and never the exam header, so the exam header alone on any bearer route (LMS or CSRM) answers 401 exactly as with no credential. A bearer on an exam route is ignored; without a usable exam header it answers the uniform 404. A token is never a login session (D-17): it creates no Auth.js session, cookie or Keycloak session, and admits no other operation.

### Exam admission seam

`global::lms-exam-token` resolves the hash, locks nothing, and sets `ctx.state.lmsExamAdmission = { studentDocumentId, assignmentDocumentId, testDocumentId, tokenId, operation }`. The exam controller maps it to the existing start, save and submit services with the bound test id. Inside those services, an exam admission:
- replaces class membership for MODULE tests with the unrevoked assignment of the same Student and test, re-read after every lock wait;
- keeps the existing assignment check for ENTRANCE tests;
- is refused for any test other than the bound one;
- leaves the bearer path byte-for-byte unchanged (Student attempt tests prove it).

### Admin routes (also listed in `lms-admin-authoring-extensions.md`)

| Method and path | Action | Request | 200 response |
|---|---|---|---|
| `POST /admin/lms/test-assignments/:assignmentId/exam-link` | `admin::lms.exam-link.send` | `{}` | `{ data: { sentAt, sendCount, expiresAt } }` |
| `POST /admin/lms/test-assignments/:assignmentId/revoke` | `admin::lms.test-assignment.manage` | `{}` | `{ data: { revokedAt } }` |

Policies: `global::idambox-app-enabled` (lms), `admin::isAuthenticatedAdmin`, `admin::hasPermissions` with the action. Both actions and routes are registered only when LMS is enabled. Admin routes stay out of `specification.json`, as the Phase 4 approval route does.

## Compatibility

- Additive contract; existing operations and schemas unchanged. CSRM and SCIM routes, grants and matrix rows unchanged.
- Bearer Student attempt routes keep their behaviour; the seam only acts when `lmsExamAdmission` is present.
- No content-type schema, JDL or Role change. Tables stay registered when LMS is off (D-02); with LMS off every exam route answers 404.

## Tests

- `apps/backend/tests/lms-exam-token.unit.test.ts`: hashing, encoding, TTL parsing and bounds, redeemed window, no token in error messages.
- `apps/backend/tests/lms-exam-links.integration.test.ts` (SQLite and PostgreSQL): send, resend supersedes, revoke, revoked send 409, mail stub receives the link, no token in logs, LMS off 404, no admin session 401, missing action 403, ordinary writes to tokens and delivery fields still refused.
- `apps/backend/tests/lms-exam-redemption.integration.test.ts` (both engines): session, start, resume, save, submit, redeemed window, every unusable-token case returns the identical 404, a second test unreachable, no result field before or after submit, MODULE and ENTRANCE tests, concurrent starts create one attempt.
- `apps/backend/tests/lms-authorization-matrix.integration.test.ts`: exam header on bearer LMS and CSRM routes → 401; bearer on exam routes → 404.
- Unchanged and run: `authorization-matrix.integration.test.ts`, `served-operations.integration.test.ts`, the existing Student attempt integration files, `pnpm --dir apps/csrm api:check`, `pnpm --dir apps/lms api:check`, CSRM typecheck if its client regenerates.
- `apps/lms/e2e/exam-link.spec.ts` (both themes, fixture and real backend) and `online-test-player.spec.ts`.

## Rollback

Remove the exam routes, policy and admin routes and restore the write refusals; outstanding tokens are then unusable and expire within their lifetime. Revert the specification and regenerate the clients. No table, column or row is dropped; issued tokens and delivery bookkeeping stay as historical data.
