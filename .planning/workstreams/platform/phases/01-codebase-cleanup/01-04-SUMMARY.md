---
phase: 01-codebase-cleanup
plan: 04
subsystem: backend
requirements-completed: []
completed: 2026-12-16
---

# Plan 01-04 summary: backend

**The backend has no unused file, export, type or dependency left. Every one that looks unused and stays says what loads it.**

- Removed two Strapi example files, an unused operations table, and the state module and test of the retired assignments page.
- Removed the exports and types nothing uses, what they orphaned, and 34 unused imports and locals.
- Removed `@strapi/plugin-cloud`. Strapi loaded it by name, so the plugin's own page leaves the Strapi admin.
- `origin/main` had nothing newer for `apps/backend`.

No operation, grant, content type or response changed.

## Deviations

- `src/lms/family/admin.ts` was on the list but is live: a contract check reads it by path. It stays.
- The script that cleared unused locals also removed two statements whose result is unused but whose call creates records: the application seed and two test people. The diff review caught both before the commit, and they were restored.
- Reads that nothing calls (R-2, R-3) are in the contract-gap record, not removed.

## Validation

| Check | Result |
|---|---|
| Backend and test compile, `strapi build` | Pass |
| Start on SQLite, `strapi ts:generate-types` | Starts; `types/generated` is unchanged |
| The 133 test files that the changes reach, contract and authorisation tests included | 2,531 pass, 18 skipped, 1 failed |

The failure was `attachment-config.unit.test.ts`, which read a removed re-export through a module object. It now imports from the declaring module, and that file passes when rerun.

Not run: the other backend test files. The full suite on the final commit is in plan 01-08.
