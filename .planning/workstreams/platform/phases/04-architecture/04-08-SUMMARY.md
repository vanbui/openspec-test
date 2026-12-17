---
phase: 04-architecture
plan: 08
status: complete
completed: 2026-12-17
requirements: [ARCH-06, CLEAN-05]
---

# Plan 04-08 summary: LMS contract from the specification

**The LMS schemas are generated from the specification, and one check compares the contract with one register of approvals. CI runs it before every typecheck.**

- `contract.generated.json` replaces about 16,800 lines that were edited by hand. The first generated data was equal to the old data.
- `scripts/contract/check-lms-contract.mjs` checks 120 operations and 215 schemas, in three modules: operations, catalogue and schemas.
- Eight phase modules, the old checker and its two test files are gone. ADR 0016 has the decision.
- `serveAnnouncements` and `serveMaterials` are one `serveClassRecords`. Starting, saving and submitting an attempt share one function that locks and rechecks the test (`attempts/admitted-test.ts`). So A11 is merged.

## Where each old assertion went

| Old check | Now |
|---|---|
| Operations, parameters, scopes, projections, errors, server prefix, security | `lms-operations.mjs`, and the digest of each published operation |
| Schemas, inputs and validators equal to the specification | `lms-schemas.mjs`: the generated file must be what the generator writes, and each schema has a digest |
| Routes: exact path, handler, policies and order, none extra, none twice | `lms-operations.mjs` |
| Record scopes and writable fields | `lms-operations.mjs` |
| Served-operations inventory | `lms-operations.mjs`. It can be left out while the inventory is written again |
| Catalogue: Roles, Functions, FunctionAPIs, owners, second grants, no leaks | `lms-catalogue.mjs` |
| Authorization matrix rows | `checkMatrix` in `lms-operations.mjs`, and `assertLmsMatrixLedger` in the backend tests |
| Approval lines: present, signed, dated, single, for the right operation | The register's `approvals`, checked in `lms-operations.mjs` |
| Partly activated additions are refused | Every registered operation must be on every surface |
| An addition can be taken away to restore the state before it | Gone. It proved the order of history, which Git shows |
| Operations that are approved but pending | Gone. None is pending, and an operation joins the register when it is served |
| Retired routes, actions, files, startup calls and panels | The register's `retired` |
| Exam link and exam media | The `exam` access kind, with the token policy's exact path rule |
| Shared access route, its components and the bearer scheme | The register's `sharedWithCsrm` digests |
| Other contexts may change their own operations | A test in `check-lms-contract.test.mjs` |
| Input validation (pagination, nested answers, versions, membership, strict objects) | `apps/backend/tests/lms-input-validation.unit.test.ts`, now for every operation |
| Digests of the two catalogues without the administrator | The register for the served one. `lms-domain-seeds.integration.test.ts` compares the draft with it for the other Roles; the draft's administrator part is no longer pinned |

`check-lms-contract.test.mjs` changes one thing at a time and expects the refusal by name.

## Deviations

- The scripts `verify-phase2`, `3` and `4-contract-batch` keep their names. They check signed files that include the scripts' own hashes.
- The old matrix row 47, an admin route that was retired in LMS Phase 21, left the matrix. The test removed it at run time before.
- The 49 administrator operations were approved without `Retry-After` on 429. The check allows that, and `docs/contract-gaps/lms-admin-429-retry-after.md` asks the LMS owner.

## Checks

- `check-lms-contract.mjs`: the contract holds for 120 operations and 215 schemas. The script tests in `scripts/contract/` pass (39).
- 13 integration files for the contract, endpoints, seeds, catalogue, served operations, membership and both matrices: 2,592 pass, 11 skipped.
- After the class records and attempt merge: 17 attempt, exam, announcement and material files, 2,291 pass and 19 skipped. The skipped ones are PostgreSQL variants, and the attempt and exam tests pass on SQLite (171) and on PostgreSQL (213, none skipped).
- The full backend run after 04-01 found that the user-write check couldn't follow the reader passed into the shared attempt lock. Fixed in `f3daa9050`: the shared function builds its own reader; the check passes.

The full backend, CSRM E2E and LMS E2E suites on the final commit are in `04-VALIDATION.md`.
