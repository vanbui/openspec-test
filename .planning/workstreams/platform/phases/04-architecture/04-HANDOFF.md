# Phase 4 handoff, 2026-12-17

> **Superseded on 2026-12-17.** Everything this file lists as stored or waiting is on `platform` now, and the phase is closed. `04-VERIFICATION.md` and `04-VALIDATION.md` have the final state. This file is kept as the record of the pause; its `@CHECKS` placeholders were filled in the summaries, not here.

**Execution is paused at the usage limit. 04-02 is complete. Most of the other code is written, but it is stored under `refs/wip/04-architecture` and is not on `platform` yet.**

Resume with `/gsd-execute-phase 4 --ws platform`, and read this file first.

## Where the work is

| Place | Holds |
|---|---|
| `platform` | 04-02, two commits of 04-11, and the move of the package boundary check (04-03) |
| `refs/wip/04-architecture` (local ref, based on `9dc13c2e6`) | 04-01 harness, 04-04 to 04-08, 04-10, the rest of 04-11, and draft summaries with `@CHECKSnn@` placeholders |
| `scripts/boundaries/` (untracked) | The 04-03 import check, its 14 tests and the list of known violations |
| `scripts/contract/` (untracked) | An old draft. Remove it before applying the ref, which has the final version |

List the commits with `git log 9dc13c2e6..refs/wip/04-architecture`. The last one only holds the draft summaries.

## Checked so far, in clones of the repository

| Plan | Result |
|---|---|
| 04-06 | 43 CSRM integration files: 1,105 pass. Not run: `iam-scim-token-cli.unit`, and the integration files `lms-writing-feedback-boot`, `platform-keycloak-bootstrap` and `iam-journey-bootstrap` |
| 04-07, 04-08 | 13 integration files: 2,592 pass, 11 skipped |
| 04-08, last commit (class records, attempt admission) | Typecheck is clean. Its 17-file run had 2,289 passes and no failure when work stopped, and had not ended |
| 04-10 | CSRM 11,110 and LMS 2,419 unit tests pass. Risk table and saved view integration: 30 pass. Not run: a production build, the bundle budget, E2E |
| 04-11 | 44 unit tests for the two backend names pass. Not run: the browser check of the six screens at 375 and 1440 px |
| 04-01 | 7 new unit tests and 3 harness files pass. `risk-table-export` took 6 s with the copied database. The seed, schema and identity files have not run on it |

The merged series typechecked up to 04-11. It has not been typechecked with the 04-08 commit that comes after it, and no suite has run on the whole series. The import check found no new violation and 22 that are gone, also before that commit.

## Still running when work stopped

- The full backend baseline for 04-01, started at 09:28 in this checkout. It reads `apps/backend` as it runs, so apply nothing until it ends. Other tests ran beside it, so its time is too high.
- The 17-file run for 04-08.

Their logs are `base/` and `body/pairs.log` in `/private/tmp/claude-501/s/019581992768/scratchpad`. A restart can clear that folder. If the baseline is lost, run it again on `9dc13c2e6`.

## What is left

1. Write `04-HARNESS.md` from the baseline.
2. Finish 04-03: add the pinned `dependency-cruiser@18.9.1`, the `boundaries` script and the CI steps, then commit.
3. Apply the ref in order, run `pnpm install` for the two new packages, and shorten the violation list.
4. Run the checks listed above as not run, the showcase check for 04-05 and 04-10, and the compare run for 04-01.
5. Complete the summaries.
6. 04-09 needs Dylan's dated answer on the A6 list in `04-CANDIDATES.md`.
7. 04-12: review, the full backend, CSRM E2E and LMS E2E suites on the final commit, verification and close.
