---
phase: 01-codebase-cleanup
plan: 03
subsystem: csrm-web
requirements-completed: []
completed: 2026-12-16
---

# Plan 01-03 summary: CSRM web

**CSRM has no unused file, export, type, import or dependency left except the shadcn/ui parts that wait for their owner (R-6).**

- Removed 112 exports and types in three rounds. Each round re-ran knip, because removing one name leaves another without a user.
- Removed 29 unused imports and locals, 12 of them inside tests.
- Removed `@radix-ui/react-dialog`, `date-fns` and `jose` from `package.json`.
- Found no commented-out code and no unused screen.

Two tests read names through a namespace or a dynamic import, which knip can't follow: `assessment-report.test.tsx` and `risk-schema.test.ts`. They now import from the module that declares the name.

Six duplicate exports are deliberate aliases, such as `requestDraftSchema`. They are left for Phase 4.

## Validation

| Check | Result |
|---|---|
| `lint`, `api:check` | Pass |
| Vitest, whole app | 380 files, 11,144 tests pass, after the `risk-schema.test.ts` import was fixed. It had failed 3 tests. |
| Playwright, seven specs, with a production build and a real Strapi | 88 pass |

Not run here: the other CSRM specs. The full CSRM E2E run is in plan 01-08.
