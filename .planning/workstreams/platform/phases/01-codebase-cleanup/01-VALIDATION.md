---
phase: 1
slug: codebase-cleanup
status: complete
nyquist_compliant: true
wave_0_complete: true
created: 2026-12-16
---

# Phase 1 - Validation Strategy

Existing infrastructure covers the phase: `node:test` for the backend, Vitest and Playwright for the web apps. No new test files are needed, because behaviour must not change.

| Plan | Requirement | Automated check |
|---|---|---|
| 01-01 | CLEAN-01 | knip runs from `knip.jsonc`; no `page.tsx`, `route.ts` or Strapi convention file is reported; full backend baseline recorded |
| 01-02 | CLEAN-03 | LMS lint, `api:check`, related Vitest, both theme builds, E2E specs of the changed screens |
| 01-03 | CLEAN-02 | CSRM lint, `api:check`, related Vitest, build, E2E specs of the changed screens |
| 01-04 | CLEAN-04 | backend and test compile, selected `node:test` files, contract guard tests, build, generated types unchanged |
| 01-05 | CLEAN-09 | package lint, typecheck and tests; typecheck of every consumer |
| 01-06 | CLEAN-06 | the suites that lost a test, and each named replacement test |
| 01-07 | CLEAN-08 | `pnpm unused` passes on the tree and fails on a planted unused export |
| 01-08 | CLEAN-07 | drop proven on a database copy; guard tests, every `api:check`; full suites on the final commit |

Manual-only: the decisions of the owners on screens and `RISKY` items, the operator's approval of a contract-gap record, and the CI half of CLEAN-08 (D-16).
