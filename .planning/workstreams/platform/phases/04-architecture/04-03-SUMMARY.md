---
phase: 04-architecture
plan: 03
status: complete
completed: 2026-12-17
requirements: [ARCH-03]
---

# Plan 04-03 summary: Import rules that block from the first day

**`pnpm boundaries` checks every import in the apps and packages against the layer rules, and CI runs it.**

- `scripts/boundaries/rules.mjs` holds the rules: the backend's direction (ADR 0013), no app importing another, no package importing an app, each web transport and generated client reached only through its own module, and no cycles. dependency-cruiser 18.9.1 runs them, pinned at the root.
- `known-violations.json` held the 282 imports that broke a rule before it existed. It may only get shorter: an import that isn't listed fails, and so does a listed one that is gone. It holds 236 now.
- The package boundary check moved out of `scripts/lms/` with its test. CI's sanity job runs `pnpm boundaries` and both script tests.

## Checks

- `scripts/boundaries/check.test.mjs` breaks each rule and expects the failure, and removes a listed import and expects the stale entry to fail: 14 tests. With the moved package check's test: 25 pass.
- `pnpm unused` and `node scripts/check-audit.mjs` pass.
- CI is unproven until GitHub runs jobs again (D-16 of Phase 1).
