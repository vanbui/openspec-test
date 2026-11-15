---
phase: 08-enrolment-exam-links-and-admin-authoring
plan: "10"
subsystem: lms-admin-authoring
tags: [strapi, admin, assignments, exam-links]
requires: [08-04, 08-07]
provides: [test-assignments-admin]
affects: [08-11]
requirements-completed: [ENR-03, ENR-04]
tech-stack:
  added: []
  patterns: [document-service-transactions, read-only-delivery-bookkeeping]
key-files:
  created:
    - apps/backend/src/lms/admin/assignments/service.ts
    - apps/backend/src/lms/admin/assignments/routes.ts
    - apps/backend/src/lms/admin/boundary.ts
    - apps/backend/src/admin/lms/test-assignments/page.tsx
    - apps/backend/src/admin/lms/test-assignments/state.ts
    - apps/backend/tests/lms-assignments-admin.integration.test.ts
    - apps/backend/tests/lms-assignments-admin-state.unit.test.ts
  modified:
    - apps/backend/src/lms/admin/exam-links.ts
    - apps/backend/src/lms/admin/extensions.ts
    - apps/backend/src/lms/omr/routes.ts
    - apps/backend/src/admin/lms/pages.tsx
    - apps/backend/tests/lms-exam-links.integration.test.ts
    - apps/backend/tests/lms-admin-extensions.integration.test.ts
key-decisions:
  - The list filters by exactly one test or one Student; filtered by test it returns the candidates an exam link can serve (module test, the class roster; entrance test, Students provisioned from an approved enrolment).
  - Create is all or nothing in one transaction through the Document Service, and refuses a duplicate, an ineligible Student, or a test an exam link cannot serve (offline, or a broken target) with 409.
  - One admin path boundary answers 404 for /lms/offline-exams and /lms/test-assignments while LMS is off (the path otherwise answered 405); it replaces the 08-09 offline-exam boundary, so other applications still pay one extra regex test.
  - The page refreshes after every action, including a failed send, because a send that fails on email has already committed its new link and bookkeeping (lms-exam-link-contract.md).
duration: one session
completed: 2026-11-16
coverage:
  - deliverable: Assignment list and create routes
    verification:
      - kind: test
        ref: apps/backend/tests/lms-assignments-admin.integration.test.ts
        status: pass
      - kind: test
        ref: apps/backend/tests/lms-exam-links.integration.test.ts
        status: pass (SQLite); PostgreSQL not run
    human_judgment: false
  - deliverable: Test assignments page
    verification:
      - kind: command
        ref: pnpm --dir apps/backend build
        status: pass
      - kind: test
        ref: apps/backend/tests/lms-assignments-admin-state.unit.test.ts
        status: pass
      - kind: browser
        ref: Strapi develop with LMS on, 1440
        status: pass
    human_judgment: true
---

# 08-10 Summary: Test assignments admin

## What landed

- `1be331a1` feat(lms): `GET` and `POST /lms/test-assignments` and the shared admin path boundary.
- `fe79f682` feat(lms): the test assignments page.
- `3d2070f8` fix(lms): refresh after a failed send, and a mail-failure message.

**Routes** (`apps/backend/src/lms/admin/assignments/`). Both sit behind `admin::lms.test-assignment.manage`, are registered with the 08-04 send and revoke routes only when LMS is enabled, and recheck the flag, the session and the action in the handler.
- The list is paged (page size 25, at most 100) and filters by exactly one of `testDocumentId` or `studentDocumentId`.
- Each row carries the Student (name and email), the test and its target, assignedAt, sentAt, sendCount, revokedAt and attempt state. Rows never include the token, its hash or expiry, `lastSentBy`, `revokedBy` or `studentTestKey`; the test asserts their absence (T-08-20).
- Create takes `{ data: { testDocumentId, studentDocumentIds } }` with 1–100 distinct IDs.

**Page.** The page filters by a test or by a Student. Each assignment shows a status badge (Not sent, Link sent, In progress, Submitted, Revoked) and its read-only dates and send count. You can assign selected candidates, and send or resend a link (shown only to holders of `admin::lms.exam-link.send`) or revoke it. Every one of these actions opens a confirmation, and send, resend and revoke name the recipient by name and email. Pagination is included.

## Validation (targeted)

| Selection | Why | Result |
|---|---|---|
| `lms-assignments-admin` integration (new) | Routes: LMS off 404, 401/403, candidates, refusals without writes, Document Service create, duplicate 409, send and revoke bookkeeping, no token data | pass (SQLite) |
| `lms-exam-links` integration | Shared send and revoke registration | SQLite pass; **PostgreSQL skipped, so not run**: the disposable gate's credentials are in the protected docker env file, which this session may not read |
| `lms-omr-routes`, `lms-admin-extensions` integration | The boundary moved; route list | pass |
| `lms-assignments-admin-state`, `lms-admin-ui` unit | Page state | pass |
| Backend and test `tsc`, admin `tsc`, `pnpm --dir apps/backend build` | Whole package | pass |

In total: 28 pass and 1 skip (the PostgreSQL case) in the integration run, plus 4/4 and 1/1 for the unit tests. **Not run in full:** the full backend suite, both PostgreSQL runs (this file and exam links), CSRM suites (nothing CSRM uses changed) and LMS web suites (`apps/lms` untouched).

## Browser verification (2026-11-16, 1440)

This ran on Strapi develop with LMS on, throwaway development secrets and the stub mailer, against the seeded "UAT module test" in LMS Development Class A.
- The class roster offered Student One. Assigning showed "Assigned to 1 Student" and the row read Not sent.
- The send dialog read "Email a link for "UAT module test" to Student One (lms.student.one@idambox.com)."
- The first send answered 503 because the check script had no `IDAMBOX_MAIL_FROM`. The server had already committed the new link, but the page did not refresh. That gap is fixed in `3d2070f8`: the page now always refreshes and explains the mail failure.
- After a restart with the sender set, Resend gave "Link sent … (send 2)", with Last sent and "Sent 2 times" updated.
- Revoke changed the status to Revoked with its date, and disabled both Send and Revoke.
- There was no horizontal overflow. The only console errors came from the server restart.

**Not done live: opening the emailed link in apps/lms and seeing it dead after revoke.** The stub transport discards messages and the database holds only the hash, so the clear link cannot be captured from the admin side by design. That path is covered by 08-06's real-backend E2E (a backend-issued link opened in apps/lms, 2/2 per theme) and the exam redemption integration test (the revoked case returns the uniform 404). The 08-11 live check should repeat it through a mail capture if the operator wants it end to end.

**Left in the local development database:** Student One's revoked assignment for "UAT module test".

## Follow-ups (not blocking)

- Tests and Students are chosen by typing a document ID. A picker would need a listing the record does not name (Phase 9 polish).
