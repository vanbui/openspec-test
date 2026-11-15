---
phase: 02-shared-platform-packages-and-the-job-runner
plan: "09"
status: complete
completed: 2026-10-23
---

# 02-09 Summary: semantic styling enforced, both themes proven in isolation

Workstreams affected: **csrm** (lint gains the semantic check; no runtime change), **lms** (theme fixture and contrast record for Phase 5), **iam** (none).

## What changed

- **`@idambox/eslint-config/semantic-styles`** parses TSX, TS, CSS and HTML with the installed TypeScript compiler (no new parser). It rejects palette utilities, arbitrary colours, inline colour literals, and bypasses through class builders (`cn`/`clsx`/`cva`), concatenation, templates and aliases. Only the four theme-definition files in `@idambox/design-tokens` are exempt, each with a reason. `scripts/lms/check-semantic-styles.mjs` scans CSRM: 469 files, 0 violations. It reports LMS absent and refuses a zero-file CSRM scan. CSRM `lint` runs it after typegen and tsc. Tests: 36 negative fixtures fail and 12 positive fixtures pass. The orchestrator planted seven forbidden snippets in a feature path and the CLI caught all seven.
- **Theme fixture** (`packages/design-tokens/fixtures`): a loopback server on 127.0.0.1:3419 serves only the page and the two theme stylesheets. Package-local Playwright 1.58.2 and axe 4.11.0 run both themes at 375x812 and 1440x900, checking geometry, focus, typography, semantic contrast and axe, and forbidding external or font requests. Output goes to a git-ignored, run-isolated directory. **4 / 4 pass** (orchestrator run, Chromium, 2026-10-23). The orchestrator corrected one assertion: Chromium reports `BlinkMacSystemFont` as `"system-ui"`, so the computed body font is compared with the browser's own reading of the documented stack.
- **EdBright contrast conflicts (operator decision pending, Phase 5):** five source pairs fail. Primary foreground on primary is 2.98:1, success 3.54:1, warning 4.33:1 and destructive 4.33:1, each on its own background, against 4.5:1. The focus ring on surface is 1.54:1 against 3:1. Values are unchanged. The test asserts exactly this set; BProton has none. See `packages/design-tokens/README.md`.

## Amendment 5

The 02-03 test `scripts/lms/check-package-boundaries.test.mjs` still asserted the pre-amendment surface of `@idambox/eslint-config` (only `.` exported, exact 02-03 scripts), so two tests failed after observation 19. Operator vanbui approved amendment 5 and confirmed reviewed revision `0b5c6872`. The test now expects the approved `./semantic-styles` export and the added test file. The package's `build`, `typecheck` and `lint` stay single `node` commands (observation 20).

## Commits and observations

Task 1: observations 19 and 20 (amendment 5). Task 2: observation 21. Lockfile: the design-tokens importer links the two pinned dev dependencies.

## Standing gate

At `57e00544`, 2026-10-23, quiet host with idle sleep blocked:

- Backend: no `apps/backend` change since the 02-07 gate (`46107d1a`: 2,681 passed, 0 failed).
- CSRM E2E: **268 passed, 0 failed, 40 skipped** in 43.5 min (22:50–23:34 AEDT).
- Phase 8 performance (same run): **11 / 11 pass**. Samples: `evidence/02-09-perf-desktop-57e00544.json`. Delivered JS is within −2 to +3 bytes of 02-08 on every route.
- CSRM lint (typegen, tsc, semantic check): clean. Unit: **6,469 / 6,469**. `api:check`: clean.
- Script tests: 128 / 128. Package tests: eslint-config 64 / 64, design-tokens 7 / 7.

Gate: **pass** for 02-09.
