# 04-02 summary: adopt the reviewed shared contract and reconcile grants

**Status: COMPLETE 2026-11-06.** Tasks 1-4 are committed with progress observations 1-4. Task 4 was added by amendment 1 (operator option A, approved at `4c689f45`, recorded in `25d47496`). The once-per-plan backend suite re-run is green.

## Task results

| Task | Commit | Observation | Targeted checks |
|---|---|---|---|
| 1. Module, playback, materialise and retry-aware submit scope rules | `a795afe3` | 1 | both type checks; 31/31 scope and release-projection unit tests |
| 2. 42 LMS paths and 93 named schemas, CSRM types, shared validators, drift check | `84c71d04` | 2 | 23/23 drift-check tests at the time; `--contract` exit 0; `api:check` clean after commit |
| 3. 43-operation catalogue and registry, corrected access key | `59ff5d67` | 3 | both type checks; 63 pass / 0 fail / 3 skipped (PostgreSQL-gated) across seeds, boot (both flag states), scope and projection |
| 4. (amendment 1) Shared contract tests grade the pending and served Phase 4 delta from the approved ledger; inventory regenerated | `8aee0883` | 4 | 51/51 served-operations, contract-catalogue and transport tests; 23/23 drift-check tests |

The exact parent and revision hashes of each task are in the progress array of `docs/contract-gaps/lms-endpoints-approval.md`; `--implementation 04-02` exits 0.

Orchestrator corrections during review:

- Task 2: the delegated run re-serialized the whole hand-formatted `components` section of `specification.json`. The committed file is the original bytes plus a pure insertion (histogram diff: 10,060 lines added, 0 removed), semantically identical to the delegated result; every existing path, schema, security scheme and metadata value is unchanged.
- Task 3 was finished by the orchestrator after the delegated executor reached its usage limit mid-task; the delegated run had already passed the real-boot checks.

## Once-per-plan backend suite: FAIL

`pnpm --dir apps/backend test` at `5e8392e1` (macOS): 3,721 tests, 3,681 pass, **4 fail**, 36 skipped, 6,547 s. The CSRM authorization matrix passes. The four failures all come from Task 2 documenting 46 LMS operations before any route serves them:

1. `served-operations.integration.test.ts` "every served operation is mounted once, documented and catalogued or allow-listed with a reason": 46 `SPEC_ONLY_WITHOUT_REASON_*` entries, one per not-yet-served LMS operation.
2. `served-operations.integration.test.ts` "the checked-in served-operations inventory matches the mounted Strapi": `docs/references/served-operations.json` drift.
3. `contract-catalogue.integration.test.ts` "IAM root SCIM contract is additive…": `USER_BEARER_UNSERVED_get_/v1/lms/me/profile` (an unserved operation must not declare the user bearer yet).
4. `lms-transport-contract.unit.test.ts` "every human operation requires exactly the shared user bearer": the three approved public operations (`/v1/lms/public/campuses`, `/v1/lms/public/classes`, `POST /v1/lms/enrolments`) carry no bearer by design.

**Why this blocks:** in the approved batch `served-operations.json` changes only in 04-16, and none of the three test files is covered by any plan. As approved, the backend suite cannot be green again before 04-16, and failure 4 can never pass, because the approved public operations contradict a Phase 3 test the batch freezes. That is a defect in the batch, not in the code, so it returns to the operator checkpoint.

## Known item: drift-check test count

`scripts/lms/check-phase4-contract.test.mjs` (owned by 04-02 Task 2 and 04-16 Task 2) pins 47 pending items. After Task 3 cleared the catalogue-reconciliation marker it reports 46, so 1 of 23 tests fails. The script test is not part of any standing-gate command. It is left as is: changing it in Task 3 would leave the approved surface, and it belongs in the same amendment.

## Not run

CSRM typecheck, unit, E2E and the Phase 8 performance spec are owned by 04-17. PostgreSQL variants were skipped (no disposable PostgreSQL gate this run).

## Backend suite re-run after amendment 1: PASS

`pnpm --dir apps/backend test` at `e1fb3019` (macOS): 3,722 tests, 3,686 pass, **0 fail**, 36 skipped (PostgreSQL-gated and POSIX-only), 5,894 s. The CSRM authorization matrix passes unchanged. The four failures above are resolved. The drift-check test's pinned count was replaced by the ledger-derived assertion, and it passes 23/23.
