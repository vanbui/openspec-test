---
phase: 03-lms-domain-model
plan: "01"
subsystem: lms contract batch
status: checkpoint
checkpoint: "Task 3 (checkpoint:decision, gate blocking): operator approval of the whole batch is pending"
tags: [lms, contract-gap, approval, verifier, phase-3]
requires: []
provides:
  - "Seven lms-domain contract-gap records covering the complete Phase 3 surface"
  - "Pending digest-bound manifest docs/contract-gaps/lms-domain-model-approval.md (batch lms-phase3-03-01)"
  - "Fail-closed verifier scripts/lms/verify-phase3-contract-batch.mjs with --pending, --approved and --implementation 03-NN"
affects: [csrm, lms, iam]
tech-stack:
  added: []
  patterns: ["Phase 2 digest-bound batch verifier ported to Phase 3"]
key-files:
  created:
    - scripts/lms/verify-phase3-contract-batch.mjs
    - scripts/lms/verify-phase3-contract-batch.test.mjs
    - docs/contract-gaps/lms-domain-jdl.md
    - docs/contract-gaps/lms-domain-academic-content.md
    - docs/contract-gaps/lms-domain-writing-tests.md
    - docs/contract-gaps/lms-domain-practice-people-audit.md
    - docs/contract-gaps/lms-domain-seeds-people.md
    - docs/contract-gaps/lms-domain-record-scope.md
    - docs/contract-gaps/lms-domain-invariants-indexes.md
    - docs/contract-gaps/lms-domain-model-approval.md
  modified: []
decisions:
  - "Proposals only; approval stays pending (operator, date, decision, wholeBatch, reviewedRevision and recordDigestsConfirmed left for the operator)"
  - "Verifier hardening over Phase 2: no-change paths may not be listed as affected; plan digest count must be exactly 16; git and JSON errors print fixed messages; repository reads refuse non-files and links escaping the root"
metrics:
  completed: "2026-11-04"
actuals:
  tokens: 69900
  tasks: 2
  commits: 0
plan_head_before: d1f508e11a6014621dfefa85aea76cecea9eba69
plan_head_after: d1f508e11a6014621dfefa85aea76cecea9eba69
---

# Phase 3 Plan 01: LMS domain model contract batch Summary

Seven digest-bound `lms-domain-*` records specify the complete Phase 3 shared-backend surface (exact JDL section, all 30 `lms-*` schemas, both components, both text custom fields, seeds, D-27 people and realm fixture, record scope, invariants and indexes), a pending whole-batch manifest binds them with the verifier and plans 03-02..03-17, and the plan stops at the operator approval checkpoint.

**This is a pause, not completion.** Task 3 (operator approval) is reached; no implementation is authorized.

## Tasks

| Task | Status | Output |
|---|---|---|
| 1. Fail-closed verifier and model records | done, uncommitted | verifier and tests; `lms-domain-jdl.md`, `lms-domain-academic-content.md`, `lms-domain-writing-tests.md` |
| 2. Behaviour records and pending manifest | done, uncommitted | `lms-domain-practice-people-audit.md`, `lms-domain-seeds-people.md`, `lms-domain-record-scope.md`, `lms-domain-invariants-indexes.md`, `lms-domain-model-approval.md` |
| 3. Operator approves or holds | **checkpoint reached; approval pending** | none (the executor writes no approval field) |

Commits: none. The orchestrator instructed that all changes stay uncommitted for its review; `commits: 0` reflects that, and the manifest's `reviewedRevision` stays `PENDING_REVIEW_COMMIT` until the orchestrator commits the batch and the operator records it.

## Changed paths (all new, untracked)

- `scripts/lms/verify-phase3-contract-batch.mjs` (SHA-256 `1c5e0c9b845597be9647c47525423e3b3fa8524629c5feb395da66145dc736bc`)
- `scripts/lms/verify-phase3-contract-batch.test.mjs` (`15ece08b0156d80848e819b26b4a6ceeb1f0d1f3b506f7a2e969b15b8e1c2b50`)
- `docs/contract-gaps/lms-domain-jdl.md` (`aca7e10943edde4d61a190f76b0402ca697d59e36078122344b3a0c8eb904588`)
- `docs/contract-gaps/lms-domain-academic-content.md` (`704e56c65e45be7a6b971ad9d92c15c14f06becf0702d0162952cc205bffd4bd`)
- `docs/contract-gaps/lms-domain-writing-tests.md` (`acfa9d2a528cd54509121bc9fddccff11f935b9bde03b361eee14c2a1ca4471c`)
- `docs/contract-gaps/lms-domain-practice-people-audit.md` (`309ecaabf59f0d13682d2ddd68dfd9b3c7ba7c3ec1c0e0279ebeb15e7a921279`)
- `docs/contract-gaps/lms-domain-seeds-people.md` (`1fbfb92c6d180378413b0a6d6f75991103dc8137dc0d2434ba3e577685eadbc9`)
- `docs/contract-gaps/lms-domain-record-scope.md` (`0f27bc03a364d47669255cdfc67c87effe00b683192afaadec7c85cc8d41e799`)
- `docs/contract-gaps/lms-domain-invariants-indexes.md` (`a206247fcbabd95e8121f68cbb86995f3355e53878c6a756afb887406e773ef1`)
- `docs/contract-gaps/lms-domain-model-approval.md` (manifest; mutable bookkeeping)
- `.planning/workstreams/lms/phases/03-lms-domain-model/03-01-SUMMARY.md` (this file)

No schema, component, JDL, specification, seed, policy, bootstrap, realm or application file changed: `git diff --stat -- apps docs/references docker` prints nothing. STATE.md and ROADMAP.md are not touched (the orchestrator records the checkpoint).

## Verification

- `node --test scripts/lms/verify-phase3-contract-batch.test.mjs`: exit 0; tests 133, pass 132, fail 0, skipped 1. The skip is the file symbolic-link case, skipped with the explicit reason "the operating system refused symbolic link creation without privilege" (Windows without developer mode); the junction case that escapes the root runs and passes.
- `node scripts/lms/verify-phase3-contract-batch.mjs --pending`: exit 0, stdout:

  ```
  {"mode":"pending","records":7,"progress":0,"status":"pending approval; no implementation authorized"}
  ```

- `node scripts/lms/verify-phase3-contract-batch.mjs --approved`: exit 1, stderr `Contract batch refused: Reviewed revision pending; approval cannot pass`.
- Acceptance checks: the academic and writing records together name 24 `apps/backend/src/api/lms-*/content-types/lms-*/schema.json` paths in backticks plus both component paths; every record contains csrm, lms, iam and "pending whole-batch approval"; every `files_modified` path of plans 03-02..03-17 (141 coverage entries) appears in backticks in at least one mapped record; `lms-domain-seeds-people.md` has the section "Development people and realm fixture" with subjects ending 5e11..5e14, both fixture paths in backticks and iam named.
- Manifest: version 1, batch `lms-phase3-03-01`, baselineHead `d1f508e11a6014621dfefa85aea76cecea9eba69`, baselineTree `4f60a032b7742321d2ec36dc9f0d8b3ee73bd637`, initialWorkingTree `{}`, 7 record digests, 2 control digests, 16 plan digests, 107 baseline files, reviewedRevision `PENDING_REVIEW_COMMIT`, approval all pending with wholeBatch false, progress `[]`, integrations `[]`.
- Standing gate: this plan changes documents and scripts only; the orchestrator records the current baseline. Every approval-dependent implementation proof is BLOCKED pending approval, not passed.

## Decisions flagged for the operator (from the manifest)

1. F-01 D-18 reconciliation: both text custom fields registered unconditionally as storage only.
2. F-02 `releasedAt` as the business release field; framework `publishedAt` never release state.
3. F-03 Uppercase enum storage with the listed translations.
4. F-04 Retained decimal score, datetime academic dates, multiple images and other declined draft narrowings.
5. F-05 Entrance tests denied to Tutors until an explicit binding exists.
6. F-06 The dual person's CSRM Security Analyst grant (resolved by application csrm and name, merged; Tutor only when the CSRM Role is absent).
7. F-07 Dropped optional indexes (cron scan, latest attempt, three event-log secondaries); six retained on PostgreSQL only.
8. F-08 Released submissions never expose `aiDraft*` fields.
9. F-09 New private field `lms-question-attempt.masteryAppliedAt` for idempotent mastery.
10. F-10 The iam midPoint check `docker/midpoint/e2e/journey-seed.test.mjs` pins a digest of the realm import (stale since 01-09b). Resolved by the orchestrator before the review commit: plan 03-12 Task 2 now refreshes that one pinned digest and must leave the test passing (`391d66f5`), the records say so, and the pending manifest was regenerated on that baseline. Approving the batch approves this change.
11. F-11 The four D-27 people (emails, usernames, subjects, Roles, classes, development passwords) as proposed.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Security] Verifier error messages could echo git stderr or manifest bytes**
- **Found during:** Task 1
- **Issue:** The Phase 2 pattern prints `error.message`; a failed `execFileSync` message carries git stderr and a `JSON.parse` error quotes manifest text, contrary to "never print git stderr or file contents".
- **Fix:** git failures and manifest parse failures raise fixed messages (`Git command failed`, `Invalid manifest JSON`); tested.
- **Files modified:** `scripts/lms/verify-phase3-contract-batch.mjs`, `.test.mjs`

**2. [Rule 2 - Security] Repository reads accepted directories and compared against an unresolved root**
- **Found during:** Task 1
- **Fix:** reads require a regular file and compare real paths of root and target (refusing links that escape the root); `head` is resolved lazily so the link test runs in a temporary non-repository directory.

**3. [Rule 2 - Correctness] A no-change path could be listed as an affected path**
- **Fix:** coverage containing any NO_CHANGE path is refused; the plan digest map must hold exactly the 16 plans.

### Findings recorded instead of fixed (out of scope for this plan)

- F-10 is resolved in plan 03-12 (see item 10); no operator remedy choice remains.

## Known Stubs

None. The records are proposals by design; no code was written.

## Threat Flags

None beyond the plan's threat model; the verifier only reads repository files and git objects.

## Self-Check: PASSED

- All ten created files exist (checked with `test -f`).
- No commits were expected (orchestrator instruction); HEAD is still `d1f508e11a6014621dfefa85aea76cecea9eba69`.
- `--pending` passes, `--approved` refuses, the verifier suite passes.
