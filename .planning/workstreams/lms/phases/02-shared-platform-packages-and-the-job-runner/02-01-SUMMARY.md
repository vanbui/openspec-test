---
phase: 02-shared-platform-packages-and-the-job-runner
plan: "01"
workstream: lms
status: pending-approval
completed_tasks: [1, 2]
checkpoint_task: 3
approval: pending
operator: pending
decision_date: pending
decision: pending
reviewed_revision: PENDING_REVIEW_COMMIT
requirements_completed: []
---

# 02-01: amended platform batch, pending operator approval

Tasks 1 and 2 are revised for operator **vanbui** directions dated **2026-10-23**. Task 3 remains the approval checkpoint; plan 02-01 is incomplete and no downstream implementation has started. These directions are not approval. All approval fields remain pending, wholeBatch false, reviewedRevision `PENDING_REVIEW_COMMIT`, progress empty. No requirements are marked complete.

## Amended proposal

- Replace the undeployed Keycloak outbox outright with idambox-job. The old schema is a covered 02-13 deletion; no legacy transfer, marker, migration lock, migrationSourceKey or rollback reconciliation remains. Retain all identity guarantees, ADR 0002 blocking-write/deactivation exception, ADR 0004 one-active-externalSubject and all 17 existing backend test/helper files with assertions preserved. IdamBoxUser has no inverse outbox relation and its schema stays NO_CHANGE. Record one development-only database wipe during implementation after approval; no reset happened here.
- EdBright uses the documented system/fallback sans stack and retains source globals.css colours. No source font assets, font-rights prerequisite or font manifest remains. Screenshot baseline must precede every token/CSS/font/theme input edit, and unchanged after/diff evidence remains mandatory.
- Every human application uses the user Keycloak access token in Authorization through idambox-keycloak. Plan 02-07 covers 88 route settings in 20 files, existing verifier/azp binding, unchanged app/function-api/record-scope policies, CSRM transport/tests/Playwright/docs and environment-example cleanup. The development bridge retains its attested development guards, works without Keycloak and fails closed elsewhere. Single human HTTP bearer scheme; scimSourceBearer unchanged. ADR 0004 amendment supersedes its API-token replacement rejection because explicit per-route strategy naming avoids the users-permissions clash. All tracked Keycloak flags stay false.
- Direction 4 replaces all six CSRM_ATTACHMENT storage settings with IDAMBOX_PRIVATE settings outright. Any legacy key present fails boot naming its replacement, never values; no compatibility precedence remains. Plan 02-16 covers all 25 tracked non-Markdown files, with boot-rejection/default/safeguard tests and operator/orchestrator local ignored environment-key renaming at execution time. CSRM scanner/ClamAV, size/quarantine policy and CSRM_ENVIRONMENT retain their names and ownership; privacy/encryption/public-route/local-root safeguards and development `.tmp/attachments` / `ap-southeast-2` defaults remain. No ignored environment file was read or changed.
- Root LICENSE at `afce3c60` records BProton Pty Ltd coverage of EdBright Portal source with Dylan Bui's authorisation and clears EdBright code porting. This is separate from pending batch approval.

## Changed planning and controls

All four contract records and the manifest are revised. 02-CONTEXT has a dated Operator amendments section superseding P2-09, the font portion of P2-13, P2-18 and related transition assumptions. Direction 4 also supersedes P2-21 backward-compatible-input wording; 02-16 task/file inventories and verification now cover every tracked storage setting rename. 02-17 retains existing object-key reads and delivery safeguards without a scope change. Plans 02-01, 02-06..02-10, 02-13, 02-14 and 02-18 have revised tasks/scope; all 18 plans' common boundaries permit the scoped undeployed outbox replacement and retain their standing gate. Plans 02-12/02-17 retain runner/delivery behavior. Exact task inventories match files_modified for every plan. Shared CSRM backend/web impact is recorded in the web record, manifest and csrm STATE; its user behavior and tests remain implementation gates.

The prior amendment's verifier changes were limited to the requested NO_CHANGE/deletion disposition and including the previously omitted final evidence plan 02-18 in coverage. This direction needs no further verifier code changes; its controls are re-digested unchanged. The contract-surface drift rule is preserved. New tests accept an attributed approved outbox deletion, refuse pending/unrecorded deletion, protect IdamBoxUser even through covered progress, and exercise 02-18 coverage. No application code, production schema, JDL, specification, environment example or operational enablement flag changed. No dependency install, provider call, database wipe or service startup occurred. `$LMS_SOURCE` was read only for theme values; nothing was written or executed there. No commit or branch operation occurred.

## Revision and digest evidence

- Clean starting/current HEAD and baselineHead: `b8f67d49613c4c7579032eaab44c36d5c8122714`.
- Baseline tree: `60e3f69eedb3a8fcf61a54a113b18958a49391cc`; initial working-tree delta was empty.
- Four record digests, two verifier-control digests and 16 plan digests (02-03..02-18) are regenerated in the manifest.
- Coverage contains 233 plan/path occurrences and 198 unique baseline file digest/absence entries, read from that HEAD.

Reviewed revision stays **PENDING_REVIEW_COMMIT** until the amended batch is reviewed/committed separately. baselineHead is not an approval revision. The operator independently records the eventual full reviewed commit and whole-batch approval afterwards; material amendments require renewed review.

## Targeted verification — 2026-10-23

| Command/check | Actual result |
|---|---|
| `node --test scripts/lms/verify-phase2-contract-batch.test.mjs` | PASS: 40 tests, 40 passed, 0 failed, 0 skipped |
| `node scripts/lms/verify-phase2-contract-batch.mjs --pending` | PASS: 4 records, 0 progress; pending approval, no implementation authorized |
| Tracked storage-key inventory | PASS: 25 files, all covered in 02-16 task scopes and delivery record; legacy names reserved for rejection/negative fixtures at implementation |
| All 18 plan file inventories versus task scopes and standing gates | PASS; no missing or extra task path |

## Standing gate and pending prerequisites

Implementation-dependent gates remain **BLOCKED pending approval**, never passed. No runtime result follows from verifier success. Historical Phase 1 evidence does not certify this amended batch.

| Gate | Required disposition |
|---|---|
| Actual whole-batch operator decision and `--approved` | APPROVED 2026-10-23 by operator vanbui at reviewed revision `0a484807`; `--approved` passes |
| `pnpm --dir apps/backend test`, unchanged CSRM authorization matrix | BLOCKED pending implementation; full suite once per plan as required |
| CSRM typecheck, `test --maxWorkers=6`, `api:check`, full E2E | PENDING implementation standing-gate evidence; unchanged user behavior required |
| CSRM Phase 8 performance rerun | PENDING shared-backend plans, quiet host, unchanged budgets/route overrides |
| SQLite/PostgreSQL job locking, fences, identity replacement, restart/shutdown | BLOCKED pending approved implementation; preserve all 17 test/helper assertion maps |
| One-time local development reset | PENDING after approval; dev state only, no production reset or transfer |
| Frozen CSRM before/after screenshots, contrast/axe and package browser/build | PENDING; before capture precedes all token inputs; no rebaseline/relaxed masks |
| ADR 0002/0004 amendments and ADR 0008/0009 acceptance | Amendments owned by implementing 02-13/02-07; acceptance requires full implementation evidence |

## Task 3 handoff

Stay at the **02-01 approval checkpoint for the amended batch**. The next step is independent review/commit and the operator's actual approval of these exact bytes. Only successful `--approved` after that decision permits 02-02 onward. No downstream execution, synthetic approval or commit occurred here.


## Approval outcome

Operator vanbui approved the whole amended batch on 2026-10-23 (reviewed revision `0a4848079480e4653d770765a31d241de12ac925`, all four record digests confirmed). `node scripts/lms/verify-phase2-contract-batch.mjs --approved` passes. Plan 02-01 is complete; 02-02 onward may run within the approved records.
