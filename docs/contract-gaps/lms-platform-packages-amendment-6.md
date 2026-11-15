# Phase 2 batch amendment 6: identity-consistent fixtures in the 02-10 job tests

**Status: APPROVED 2026-10-24 by operator vanbui.** Affected workstreams: **iam, csrm, lms** (no behaviour change). Amends the approved batch in `docs/contract-gaps/lms-platform-packages-approval.md` (current reviewed revision `0b5c6872`). Decisions, records, controls and baselines are unchanged.

## Why

02-13 Task 1 (observation 28) replaces the Keycloak outbox with `idambox-job`. As the Keycloak transition record requires, the identity boot invariant now refuses any `iam` / `keycloak-sync` job that does not match its user: the dedupe key must equal the user's `documentId`, and the payload, `userDocumentId` and user relation must agree.

Two 02-10 tests use that application and type as a generic fixture, with dedupe keys such as `schema-pending` and payloads that belong to no real identity intent. On their restart and administration-boot cases the identity invariant now correctly refuses them. Four tests fail on SQLite and PostgreSQL. Both files are recorded in 02-10 events (observations 22 and 23), so only a recorded event may change them.

## Coverage addition

| Plan / task | File to admit | Change | Record |
|---|---|---|---|
| 02-13 / 2 | `apps/backend/tests/platform-job-invariants.integration.test.ts` (02-10 / 2) | Use a non-identity fixture type (`iam` / `invariant-fixture`) for the generic invariant cases. Keep every assertion (28 today). | platform-jobs (already names the file) |
| 02-13 / 2 | `apps/backend/tests/platform-job-schema.integration.test.ts` (02-10 / 1) | Make the fixture jobs identity-consistent (dedupe key = user `documentId`, matching payload and relation), or use a non-identity fixture type, keeping every assertion. | platform-jobs (already names the file) |

These changes cover only the files' fixture choices. The 02-10 schema, invariants and their proofs are unchanged. No source file is admitted.

Recorded with 02-13 Task 2. Observations 1–28 are unchanged. The operator confirms the amended batch's reviewed revision.
