---
phase: 21-admin-web-portal-and-enrolment-lifecycle
plan: "06"
workstream: lms
status: complete
completed_tasks: [1, 2]
host_verification: complete
updated: 2026-12-07
---

# 21-06 execution record

Scope: plan 21-06 only (later-term re-enrolment and same-term transfer). It ran in a single-agent session with no separate executor. Shared-backend reconciliation: `git log HEAD..main -- apps/backend` and `HEAD..origin/main` returned nothing, so no merge was needed. No dependency, schema, specification or JDL change: both operations, their scope descriptors, catalogue rows and request schemas were already in place from 21-01, approved as written.

## Task 1: later-period successor applications

- `src/lms/enrolment/successors.ts` `reenrolAdminEnrolment`: ENROLLED, WITHDRAWN or TRANSFERRED source with a verified `provisionedUser`, plus `targetClassId` in a strictly later academic period. Inside `runAdminRequest` it locks, in order, the actor, the source lead and its learner (`lockedLead`, including the self guard), then the target class. It then checks for a duplicate pending successor (same learner, target period and subject-level) or an open row in the target class and period, and creates one PENDING/APPLICANT successor. The successor carries the immutable predecessor, the same learner, the target's campus, period and subject-level, and the learner's stored details. The source stays unchanged. One `ENROLMENT_REENROLMENT_CREATED` event goes on the source. No identity, membership or contact task is created until the successor is decided.
- Term ordering: dated periods compare by start date; undated periods compare by year and sequence within one period type. A mixed or cross-type pair is refused with `LIFECYCLE_REVIEW_REQUIRED` and never guessed. An approved row with no lifecycle (legacy) is refused the same way.
- The successor row is created through a new single-use, transaction-bound capability (`successorWrite` / `successorRelationWrite`), admitted by the enrolment Document Service rule, the database guard (`model/people.ts`) and the association relation-manager guard (`register.ts`, attach only, for the one created row). `assertEnrolmentAssociations` validates the row, including no predecessor cycle and the same learner, before the create.
- Approval and rejection (`lifecycle.ts`) recognise only a trusted successor: PENDING/APPLICANT, a predecessor that is APPROVED and closed or enrolled, and the same `provisionedUser`. For that case approval reuses the learner: no provisioning, no learner-profile create, no family-guardian step and no password setup (the deliver handler is omitted). It also refuses a destination outside the successor's reviewed period and subject-level. Any other pending row that carries a user is still refused (`INVALID_TRANSITION`), and public or import email collisions keep the identity-owner path.

## Task 2: atomic same-term transfer

- `transferAdminEnrolment`: APPROVED/ENROLLED source into a different class with the same academic period and subject-level; the campus may differ. Classes are locked in documentId order after the learner, consistent with 21-05. In one transaction it:
  1. revokes only the row-bound unfinished placement (`cleanupEnrolmentPlacement`);
  2. closes the source as TRANSFERRED, keeping its class reference and setting `closedAt`;
  3. creates the ENROLLED successor (same learner, immutable predecessor);
  4. connects target membership through `connectEnrolledLearner`;
  5. disconnects the source class only when no other ENROLLED row needs it (`disconnectClosedLearner`, the generalised 21-05 writer);
  6. appends `ENROLMENT_TRANSFERRED` on the source and `ENROLMENT_TRANSFER_RECEIVED` on the successor, with one correlation id;
  7. creates one contact task, on the successor.

  The source's own contact backlog is untouched, and nothing is reprovisioned and no work moves or is deleted. A different subject-level or term is refused, because a fresh reviewed application is the existing path.
- `audit/replay.ts` gains `appendLinkedAdminEvent`, which is usable only from `afterAppend` of the active request (its own async scope, same transaction). It appends a correlated second event with the dedupe key `<request key>:<suffix>` and no replay metadata.
- Allowlists widened to the transfer operation only: the lifecycle writer, the membership connect and close writers, and placement revocation in `token-service.ts`. `enrolmentAction` returns the successor detail and both correlated event ids.
- Inventory: `served-operations.json` regenerated on the host (`served-operations:write`). The diff is additive (the two rows). Checker status: 17 Admin operations served, 32 pending. The matrix rows were pushed before the ledger sort, and their fixtures place a learner before the real HTTP request.

## Decisions

- **No class reference on a pending successor.** The model forbids `lmsClass` on APPLICANT rows. The target class is recorded in the event payload, and the class is chosen again at approval, which is restricted to the successor's stored term and subject-level.
- **The re-enrolment event targets the source.** That is the request path. The successor's provenance is its immutable predecessor.
- **Concurrency evidence is in the new test.** Parallel same-request and different-request calls run on both dialects in `lms-admin-successors.integration.test.ts`, rather than in an edit to `lms-endpoints-concurrency.integration.test.ts`. That file is still run, on both dialects, as reached.
- **The error code `LIFECYCLE_REVIEW_REQUIRED`** (409) is the "Placement needs review" refusal for legacy or unorderable rows.

## Validation (targeted)

Change set: the files above, plus `lms-admin-successors.integration.test.ts`, `helpers/lms-endpoint-runtime.ts`, `lms-authorization-matrix.integration.test.ts`, `phase21-contract.mjs` and `phase21-register.test.mjs`.

| Check | Result |
|---|---|
| Backend build steps (grading build, maintenance-switch refusal, `tsc`, tests `tsc`) | passed |
| `lms-admin-successors.integration` SQLite (first run) | 7 failures: the linked append ran outside the request scope; fixed with a dedicated `afterAppend` scope |
| `lms-admin-successors.integration` SQLite (after fix) | 13 passed, 0 failed |
| Reached SQLite selection, 20 files: CSRM `authorization-matrix`, `lms-authorization-matrix`, `served-operations`, `lms-endpoints-contract`, `contract-catalogue`, `lms-transport-identity.unit`, `lms-enrolment-membership.unit`, `lms-placement-cleanup.unit`, `lms-admin-{lifecycle,withdrawal,trial,replay,audit,contact,enrolments,upgrade}`, `lms-endpoints-enrolment`, `lms-family-enrolment`, `lms-endpoints-concurrency`, `lms-record-scope` | 1905 tests: 1894 passed, 0 failed, 11 skipped (all PostgreSQL cases, run below) |
| PostgreSQL gate (disposable `iam_pg_gate`, `LMS_PG_GATE_REQUIRED=true`): the 10 dual-dialect files above plus successors | 200 passed, 0 failed, 0 skipped (successors 13 per dialect; lifecycle, withdrawal, trial, contact, replay, audit, upgrade, concurrency, record scope) |
| `node --test scripts/lms/phase21-register.test.mjs scripts/lms/check-phase4-contract.test.mjs` | 144 passed, 0 failed |
| `pnpm --dir apps/csrm typecheck` | passed |
| `pnpm --dir apps/lms api:check`, `pnpm --dir apps/csrm api:check` | clean, no declaration diff (no specification change) |

Not reached, so not run:
- CSRM performance specs: no measured CSRM path changed. The only shared-file edits are LMS-enrolment-scoped branches in the association guard and the enrolment model guard.
- CSRM unit and E2E suites: nothing CSRM imports changed.
- LMS web: no page or token change.

Not run in full: the backend suite, the CSRM suites and the LMS suites.

## Next

21-07 (`/gsd-execute-phase 21 --ws lms`, continuing at plan 21-07).
