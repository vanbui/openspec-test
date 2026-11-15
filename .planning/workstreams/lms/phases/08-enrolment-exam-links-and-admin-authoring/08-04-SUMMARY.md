---
phase: 08-enrolment-exam-links-and-admin-authoring
plan: "04"
status: complete
subsystem: lms-exam-links
tags: [lms, exam-links, admin, authorization]
requires: [08-01]
provides: [hashed-exam-token-lifecycle, guarded-admin-send-and-revoke]
affects: [08-05, 08-07, 08-10, 08-11]
tech-stack:
  added: []
  patterns: [transaction-bound-single-use-capabilities, stub-mail-transport]
key-files:
  created:
    - apps/backend/src/lms/exam/config.ts
    - apps/backend/src/lms/exam/capability.ts
    - apps/backend/src/lms/exam/token-service.ts
    - apps/backend/src/lms/admin/exam-links.ts
    - apps/backend/tests/lms-exam-token.unit.test.ts
    - apps/backend/tests/lms-exam-links.integration.test.ts
  modified:
    - apps/backend/src/lms/model/attempt.ts
    - apps/backend/src/lms/register.ts
    - apps/backend/src/index.ts
completed: 2026-11-15
duration: 14min
commits: 2
plan_head_before: 2fc9aa4a0934f912f74f3e7f6095ed4fda307cd4
plan_head_after: 7a723107b0fc9b90bb2bc7c41d370f9a968cef4c
actuals:
  tokens: 11631
  tasks: 2
  commits: 2
---

# Phase 8 Plan 4: Exam-link token lifecycle Summary

Hash-only exam tokens, transactional send/resend/revoke bookkeeping and separately authenticated admin routes now use single-use server write capabilities.

## What changed

- Confirmed both contract-gap records carry operator approval before implementation.
- Added 256-bit base64url tokens with SHA-256 lookup, strict lifetime parsing (48 hours by default; 1..168), validated public origins, and the approved redemption-window calculation for the next plan.
- Issuance locks and re-reads the assignment, expires unredeemed live tokens, inserts only a hash, and increments delivery metadata in one transaction. Mail is sent after that transaction through the platform mailer with the LMS context. The response includes `sentAt`, `sendCount` and `expiresAt`, as the approved record requires.
- Transport failure returns a fixed 503 after preserving the committed token and bookkeeping; no transport exception or clear link escapes. Revoke expires every assignment token and is idempotent; another send against the revoked assignment returns 409.
- Database token writes require an exact capability bound to the host, transaction, assignment, purpose, row and data object. Ordinary document, database, bulk and relation-only token writes remain refused. Assignment delivery fields also have a database-level guard; accepted restatements are stripped from updates so they cannot overwrite a concurrent trusted write.
- Registered send/manage actions and send/revoke routes only when LMS is enabled. Each route retains the app gate, authenticated admin policy and exact action policy. Request validation requires a session, one assignment identifier, an empty object body and no query input.
- Existing approval registration remains unchanged. Public exam routes and redemption are delivered by 08-05.

## Commits

| Task | Commit | Result |
| --- | --- | --- |
| 1 | `0f937902` | `feat(lms): add capability-guarded exam link token lifecycle` |
| 2 | `7a723107` | `feat(lms): register guarded admin exam link send and revoke routes` |

## Targeted validation

| Check | Result |
| --- | --- |
| `pnpm run grading:build` | Passed |
| `node scripts/refuse-maintenance-switches.mjs` | Passed |
| `pnpm exec tsc --pretty false` | Passed |
| `pnpm exec tsc -p tests/tsconfig.json --pretty false` | Passed after the concurrently added admin test fixture was corrected by its owner |
| `lms-exam-token.unit.test.js` | 7 passed, 0 failed, 0 skipped |
| `lms-exam-links.integration.test.js`, selection `registration|SQLite` | 8 passed, 0 failed, 0 skipped |
| Unchanged `lms-endpoints-approval.integration.test.js`, selection `^register declares` | 1 passed, 0 failed, 0 skipped |

The SQLite run used the existing in-process domain harness: a disposable local database, an explicit non-configuration-file `ENV_PATH`, blocked fetch, disabled telemetry/provisioning, no HTTP listener and no development server. The mail transport was a recording stub. Its checks cover hash-only storage, safe metadata, resend supersession, bookkeeping, ordinary write refusals, sanitized mail failure, idempotent revoke, revoked-send refusal, unavailable-token errors and absence of clear tokens from captured logs.

The first SQLite boot exposed the action grouping metadata incompatibility described below. The corrected rerun passed. No full suite was run.

## Deviations and reviewer follow-up

1. **Framework metadata adapter:** the record describes category `LMS` in section `plugins`. Installed Strapi 5.51 rejects `category` for plugin actions; that property is allowed only in section `settings`. Plugin grouping uses `subCategory`, so these actions use `section: "plugins", subCategory: "LMS"`. Action identifiers, names, authorization and registration gating remain exactly as approved.
2. **Protected configuration files:** no environment file, including the example file, was read or edited. The requested example placeholders were omitted under the operator guardrail. Runtime parsing and defaults are implemented and tested.
3. **Not verified live:** PostgreSQL integration, HTTP 401/403/404 behavior, admin sessions and missing-action enforcement through a mounted server, the remainder of approval integration, real mail delivery, browser behavior and performance remain for the reviewer. PostgreSQL and HTTP selections were not run because this execution prohibits network calls. The route policy declarations and session refusal were exercised locally.
4. Shared phase state and requirement acceptance remain with phase orchestration. ENR-03 is not declared accepted by this plan alone; it also needs 08-05/08-06 and reviewer verification.

No dependencies were added. No pushes, pull requests, external service calls or destructive git operations were performed. No incomplete implementation stub remains in this plan's delivered scope.

## Self-Check: PASSED

All six created files and the three modified source files are present. Both task commits exist, the scoped diff has no whitespace errors or file deletions, and the measured commit count is two. Live verification limitations are recorded above.
