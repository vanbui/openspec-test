# Phase 2 batch amendment 4: record the transport test's Windows fix under 02-08

**Status: APPROVED 2026-10-23 by operator vanbui ("Amendment 4 via 02-08 T2").** Affected workstreams: **csrm, lms, iam** (no behaviour change). Amends the approved batch in `docs/contract-gaps/lms-platform-packages-approval.md` (amended reviewed revision `9949c859`). Decisions, records, controls and baselines are unchanged.

## Why

Operator commit `d92e1459` changed `apps/csrm/src/lib/api/transport/server-client.test.ts`. On Windows, `os.tmpdir()` reads TEMP and then TMP, not TMPDIR, so the test now redirects all three before importing the guard and restores each afterwards. Plan 02-07 Task 1 covers the file, and observation 11 recorded its content. The batch records progress only in plan order, so the change can't be recorded under 02-07. The verifier reports drift and refuses 02-08 Task 3.

## Coverage addition

| Plan / task | File to admit | Change | Record |
|---|---|---|---|
| 02-08 / 2 | `apps/csrm/src/lib/api/transport/server-client.test.ts` (02-07 / 1) | The operator's fix, re-applied byte for byte. No assertion changes. | web-packages (already names the file) |

## How it is recorded

1. One plain commit restores the file to its recorded 02-07 content (the digest of observation 11).
2. The next commit re-applies `d92e1459`'s change exactly. It is recorded as observation 17 (02-08 Task 2).

No history is rewritten. Observations 1–16 are unchanged. The operator confirms the amended batch's reviewed revision.
