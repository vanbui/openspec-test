# Phase 2 batch amendment 5: align the 02-03 package test with the approved semantic-styles export

**Status: APPROVED 2026-10-23 by operator vanbui.** Affected workstreams: **csrm, lms, iam** (no behaviour change). Amends the approved batch in `docs/contract-gaps/lms-platform-packages-approval.md` (amended reviewed revision `d6ff0379`). Decisions, records, controls and baselines are unchanged.

## Why

02-09 Task 1 (observation 19) adds the `./semantic-styles` export to `@idambox/eslint-config`, which the web-packages record and amendment 1 approve. `scripts/lms/check-package-boundaries.test.mjs` (02-03 Task 2; amendment 3 under 02-07) still asserts the 02-03 surface: only `.` is exported, `semantic-styles` is unreachable, and the package `test` script runs only the boundary tests. Those two tests failed after observation 19.

## Coverage addition

| Plan / task | File to admit | Change | Record |
|---|---|---|---|
| 02-09 / 1 | `scripts/lms/check-package-boundaries.test.mjs` (02-03 / 2, 02-07 / 2) | Expect the approved `./semantic-styles` export, which must resolve to `semantic-styles.mjs`; every other subpath stays unexported. Expect the `test` script to add `semantic-styles.test.mjs`. | web-packages (already names the file) |

In the same corrective Task 1 event, `packages/eslint-config/package.json` keeps `build`, `typecheck` and `lint` as single `node` commands, as the 02-03 test requires. The semantic check runs from the CSRM and design-tokens `lint` scripts, and its own tests run in the package `test` script.

Recorded as observation 20 (02-09 Task 1). Observations 1–19 are unchanged. The operator confirms the amended batch's reviewed revision.
