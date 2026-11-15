# Phase 2 batch amendment 3: record the shared-config test's Windows fix under 02-07

**Status: APPROVED 2026-10-23 by operator vanbui ("Amendment 3 via 02-07 T2").** Affected workstreams: **csrm, lms, iam** (none changes behaviour). Amends the approved batch in `docs/contract-gaps/lms-platform-packages-approval.md` (amended reviewed revision `459f9e3a`). Decisions, records, controls and baselines are unchanged.

## Why

Operator commit `5f26e9ac` changed `scripts/lms/check-package-boundaries.test.mjs`. It now imports the resolved eslint-config entry through `pathToFileURL`, because `import()` of a native Windows path fails with `ERR_UNSUPPORTED_ESM_URL_SCHEME`. Plan 02-03 covers the file, and observation 2 recorded its 02-03 content. The batch records progress only in plan order, so the change can't be recorded under 02-03. Until it is explained, the verifier reports working-tree drift and refuses 02-08.

## Coverage addition

| Plan / task | File to admit | Change | Record |
|---|---|---|---|
| 02-07 / 2 | `scripts/lms/check-package-boundaries.test.mjs` (02-03 / 2) | The operator's fix, re-applied byte for byte: the resolved entry is imported through a file URL. No assertion changes. | web-packages (already names the file) |

## How it is recorded

1. One plain commit restores the file to its recorded 02-03 content (the digest of observation 2).
2. The next commit re-applies `5f26e9ac`'s change exactly. It is recorded as observation 14 (02-07 Task 2).

No history is rewritten. Observations 1–13 are unchanged. The operator confirms the amended batch's reviewed revision, as for amendments 1 and 2.
