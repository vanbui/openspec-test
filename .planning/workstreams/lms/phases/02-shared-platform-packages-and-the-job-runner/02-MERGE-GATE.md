# Phase 2 standing gate at the merge of main into lms

Run on 2026-10-24 (AEDT), Windows 11 host, Node 24.21.0, pnpm 11.24.0, at `dbf86b76` (tree identical to the merge `b94c2162`). This is resume step 3 in `STATE.md`: a clean baseline before 02-15. Earlier gate for comparison (02-14 at `a1a907aa`): backend 3,058 / 0 / 10 after the flake fix, E2E 268 / 0 / 40, Phase 8 11 / 11.

## Checkout note

This Windows checkout was made with the system Git setting `core.autocrlf=true`, so every text file had CRLF endings and the Phase 2 verifier's digests could not match. The repository-local setting is now `core.autocrlf=false`, and the clean tree was checked out again with LF endings. Committed bytes did not change.

## Results at the merge

| Check | Result |
|---|---|
| CSRM typecheck | clean |
| CSRM unit (`--maxWorkers=6`) | 6,510 / 6,510, 249 files |
| CSRM `api:check` | clean |
| Backend (`pnpm --dir apps/backend test`) | **3,121 passed, 33 failed, 17 skipped** (3,171) |
| CSRM E2E (`pnpm test:e2e`) | **266 passed, 1 failed, 40 skipped, 1 did not run** (51.5 min) |
| Phase 8 performance (`--project=desktop e2e/performance.spec.ts`) | 11 / 11 within budget |

### Backend failures, by cause

1. **Merged notification routes on `content-api-token` (29 tests).** The 19.1 routes still name the strategy 02-07 removed, so every call is 401: the three authorization-matrix notification rows, and the notification events, mounted notification and readability suites.
2. **No user bearer on the 19.1 operations (3 tests).** `lms-transport-contract` ("every human operation requires exactly the shared user bearer"), `lms-transport-identity` (served route count and strategy), and `contract-catalogue` (`USER_BEARER_OPERATIONS`).
3. **Role upgrade test (1 test).** `lms-role-migration`, "a normal boot of this release upgrades a previous-release database…": `IDS_MEMBERS_OR_FUNCTIONS_CHANGED`. This release's seed grants the new notification Function, which the previous release `0cf27f95` does not have.
4. **Knock-on (1 test).** `platform-job-replacement`, "fresh sqlite…", failed in the full run only. It passes 3 / 3 alone, both before and after the correction.

### E2E failure

`risk-curation.spec.ts:265` failed on desktop at `PH16_SC4_RELEASED_NO_CONTROLS`. The same journey passed on mobile, and the desktop spec passes 4 / 4 on rerun. It is a flake with no notification surface.

## After the correction (`815f8852`, with companion `be6351d1`)

Targeted runs on the corrected tree, each suite alone:

| Suite | Result |
|---|---|
| authorization-matrix.integration | 197 / 197 |
| notifications.integration | 22 / 22 |
| notification-events.integration | 26 / 26 |
| notification-readability.integration | 10 / 10 |
| notification-kinds.unit | 30 / 30 |
| contract-catalogue.integration | 33 / 33 |
| lms-transport-identity.unit | 8 / 8 |
| lms-transport-contract.unit | 4 / 4 |
| lms-role-migration.integration | 5 / 5 |
| platform-job-replacement.integration | 3 / 3, 1 PostgreSQL skip |
| served-operations (write, then check) | 12 / 12 |
| CSRM E2E `risk-curation.spec.ts`, desktop | 4 / 4 |

The full backend suite, CSRM E2E and Phase 8 run again at the 02-15 gate, after amendment 7 is approved.
